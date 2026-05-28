/*
 * Neurowake Station - BLE Server
 *
 * GATT peripheral used during first-boot provisioning. Exposes
 * characteristics for receiving Wi-Fi credentials and a Supabase
 * session JWT from the mobile app, and for reporting status back.
 *
 * All BLE callbacks run on the BTC_TASK stack (~3 KB). Heavy work
 * (HTTPS, JSON, memory allocation) is deferred to the main loop via
 * boolean flags.  Notifications are queued the same way to avoid
 * stack overflow in the BLE controller task.
 */

#include "communication/ble_server.h"
#include "core/config.h"
#include "networking/wifi_manager.h"
#include "hardware/interface_controller.h"
#include <ArduinoJson.h>

// BLE Server objects
BLEServer*          pServer         = nullptr;
BLEService*         pService        = nullptr;
BLECharacteristic*  pCommandChar    = nullptr;
BLECharacteristic*  pWiFiListChar   = nullptr;
BLECharacteristic*  pCredentialsChar = nullptr;
BLECharacteristic*  pSessionChar    = nullptr;
BLECharacteristic*  pStatusChar     = nullptr;

// --------------------------------------------------------------------------------
// BLE Callbacks
// --------------------------------------------------------------------------------

class ServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer* pServer) override {
    isBLEConnected = true;
    currentState   = STATE_BLE_CONNECTED;
    Serial.println("[BLE] Client connected");
    // Report the real provisioning state so the app always has accurate
    // context regardless of when it connects or reconnects.
    if (isSupabaseAuthenticated) {
      queueStatusNotification(STATUS_COMPLETE, "Fully provisioned");
    } else if (isWiFiConnected) {
      queueStatusNotification(STATUS_WIFI_CONNECTED, "WiFi connected — send session JWT");
    } else {
      queueStatusNotification(STATUS_READY, "Device ready for provisioning");
    }
  }

  void onDisconnect(BLEServer* pServer) override {
    isBLEConnected = false;
    Serial.println("[BLE] Client disconnected");

    // Resume advertising if provisioning is not yet complete so the app
    // can reconnect after any accidental drop.
    if (!isWiFiConnected || !isSupabaseAuthenticated) {
      currentState = STATE_BLE_ADVERTISING;
      delay(100);
      startBLEAdvertising();
    }
  }
};

// Command characteristic — control messages from the mobile app
class CommandCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* pChar) override {
    std::string raw = pChar->getValue();
    if (raw.empty()) return;

    String cmd = String(raw.c_str());
    cmd.trim();
    Serial.printf("[BLE] Command: '%s'\n", cmd.c_str());

    if (cmd == CMD_SCAN_WIFI) {
      shouldScanWiFi = true;
    } else if (cmd == CMD_CONNECT) {
      if (wifiCredentialsReceived) {
        shouldConnectWiFi = true;
      } else {
        queueStatusNotification(STATUS_ERROR, "No credentials received");
      }
    } else if (cmd == CMD_GET_STATUS) {
      if (isSupabaseAuthenticated) {
        queueStatusNotification(STATUS_COMPLETE, "Fully provisioned");
      } else if (isWiFiConnected) {
        queueStatusNotification(STATUS_WIFI_CONNECTED, "WiFi connected, awaiting session");
      } else {
        queueStatusNotification(STATUS_READY, "Ready for provisioning");
      }
    } else if (cmd == CMD_DISCONNECT) {
      WiFi.disconnect(false);
      isWiFiConnected         = false;
      isSupabaseAuthenticated = false;
      supabaseAccessToken     = "";
      currentState = STATE_BLE_CONNECTED;
      queueStatusNotification(STATUS_READY, "Disconnected — ready for new provisioning");
    }
  }
};

// WiFi credentials characteristic — receives SSID and password
class CredentialsCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* pChar) override {
    std::string raw = pChar->getValue();
    if (raw.empty()) return;

    Serial.printf("[BLE] Credentials received (%d bytes)\n", raw.length());

    JsonDocument doc;
    if (deserializeJson(doc, raw.c_str())) {
      Serial.println("[BLE] Invalid credentials JSON");
      queueStatusNotification(STATUS_ERROR, "Invalid credentials format");
      return;
    }

    if (!doc["ssid"].is<const char*>()) {
      Serial.println("[BLE] Missing SSID");
      queueStatusNotification(STATUS_ERROR, "Missing SSID");
      return;
    }

    selectedSSID     = doc["ssid"].as<String>();
    selectedPassword = doc["password"].is<const char*>() ? doc["password"].as<String>() : "";
    wifiCredentialsReceived = true;

    Serial.printf("[BLE] SSID='%s' password=%s\n",
                  selectedSSID.c_str(),
                  selectedPassword.length() > 0 ? "(set)" : "(none)");

    queueStatusNotification(STATUS_READY, "Credentials received");
  }
};

// Session characteristic — receives Supabase JWT session
class SessionCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* pChar) override {
    std::string raw = pChar->getValue();
    if (raw.empty()) return;

    Serial.printf("[BLE] Session received (%d bytes)\n", raw.length());

    JsonDocument doc;
    if (deserializeJson(doc, raw.c_str())) {
      Serial.println("[BLE] Invalid session JSON");
      queueStatusNotification(STATUS_ERROR, "Invalid session format");
      return;
    }

    if (!doc["access_token"].is<const char*>()) {
      Serial.println("[BLE] Missing access_token");
      queueStatusNotification(STATUS_ERROR, "Missing access_token");
      return;
    }

    supabaseAccessToken = doc["access_token"].as<String>();

    if (doc["refresh_token"].is<const char*>()) {
      supabaseRefreshToken = doc["refresh_token"].as<String>();
    }

    if (doc["user_id"].is<const char*>()) {
      authenticatedUserId = doc["user_id"].as<String>();
    } else if (doc["user"]["id"].is<const char*>()) {
      authenticatedUserId = doc["user"]["id"].as<String>();
    }

    sessionReceived = true;

    Serial.printf("[BLE] Session stored (user=%s)\n",
                  authenticatedUserId.length() > 0 ? authenticatedUserId.c_str() : "unknown");

    if (isWiFiConnected) {
      shouldAuthenticate = true;
    } else {
      queueStatusNotification(STATUS_READY, "Session stored — connect WiFi first");
    }
  }
};

// --------------------------------------------------------------------------------
// Status Notifications
// --------------------------------------------------------------------------------

void sendStatusViaBLE(const char* status, const char* message) {
  if (!isBLEConnected || pStatusChar == nullptr) return;

  char buf[256];
  snprintf(buf, sizeof(buf),
           "{\"status\":\"%s\",\"message\":\"%s\",\"wifi_connected\":%s,\"authenticated\":%s}",
           status,
           message ? message : "",
           isWiFiConnected ? "true" : "false",
           isSupabaseAuthenticated ? "true" : "false");

  delay(50);
  pStatusChar->setValue(buf);
  pStatusChar->notify();
  delay(50);
}

// Set the WiFi list value and notify
void sendWiFiListViaBLE(const String& json) {
  if (!isBLEConnected || pWiFiListChar == nullptr) {
    Serial.println("[BLE] Cannot send WiFi list — not connected");
    return;
  }

  Serial.printf("[BLE] WiFi list notify (%d bytes)\n", json.length());

  delay(100);
  pWiFiListChar->setValue(json.c_str());
  pWiFiListChar->notify();
  delay(200);
}

// --------------------------------------------------------------------------------
// Deferred Notification Queue
// --------------------------------------------------------------------------------

void queueStatusNotification(const char* status, const char* message) {
  strncpy(pendingStatusCode, status, sizeof(pendingStatusCode) - 1);
  pendingStatusCode[sizeof(pendingStatusCode) - 1] = '\0';
  strncpy(pendingStatusMessage, message ? message : "", sizeof(pendingStatusMessage) - 1);
  pendingStatusMessage[sizeof(pendingStatusMessage) - 1] = '\0';
  pendingStatusNotification = true;
}

void processPendingNotifications() {
  if (!pendingStatusNotification) return;
  pendingStatusNotification = false;
  sendStatusViaBLE(pendingStatusCode, pendingStatusMessage);
}

// --------------------------------------------------------------------------------
// BLE Initialisation
// --------------------------------------------------------------------------------

void startBLEAdvertising() {
  BLEAdvertising* pAdv = BLEDevice::getAdvertising();
  pAdv->addServiceUUID(SERVICE_UUID);
  pAdv->setScanResponse(true);
  pAdv->setMinPreferred(0x06);
  pAdv->setMaxPreferred(0x12);
  BLEDevice::startAdvertising();
  currentState = STATE_BLE_ADVERTISING;
  Serial.println("[BLE] Advertising started");
}

void stopBLEForWiFiConnect() {
  Serial.println("[BLE] Stopping BLE stack to free radio for WiFi...");

  // Stop advertising before disconnecting clients
  if (pServer != nullptr) {
    BLEDevice::getAdvertising()->stop();
    delay(200);
    // Full stack teardown releases the shared 2.4 GHz radio unconditionally.
    // pServer/pService pointers become invalid after this call — initBLE()
    // must be called to rebuild the provisioning server afterwards.
    BLEDevice::deinit(false);
    delay(500);
  }

  isBLEConnected = false;
  pServer         = nullptr;
  pService        = nullptr;

  Serial.println("[BLE] Stack down — WiFi has exclusive radio access");
}

void initBLE() {
  BLEDevice::init(BLE_DEVICE_NAME);
  BLEDevice::setMTU(517);

  pServer = BLEDevice::createServer();
  pServer->setCallbacks(new ServerCallbacks());

  // Allocate extra handles to accommodate five characteristics + two descriptors
  pService = pServer->createService(BLEUUID(SERVICE_UUID), 25);

  // Command (Write)
  pCommandChar = pService->createCharacteristic(
      CHAR_COMMAND_UUID, BLECharacteristic::PROPERTY_WRITE);
  pCommandChar->setCallbacks(new CommandCallbacks());

  // WiFi list (Read + Notify)
  pWiFiListChar = pService->createCharacteristic(
      CHAR_WIFI_LIST_UUID,
      BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  pWiFiListChar->addDescriptor(new BLE2902());

  // Credentials (Write)
  pCredentialsChar = pService->createCharacteristic(
      CHAR_CREDENTIALS_UUID, BLECharacteristic::PROPERTY_WRITE);
  pCredentialsChar->setCallbacks(new CredentialsCallbacks());

  // Session (Write)
  pSessionChar = pService->createCharacteristic(
      CHAR_SESSION_UUID, BLECharacteristic::PROPERTY_WRITE);
  pSessionChar->setCallbacks(new SessionCallbacks());

  // Status (Read + Notify)
  pStatusChar = pService->createCharacteristic(
      CHAR_STATUS_UUID,
      BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  pStatusChar->addDescriptor(new BLE2902());
  pStatusChar->setValue("{\"status\":\"INITIALIZING\"}");

  pService->start();
  startBLEAdvertising();

  Serial.println("[BLE] Server initialised");
  Serial.printf("[BLE] Device: %s  Service: %s\n", BLE_DEVICE_NAME, SERVICE_UUID);

  showProvisioningStatus("BLE Ready", "Waiting for App");
}
