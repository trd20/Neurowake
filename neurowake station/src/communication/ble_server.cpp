/*
 * Neurowake Station - BLE Server
 *
 * GATT peripheral used during first-boot provisioning. Exposes
 * characteristics for receiving Wi-Fi credentials and a Supabase
 * session JWT from the mobile app, and for reporting status back.
 */

#include "communication/ble_server.h"
#include "core/config.h"
#include "networking/wifi_manager.h"
#include <ArduinoJson.h>

// BLE Server objects for device provisioning
BLEServer* pServer = nullptr;
BLEService* pService = nullptr;
BLECharacteristic* pCommandChar = nullptr;
BLECharacteristic* pWiFiListChar = nullptr;
BLECharacteristic* pCredentialsChar = nullptr;
BLECharacteristic* pSessionChar = nullptr;
BLECharacteristic* pStatusChar = nullptr;

// --------------------------------------------------------------------------------
// BLE Callbacks
// --------------------------------------------------------------------------------

// Server connection callbacks
class ServerCallbacks: public BLEServerCallbacks {
  void onConnect(BLEServer* pServer) {
    isBLEConnected = true;
    currentState = STATE_BLE_CONNECTED;
    delay(100);  // Allow BLE stack to stabilize
    sendStatusViaBLE(STATUS_READY, "Device ready for provisioning");
  }

  void onDisconnect(BLEServer* pServer) {
    isBLEConnected = false;
    // Restart advertising if not fully provisioned
    if (!isWiFiConnected || !isSupabaseAuthenticated) {
      currentState = STATE_BLE_ADVERTISING;
      delay(100);
      startBLEAdvertising();
    }
  }
};

// Command characteristic callback - handles control commands from mobile app
class CommandCallbacks: public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* pCharacteristic) {
    std::string value = pCharacteristic->getValue();
    if (value.length() == 0) return;
    
    String command = String(value.c_str());
    command.trim();
    
    // Handle different command types
    if (command == CMD_SCAN_WIFI) {
      shouldScanWiFi = true;
    } else if (command == CMD_CONNECT) {
      if (wifiCredentialsReceived) {
        shouldConnectWiFi = true;
      } else {
        sendStatusViaBLE(STATUS_ERROR, "No credentials received");
      }
    } else if (command == CMD_GET_STATUS) {
      if (isSupabaseAuthenticated) {
        sendStatusViaBLE(STATUS_COMPLETE, "Fully provisioned");
      } else if (isWiFiConnected) {
        sendStatusViaBLE(STATUS_WIFI_CONNECTED, "WiFi connected, awaiting session");
      } else {
        sendStatusViaBLE(STATUS_READY, "Ready for provisioning");
      }
    } else if (command == CMD_DISCONNECT) {
      WiFi.disconnect();
      isWiFiConnected = false;
      isSupabaseAuthenticated = false;
      supabaseAccessToken = "";
      currentState = STATE_BLE_CONNECTED;
      sendStatusViaBLE(STATUS_READY, "Disconnected, ready for new provisioning");
    }
  }
};

// WiFi credentials callback - receives SSID and password from mobile app
class CredentialsCallbacks: public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* pCharacteristic) {
    std::string value = pCharacteristic->getValue();
    if (value.length() == 0) return;
    
    // Parse JSON: {"ssid": "...", "password": "..."}
    JsonDocument doc;
    if (deserializeJson(doc, value.c_str())) {
      sendStatusViaBLE(STATUS_ERROR, "Invalid credentials format");
      return;
    }
    
    if (!doc.containsKey("ssid")) {
      sendStatusViaBLE(STATUS_ERROR, "Missing SSID in credentials");
      return;
    }
    
    selectedSSID = doc["ssid"].as<String>();
    selectedPassword = doc.containsKey("password") ? doc["password"].as<String>() : "";
    wifiCredentialsReceived = true;
    currentState = STATE_WAITING_CREDENTIALS;
    sendStatusViaBLE(STATUS_READY, "Credentials received, send CONNECT command");
  }
};

// Session callback - receives Supabase authentication session from mobile app
class SessionCallbacks: public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* pCharacteristic) {
    std::string value = pCharacteristic->getValue();
    if (value.length() == 0) return;
    
    // Parse JSON: {"access_token": "...", "refresh_token": "...", "user_id": "..."}
    JsonDocument doc;
    if (deserializeJson(doc, value.c_str())) {
      sendStatusViaBLE(STATUS_ERROR, "Invalid session format");
      return;
    }
    
    if (!doc.containsKey("access_token")) {
      sendStatusViaBLE(STATUS_ERROR, "Missing access_token in session");
      return;
    }
    
    // Extract session tokens and user ID
    supabaseAccessToken = doc["access_token"].as<String>();
    if (doc.containsKey("refresh_token")) {
      supabaseRefreshToken = doc["refresh_token"].as<String>();
    }
    if (doc.containsKey("user_id")) {
      authenticatedUserId = doc["user_id"].as<String>();
    } else if (doc.containsKey("user") && doc["user"].containsKey("id")) {
      authenticatedUserId = doc["user"]["id"].as<String>();
    }
    
    sessionReceived = true;
    
    // Authenticate immediately if WiFi is already connected
    if (isWiFiConnected) {
      shouldAuthenticate = true;
    } else {
      sendStatusViaBLE(STATUS_READY, "Session stored, connect WiFi first");
    }
  }
};

// --------------------------------------------------------------------------------
// BLE Utility Functions
// --------------------------------------------------------------------------------

// Send status update to mobile app via BLE
void sendStatusViaBLE(const char* status, const char* message) {
  if (!isBLEConnected || pStatusChar == nullptr) return;
  
  // Build status JSON with current state
  JsonDocument doc;
  doc["status"] = status;
  if (strlen(message) > 0) doc["message"] = message;
  doc["wifi_connected"] = isWiFiConnected;
  doc["authenticated"] = isSupabaseAuthenticated;
  
  String jsonStr;
  serializeJson(doc, jsonStr);
  
  // Send with small delays to ensure BLE stack reliability
  delay(20);
  pStatusChar->setValue(jsonStr.c_str());
  pStatusChar->notify();
  delay(20);
}

// Send scanned WiFi networks list to mobile app
void sendWiFiListViaBLE() {
  if (!isBLEConnected || pWiFiListChar == nullptr) {
    Serial.println("[WARN] Cannot send WiFi list: BLE not connected or characteristic null");
    return;
  }

  Serial.println("\n[INFO] Preparing WiFi list for BLE transmission...");
  Serial.printf("   Networks found: %d\n", networkCount);
  
  // Build JSON array of available networks
  // BLE characteristic max size is ~512 bytes - limit networks to fit
  JsonDocument doc;
  JsonArray networks = doc.to<JsonArray>();
  
  int networksAdded = 0;
  const int MAX_BLE_PAYLOAD = 480; // Safe limit below 512 bytes
  
  for (int i = 0; i < networkCount; i++) {
    JsonObject network = networks.add<JsonObject>();
    network["ssid"] = scannedSSIDs[i];
    network["rssi"] = scannedRSSI[i];
    network["security"] = getEncryptionType(scannedEncryption[i]);
    network["quality"] = getSignalQuality(scannedRSSI[i]);
    network["open"] = (scannedEncryption[i] == WIFI_AUTH_OPEN);
    
    // Check if we're approaching the size limit
    String testStr;
    serializeJson(doc, testStr);
    
    if (testStr.length() > MAX_BLE_PAYLOAD) {
      // Remove the last network we just added
      networks.remove(networks.size() - 1);
      Serial.printf("   [WARN] Size limit reached - sending top %d networks (sorted by signal)\n", networksAdded);
      break;
    }
    
    networksAdded++;
  }
  
  String jsonStr;
  serializeJson(doc, jsonStr);
  
  Serial.printf("   JSON size: %d bytes\n", jsonStr.length());
  Serial.printf("   Networks included: %d\n", networksAdded);
  Serial.println("   Sample: " + jsonStr.substring(0, min(100, (int)jsonStr.length())) + "...");
  
  delay(20);
  pWiFiListChar->setValue(jsonStr.c_str());
  pWiFiListChar->notify();
  delay(20);
  
  Serial.println("[OK] WiFi list sent via BLE");
  sendStatusViaBLE(STATUS_WIFI_LIST_READY, "WiFi networks available");
}

// --------------------------------------------------------------------------------
// BLE Initialization
// --------------------------------------------------------------------------------

// Start BLE advertising to make device discoverable
void startBLEAdvertising() {
  BLEAdvertising* pAdvertising = BLEDevice::getAdvertising();
  pAdvertising->addServiceUUID(SERVICE_UUID);
  pAdvertising->setScanResponse(true);
  pAdvertising->setMinPreferred(0x06);
  pAdvertising->setMaxPreferred(0x12);
  BLEDevice::startAdvertising();
  currentState = STATE_BLE_ADVERTISING;
}

// Initialize BLE server with provisioning service and characteristics
void initBLE() {
  BLEDevice::init(BLE_DEVICE_NAME);
  BLEDevice::setMTU(517);  // Maximum MTU for ESP32
  
  // Create server with callbacks
  pServer = BLEDevice::createServer();
  pServer->setCallbacks(new ServerCallbacks());
  
  // Create provisioning service
  pService = pServer->createService(SERVICE_UUID);
  
  // Command characteristic - receives control commands
  pCommandChar = pService->createCharacteristic(CHAR_COMMAND_UUID, BLECharacteristic::PROPERTY_WRITE);
  pCommandChar->setCallbacks(new CommandCallbacks());
  
  // WiFi list characteristic - sends available networks
  pWiFiListChar = pService->createCharacteristic(CHAR_WIFI_LIST_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  pWiFiListChar->addDescriptor(new BLE2902());
  
  // Credentials characteristic - receives WiFi credentials
  pCredentialsChar = pService->createCharacteristic(CHAR_CREDENTIALS_UUID, BLECharacteristic::PROPERTY_WRITE);
  pCredentialsChar->setCallbacks(new CredentialsCallbacks());
  
  // Session characteristic - receives Supabase auth session
  pSessionChar = pService->createCharacteristic(CHAR_SESSION_UUID, BLECharacteristic::PROPERTY_WRITE);
  pSessionChar->setCallbacks(new SessionCallbacks());
  
  // Status characteristic - sends provisioning status updates
  pStatusChar = pService->createCharacteristic(CHAR_STATUS_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  pStatusChar->addDescriptor(new BLE2902());
  pStatusChar->setValue("{\"status\":\"INITIALIZING\"}");
  
  pService->start();
  startBLEAdvertising();
}
