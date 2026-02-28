/*
 * Neurowake Station - WiFi Manager
 *
 * Performs Wi-Fi network scanning (with retry logic to handle the shared
 * 2.4 GHz BLE+WiFi radio) and manages the connection lifecycle.  Scan
 * results are forwarded to the mobile app via the BLE provisioning server.
 */

#include "networking/wifi_manager.h"
#include "core/config.h"
#include "communication/ble_server.h"
#include <ArduinoJson.h>

// Scanned networks storage
String scannedSSIDs[MAX_NETWORKS];
int scannedRSSI[MAX_NETWORKS];
int scannedEncryption[MAX_NETWORKS];
int networkCount = 0;

// Selected network credentials
String selectedSSID = "";
String selectedPassword = "";

// --------------------------------------------------------------------------------
// Utility Functions
// --------------------------------------------------------------------------------

// Convert encryption type enum to readable string
String getEncryptionType(int encType) {
  switch (encType) {
    case WIFI_AUTH_OPEN: return "Open";
    case WIFI_AUTH_WEP: return "WEP";
    case WIFI_AUTH_WPA_PSK: return "WPA";
    case WIFI_AUTH_WPA2_PSK: return "WPA2";
    case WIFI_AUTH_WPA_WPA2_PSK: return "WPA/WPA2";
    case WIFI_AUTH_WPA2_ENTERPRISE: return "WPA2-Enterprise";
    case WIFI_AUTH_WPA3_PSK: return "WPA3";
    case WIFI_AUTH_WPA2_WPA3_PSK: return "WPA2/WPA3";
    default: return "Unknown";
  }
}

// Convert RSSI to signal quality descriptor
String getSignalQuality(int rssi) {
  if (rssi > -50) return "Excellent";
  if (rssi > -60) return "Good";
  if (rssi > -70) return "Fair";
  if (rssi > -80) return "Weak";
  return "VeryWeak";
}

// --------------------------------------------------------------------------------
// WiFi Management
// --------------------------------------------------------------------------------

void initWiFi() {
  // Initialize WiFi with proper configuration for ESP32
  Serial.println("[INFO] Initializing WiFi module...");
  WiFi.mode(WIFI_STA);
  WiFi.disconnect(true);  // Erase any cached credentials from a previous session.
  delay(500);
  Serial.println("[OK] WiFi module ready");
}

// Scan for available WiFi networks and send to mobile app
void scanNetworks() {
  Serial.println("\n[SCAN] Starting WiFi network scan...");
  sendStatusViaBLE(STATUS_SCANNING, "Scanning WiFi networks");
  currentState = STATE_SCANNING_WIFI;
  
  // Ensure WiFi is in station mode and clear previous scan results
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  WiFi.scanDelete();  // Clear any stale scan results
  
  // CRITICAL: ESP32 shares a single 2.4GHz radio between BLE and WiFi.
  // Give the radio time to stabilize after BLE activity before scanning.
  Serial.println("   [INFO] Preparing radio for WiFi scan...");
  delay(1000);
  
  // Perform scan with retry logic
  int n = 0;
  int attempts = 0;
  const int MAX_ATTEMPTS = 3;
  
  while (attempts < MAX_ATTEMPTS) {
    attempts++;
    Serial.printf("   [SCAN] Scanning (attempt %d/%d)\n", attempts, MAX_ATTEMPTS);
    
    // WiFi.scanNetworks(async=false, show_hidden=false, passive=false, max_ms_per_chan=0)
    //   show_hidden=false : hidden networks have empty SSIDs, useless for user selection
    //   max_ms_per_chan=0  : let the driver decide dwell time per channel
    //                        (critical when BLE is active - the radio time-shares)
    n = WiFi.scanNetworks(false, false, false, 0);
    
    Serial.printf("   - Raw result: %d\n", n);
    
    if (n > 0) break;  // Found networks, stop retrying
    
    if (n == 0) {
      Serial.println("   [WARN] No networks found, retrying after delay...");
    } else if (n == WIFI_SCAN_FAILED) {
      Serial.println("   [WARN] Scan failed (radio busy?), retrying...");
    }
    
    if (attempts < MAX_ATTEMPTS) {
      WiFi.scanDelete();
      delay(2000);  // Longer delay between retries for radio to settle
    }
  }
  
  Serial.printf("   Found %d networks after %d attempt(s)\n", n, attempts);
  
  if (n <= 0) {
    networkCount = 0;
    Serial.println("   [WARN] No networks detected after " + String(MAX_ATTEMPTS) + " attempts");
    Serial.println("   [INFO] The BLE+WiFi radio may need a device reset");
    sendStatusViaBLE(STATUS_ERROR, "No WiFi networks found - try again");
    return;
  }
  
  // Store unique networks, keeping strongest signal for duplicates
  networkCount = 0;
  for (int i = 0; i < n && networkCount < MAX_NETWORKS; i++) {
    String ssid = WiFi.SSID(i);
    if (ssid.length() == 0) continue;
    
    // Check for duplicates
    bool isDuplicate = false;
    for (int j = 0; j < networkCount; j++) {
      if (scannedSSIDs[j] == ssid) {
        isDuplicate = true;
        if (WiFi.RSSI(i) > scannedRSSI[j]) {
          scannedRSSI[j] = WiFi.RSSI(i);
          scannedEncryption[j] = WiFi.encryptionType(i);
        }
        break;
      }
    }
    
    if (!isDuplicate) {
      scannedSSIDs[networkCount] = ssid;
      scannedRSSI[networkCount] = WiFi.RSSI(i);
      scannedEncryption[networkCount] = WiFi.encryptionType(i);
      networkCount++;
    }
  }
  
  // Sort by signal strength (strongest first)
  for (int i = 0; i < networkCount - 1; i++) {
    for (int j = 0; j < networkCount - i - 1; j++) {
      if (scannedRSSI[j] < scannedRSSI[j + 1]) {
        String tempSSID = scannedSSIDs[j];
        int tempRSSI = scannedRSSI[j];
        int tempEnc = scannedEncryption[j];
        
        scannedSSIDs[j] = scannedSSIDs[j + 1];
        scannedRSSI[j] = scannedRSSI[j + 1];
        scannedEncryption[j] = scannedEncryption[j + 1];
        
        scannedSSIDs[j + 1] = tempSSID;
        scannedRSSI[j + 1] = tempRSSI;
        scannedEncryption[j + 1] = tempEnc;
      }
    }
  }
  
  Serial.println("\n   Unique networks (sorted by signal):");
  for (int i = 0; i < min(5, networkCount); i++) {
    Serial.printf("      %d. %s (%ddBm - %s) [%s]\n", 
                  i+1, 
                  scannedSSIDs[i].c_str(), 
                  scannedRSSI[i],
                  getSignalQuality(scannedRSSI[i]).c_str(),
                  getEncryptionType(scannedEncryption[i]).c_str());
  }
  if (networkCount > 5) {
    Serial.printf("      ... and %d more\n", networkCount - 5);
  }
  
  sendWiFiListViaBLE();
  currentState = STATE_WAITING_CREDENTIALS;
}

// Connect to selected WiFi network
void connectToWiFi() {
  sendStatusViaBLE(STATUS_CONNECTING_WIFI, selectedSSID.c_str());
  currentState = STATE_CONNECTING_WIFI;
  
  // Begin connection with or without password
  if (selectedPassword.length() > 0) {
    WiFi.begin(selectedSSID.c_str(), selectedPassword.c_str());
  } else {
    WiFi.begin(selectedSSID.c_str());
  }
  
  // Wait for connection with 30 second timeout
  int timeout = 30;
  while (WiFi.status() != WL_CONNECTED && timeout > 0) {
    delay(1000);
    timeout--;
    digitalWrite(LED_BUILTIN, !digitalRead(LED_BUILTIN));
  }
  
  // Handle connection result
  if (WiFi.status() == WL_CONNECTED) {
    isWiFiConnected = true;
    sendStatusViaBLE(STATUS_WIFI_CONNECTED, WiFi.localIP().toString().c_str());
    currentState = STATE_WAITING_SESSION;
    
    // Authenticate immediately if session already received
    if (sessionReceived) {
      shouldAuthenticate = true;
    }
  } else {
    isWiFiConnected = false;
    sendStatusViaBLE(STATUS_WIFI_FAILED, "Failed to connect (timeout)");
    currentState = STATE_ERROR;
  }
}
