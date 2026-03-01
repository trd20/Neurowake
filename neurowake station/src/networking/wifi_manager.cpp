/*
 * Neurowake Station - WiFi Manager
 *
 * Fully asynchronous WiFi scanning and connection.  Every operation is
 * non-blocking so the BLE stack continues processing events while the
 * shared 2.4 GHz radio time-slices between BLE and WiFi.
 *
 * Credentials are persisted to NVS (Preferences) after a successful
 * connection so the station can reconnect silently after a power cycle.
 */

#include "networking/wifi_manager.h"
#include "core/config.h"
#include "communication/ble_server.h"
#include "hardware/interface_controller.h"
#include <ArduinoJson.h>

// Scanned network storage
String scannedSSIDs[MAX_NETWORKS];
int    scannedRSSI[MAX_NETWORKS];
int    scannedEncryption[MAX_NETWORKS];
int    networkCount = 0;

// Selected network credentials
String selectedSSID     = "";
String selectedPassword = "";

// Async operation state
bool wifiScanPending    = false;
bool wifiConnectPending = false;

// Internal: connection start timestamp for timeout detection
static unsigned long connectStartMs = 0;

// Internal: scan retry counter (shared radio can fail on first attempt)
static int  scanAttempts    = 0;
static const int MAX_SCAN_ATTEMPTS = 3;

// --------------------------------------------------------------------------------
// Utility Functions
// --------------------------------------------------------------------------------

String getEncryptionType(int encType) {
  switch (encType) {
    case WIFI_AUTH_OPEN:            return "Open";
    case WIFI_AUTH_WEP:             return "WEP";
    case WIFI_AUTH_WPA_PSK:         return "WPA";
    case WIFI_AUTH_WPA2_PSK:        return "WPA2";
    case WIFI_AUTH_WPA_WPA2_PSK:    return "WPA/WPA2";
    case WIFI_AUTH_WPA2_ENTERPRISE: return "WPA2-Enterprise";
    case WIFI_AUTH_WPA3_PSK:        return "WPA3";
    case WIFI_AUTH_WPA2_WPA3_PSK:   return "WPA2/WPA3";
    default:                        return "Unknown";
  }
}

String getSignalQuality(int rssi) {
  if (rssi > -50) return "Excellent";
  if (rssi > -60) return "Good";
  if (rssi > -70) return "Fair";
  if (rssi > -80) return "Weak";
  return "VeryWeak";
}

// --------------------------------------------------------------------------------
// Lifecycle
// --------------------------------------------------------------------------------

void initWiFi() {
  Serial.println("[WIFI] Initialising WiFi module...");
  WiFi.mode(WIFI_STA);
  WiFi.disconnect(false);
  delay(100);
  // WiFi.setSleep(false) / setAutoReconnect(false) must be called only
  // after WiFi.begin() has started the driver.  Calling esp_wifi_set_ps()
  // on an uninitialised driver triggers abort().  These calls live in
  // requestWiFiConnect() immediately after WiFi.begin() instead.
  Serial.println("[WIFI] Module ready (STA mode)");
}

// --------------------------------------------------------------------------------
// Async WiFi Scan
// --------------------------------------------------------------------------------

void requestWiFiScan() {
  Serial.println("\n[WIFI] Starting async WiFi scan...");
  sendStatusViaBLE(STATUS_SCANNING, "Scanning WiFi networks");
  currentState = STATE_SCANNING_WIFI;

  // Clear previous results
  WiFi.scanDelete();
  networkCount = 0;
  scanAttempts = 0;
  wifiScanPending = true;

  // Start non-blocking scan.
  // async=true:     returns immediately, results via WiFi.scanComplete()
  // show_hidden=false
  // passive=false:  active scan (faster, sends probe requests)
  // max_ms=300:     300 ms dwell per channel — a safe balance between
  //                 speed and reliability when BLE is also active
  WiFi.scanNetworks(true, false, false, 300);
}

// Process completed scan results into the scannedSSIDs/RSSI/Encryption arrays.
static void processScanResults(int16_t found) {
  networkCount = 0;

  for (int i = 0; i < found && networkCount < MAX_NETWORKS; i++) {
    String ssid = WiFi.SSID(i);
    if (ssid.length() == 0) continue;

    // De-duplicate: keep the strongest signal for each SSID
    bool duplicate = false;
    for (int j = 0; j < networkCount; j++) {
      if (scannedSSIDs[j] == ssid) {
        duplicate = true;
        if (WiFi.RSSI(i) > scannedRSSI[j]) {
          scannedRSSI[j]       = WiFi.RSSI(i);
          scannedEncryption[j] = WiFi.encryptionType(i);
        }
        break;
      }
    }

    if (!duplicate) {
      scannedSSIDs[networkCount]      = ssid;
      scannedRSSI[networkCount]       = WiFi.RSSI(i);
      scannedEncryption[networkCount] = WiFi.encryptionType(i);
      networkCount++;
    }
  }

  // Bubble-sort by signal strength (strongest first)
  for (int i = 0; i < networkCount - 1; i++) {
    for (int j = 0; j < networkCount - i - 1; j++) {
      if (scannedRSSI[j] < scannedRSSI[j + 1]) {
        String tmpSSID = scannedSSIDs[j];
        int    tmpRSSI = scannedRSSI[j];
        int    tmpEnc  = scannedEncryption[j];

        scannedSSIDs[j]      = scannedSSIDs[j + 1];
        scannedRSSI[j]       = scannedRSSI[j + 1];
        scannedEncryption[j] = scannedEncryption[j + 1];

        scannedSSIDs[j + 1]      = tmpSSID;
        scannedRSSI[j + 1]       = tmpRSSI;
        scannedEncryption[j + 1] = tmpEnc;
      }
    }
  }

  WiFi.scanDelete();

  Serial.printf("[WIFI] %d unique networks (sorted by signal)\n", networkCount);
  for (int i = 0; i < min(5, networkCount); i++) {
    Serial.printf("   %d. %s (%d dBm, %s) [%s]\n",
                  i + 1,
                  scannedSSIDs[i].c_str(),
                  scannedRSSI[i],
                  getSignalQuality(scannedRSSI[i]).c_str(),
                  getEncryptionType(scannedEncryption[i]).c_str());
  }
}

// Build compact JSON and deliver via BLE notification.
static void deliverWiFiList() {
  if (!isBLEConnected) {
    Serial.println("[WIFI] BLE disconnected — cannot deliver list");
    return;
  }

  JsonDocument doc;
  JsonArray networks = doc.to<JsonArray>();

  // Cap payload at 140 bytes to stay within the BLE notification limit
  // dictated by the BTC_TASK stack depth on ESP32-S3.
  const int MAX_PAYLOAD = 140;
  int added = 0;

  for (int i = 0; i < networkCount; i++) {
    JsonObject net = networks.add<JsonObject>();
    net["ssid"] = scannedSSIDs[i];
    net["rssi"] = scannedRSSI[i];
    net["open"] = (scannedEncryption[i] == WIFI_AUTH_OPEN);

    String test;
    serializeJson(doc, test);
    if ((int)test.length() > MAX_PAYLOAD) {
      networks.remove(networks.size() - 1);
      break;
    }
    added++;
  }

  String json;
  serializeJson(doc, json);
  Serial.printf("[WIFI] Sending %d networks (%d bytes) via BLE\n", added, json.length());

  sendWiFiListViaBLE(json);

  delay(300);
  sendStatusViaBLE(STATUS_WIFI_LIST_READY, "WiFi networks available");
  currentState = STATE_WAITING_CREDENTIALS;
}

// --------------------------------------------------------------------------------
// Non-Blocking WiFi Connection
// --------------------------------------------------------------------------------

void requestWiFiConnect() {
  if (selectedSSID.length() == 0) {
    sendStatusViaBLE(STATUS_WIFI_FAILED, "No SSID provided");
    return;
  }

  Serial.printf("[WIFI] Connecting to '%s'...\n", selectedSSID.c_str());
  sendStatusViaBLE(STATUS_CONNECTING_WIFI, selectedSSID.c_str());
  currentState = STATE_CONNECTING_WIFI;

  // Discard any pending scan results before reconfiguring the driver.
  WiFi.scanDelete();
  // Soft disconnect only — do NOT call WiFi.disconnect(true) or
  // WiFi.mode() while BLE is active; esp_wifi_deinit() will deadlock
  // on the shared radio mutex.
  WiFi.disconnect(false);
  WiFi.setAutoReconnect(false);
  delay(100);

  if (selectedPassword.length() > 0) {
    WiFi.begin(selectedSSID.c_str(), selectedPassword.c_str());
  } else {
    WiFi.begin(selectedSSID.c_str());
  }

  // Seeed XIAO ESP32-S3 RF hardware fix: default TX power (19.5 dBm)
  // overdrives the RF front-end during WPA2 auth and causes AUTH_EXPIRE
  // (WL_DISCONNECTED / status 6 with no transitions).  8.5 dBm is the
  // confirmed workaround — github.com/espressif/arduino-esp32/issues/6767.
  // BLE remains running; modem sleep stays active (default) which is the
  // required coexistence mode for simultaneous BLE + WiFi operation on
  // the ESP32-S3.  The TX power reduction is sufficient on its own.
  WiFi.setTxPower(WIFI_POWER_8_5dBm);

  delay(100);
  wifiConnectPending = true;
  connectStartMs     = millis();
}

// --------------------------------------------------------------------------------
// Loop Handler
// --------------------------------------------------------------------------------

void wifiLoop() {
  // --- Async scan polling ---
  if (wifiScanPending) {
    int16_t result = WiFi.scanComplete();

    if (result == WIFI_SCAN_RUNNING) {
      return;  // Still scanning — check again next loop
    }

    if (result == WIFI_SCAN_FAILED || result == 0) {
      scanAttempts++;
      if (scanAttempts < MAX_SCAN_ATTEMPTS) {
        Serial.printf("[WIFI] Scan attempt %d/%d returned %d — retrying\n",
                      scanAttempts, MAX_SCAN_ATTEMPTS, result);
        WiFi.scanDelete();
        delay(500);
        WiFi.scanNetworks(true, false, false, 300);
        return;
      }

      wifiScanPending = false;
      Serial.println("[WIFI] No networks found after all attempts");
      sendStatusViaBLE(STATUS_ERROR, "No WiFi networks found");
      currentState = STATE_WAITING_CREDENTIALS;
      return;
    }

    // result > 0: networks found
    wifiScanPending = false;
    Serial.printf("[WIFI] Scan complete — %d networks found\n", result);
    processScanResults(result);
    deliverWiFiList();
    return;
  }

  // --- Non-blocking connection polling ---
  if (wifiConnectPending) {
    wl_status_t status = WiFi.status();

    // Log every status transition so hardware failures are observable.
    static wl_status_t lastLoggedStatus = (wl_status_t)255;
    if (status != lastLoggedStatus) {
      lastLoggedStatus = status;
      Serial.printf("[WIFI] Status → %d  (elapsed %lu ms)\n",
                    (int)status, millis() - connectStartMs);
    }

    if (status == WL_CONNECTED) {
      wifiConnectPending = false;
      isWiFiConnected    = true;

      Serial.printf("[WIFI] Connected \u2014 IP %s  RSSI %d dBm\n",
                    WiFi.localIP().toString().c_str(), WiFi.RSSI());

      // BLE stayed up throughout the WiFi handshake — notify the still-
      // connected app immediately so it can proceed to send the session JWT.
      showProvisioningStatus("WiFi OK", "Send Session JWT");
      sendStatusViaBLE(STATUS_WIFI_CONNECTED,
                       WiFi.localIP().toString().c_str());
      currentState = STATE_WAITING_SESSION;

      // If the app already sent the session token, authenticate now
      if (sessionReceived) {
        shouldAuthenticate = true;
      }
      return;
    }

    // Hard failure — no point waiting the full timeout
    if (status == WL_CONNECT_FAILED || status == WL_NO_SSID_AVAIL) {
      wifiConnectPending = false;
      isWiFiConnected    = false;
      const char* reason = (status == WL_NO_SSID_AVAIL)
                               ? "Network not found"
                               : "Wrong password or connection refused";
      Serial.printf("[WIFI] Connection failed — %s\n", reason);
      sendStatusViaBLE(STATUS_WIFI_FAILED, reason);
      currentState = STATE_WAITING_CREDENTIALS;
      return;
    }

    // Timeout
    if (millis() - connectStartMs > WIFI_CONNECT_TIMEOUT_MS) {
      wifiConnectPending = false;
      isWiFiConnected    = false;
      WiFi.disconnect(false);
      Serial.println("[WIFI] Connection timeout");
      sendStatusViaBLE(STATUS_WIFI_FAILED, "Connection timeout");
      currentState = STATE_WAITING_CREDENTIALS;
      return;
    }

    // Still connecting — wait for next loop iteration
    return;
  }

  // --- Operational disconnection recovery ---
  if (isWiFiConnected && WiFi.status() != WL_CONNECTED) {
    Serial.println("[WIFI] Connection lost — attempting reconnect");
    isWiFiConnected = false;
    WiFi.disconnect(false);
    delay(100);

    // Attempt reconnect with saved credentials
    if (selectedSSID.length() > 0) {
      if (selectedPassword.length() > 0) {
        WiFi.begin(selectedSSID.c_str(), selectedPassword.c_str());
      } else {
        WiFi.begin(selectedSSID.c_str());
      }
      // Same TX power reduction required here as during provisioning;
      // the RF hardware issue is not specific to the initial handshake.
      WiFi.setTxPower(WIFI_POWER_8_5dBm);
      wifiConnectPending = true;
      connectStartMs     = millis();
    }
  }
}
