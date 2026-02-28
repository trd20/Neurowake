/*
 * Neurowake Station - BLE Client
 *
 * Manages the BLE central connection to the Neurowake Beacon:
 * scanning, connecting, receiving 30-second EOG epochs via GATT
 * notifications, and issuing power-management commands.
 */

#include "communication/ble_client.h"
#include "core/config.h"
#include "processing/sleep_detector.h"

// BLE Client objects for Beacon connection
BLEClient* pBeaconClient = nullptr;
BLERemoteService* pBeaconService = nullptr;
BLERemoteCharacteristic* pBeaconDataChar = nullptr;
BLERemoteCharacteristic* pBeaconCommandChar = nullptr;
BLEAddress* pBeaconAddress = nullptr;
esp_ble_addr_type_t beaconAddrType = BLE_ADDR_TYPE_PUBLIC;
bool hasBeaconAddress = false;

// ECG data reception buffer
uint16_t ecgDataBuffer[ECG_BUFFER_SIZE];
volatile uint16_t ecgBufferIndex = 0;
volatile bool ecgDataComplete = false;
uint32_t dataReceptionStart = 0;
uint16_t packetsReceived = 0;

// --------------------------------------------------------------------------------
// BLE Client Callbacks
// --------------------------------------------------------------------------------

// Beacon client connection callbacks
class BeaconClientCallbacks : public BLEClientCallbacks {
  void onConnect(BLEClient* pclient) {
    Serial.println("[BLE] Beacon connected - configuring connection parameters...");
    
    // Request fast connection parameters for high-throughput data transfer
    esp_ble_conn_update_params_t conn_params;
    memcpy(conn_params.bda, pclient->getPeerAddress().getNative(), 6);
    conn_params.min_int = 6;    // 7.5ms interval
    conn_params.max_int = 6;    // 7.5ms interval
    conn_params.latency = 0;    // No latency
    conn_params.timeout = 400;  // 4000ms timeout
    
    esp_err_t result = esp_ble_gap_update_conn_params(&conn_params);
    if (result != ESP_OK) {
      Serial.printf("[WARN] Connection parameter update failed: %d\n", result);
    }
    
    delay(100);  // Allow connection parameters to take effect
    isBeaconConnected = true;
    currentState = STATE_DISCOVERING_SERVICES;
    Serial.println("[OK] Connection parameters configured");
  }

  void onDisconnect(BLEClient* pclient) {
    Serial.println("[BLE] Beacon disconnected");
    isBeaconConnected = false;
    ecgBufferIndex = 0;
    ecgDataComplete = false;
    delay(5000);  // Wait before reconnection attempt
    Serial.println("[BLE] Attempting to reconnect...");
    currentState = STATE_SCANNING_BEACON;
  }
};

// --------------------------------------------------------------------------------
// Data Reception
// --------------------------------------------------------------------------------

// Notification callback - receives ECG data packets from Beacon
void beaconDataNotifyCallback(BLERemoteCharacteristic* pBLERemoteCharacteristic, uint8_t* pData, size_t length, bool isNotify) {
  // Validate inputs to prevent crashes
  if (pData == nullptr || length == 0 || length > 512) {
    return;
  }
  
  uint16_t samplesInPacket = length / sizeof(uint16_t);
  
  // Start timing on first packet
  if (ecgBufferIndex == 0) {
    dataReceptionStart = millis();
    packetsReceived = 0;
  }
  
  packetsReceived++;
  
  // Copy samples to buffer with overflow protection
  for (uint16_t i = 0; i < samplesInPacket && ecgBufferIndex < ECG_BUFFER_SIZE; i++) {
    ecgDataBuffer[ecgBufferIndex++] = ((uint16_t*)pData)[i];
  }
  
  // Check if reception is complete
  if (ecgBufferIndex >= ECG_BUFFER_SIZE) {
    ecgDataComplete = true;
    currentState = STATE_PROCESSING_DATA;
  }
}

// --------------------------------------------------------------------------------
// Beacon Scanning and Connection
// --------------------------------------------------------------------------------

// Scan for Neurowake Beacon device
void startBeaconScan() {
  Serial.println("[SCAN] Scanning for Neurowake Beacon...");
  isBeaconScanning = true;
  currentState = STATE_SCANNING_BEACON;
  
  // Configure and start BLE scan
  BLEScan* pBLEScan = BLEDevice::getScan();
  pBLEScan->setActiveScan(true);  // Active scan gets device names
  pBLEScan->setInterval(100);
  pBLEScan->setWindow(99);
  
  BLEScanResults foundDevices = pBLEScan->start(10, false);
  
  Serial.printf("[SCAN] Found %d devices\n", foundDevices.getCount());
  
  // Find best matching device (prioritize name match over service UUID)
  int bestDeviceIndex = -1;
  int matchScore = 0;  // 0=none, 1=UUID match, 2=name match
  
  for (int i = 0; i < foundDevices.getCount(); i++) {
    BLEAdvertisedDevice device = foundDevices.getDevice(i);
    String deviceName = device.getName().c_str();
    bool isNameMatch = (deviceName == "Neurowake Beacon");
    bool hasTargetService = device.isAdvertisingService(BLEUUID(SERVICE_UUID));
    
    if (isNameMatch && matchScore < 2) {
      bestDeviceIndex = i;
      matchScore = 2;
    } else if (hasTargetService && matchScore < 1) {
      bestDeviceIndex = i;
      matchScore = 1;
    }
  }
  
  // Store beacon address and initiate connection
  if (bestDeviceIndex >= 0) {
    BLEAdvertisedDevice device = foundDevices.getDevice(bestDeviceIndex);
    
    Serial.printf("[OK] Found Neurowake Beacon: %s (RSSI: %d)\n", 
                  device.getName().c_str(), device.getRSSI());
    
    if (pBeaconAddress != nullptr) {
      delete pBeaconAddress;
    }
    pBeaconAddress = new BLEAddress(device.getAddress());
    beaconAddrType = device.getAddressType();
    hasBeaconAddress = true;
    
    pBLEScan->clearResults();
    isBeaconScanning = false;
    
    delay(500);  // Brief delay before connection attempt
    connectToBeacon();
    return;
  }
  
  // Beacon not found, retry after delay
  Serial.println("[WARN] Neurowake Beacon not found, retrying...");
  pBLEScan->clearResults();
  isBeaconScanning = false;
  delay(5000);
}

// Connect to Beacon and set up characteristics
void connectToBeacon() {
  if (!hasBeaconAddress || pBeaconAddress == nullptr) {
    Serial.println("[WARN] No beacon address available");
    currentState = STATE_SCANNING_BEACON;
    return;
  }
  
  Serial.println("\n[BLE] Connecting to Neurowake Beacon...");
  currentState = STATE_CONNECTING_BEACON;
  
  // Create client with callbacks if needed
  if (pBeaconClient == nullptr) {
    Serial.println("[BLE] Creating BLE client...");
    pBeaconClient = BLEDevice::createClient();
    pBeaconClient->setClientCallbacks(new BeaconClientCallbacks());
    delay(100);  // Allow client initialization
  }
  
  // Connect to beacon using stored address
  Serial.println("[BLE] Establishing connection...");
  if (!pBeaconClient->connect(*pBeaconAddress, beaconAddrType)) {
    Serial.println("[ERROR] Connection failed");
    hasBeaconAddress = false;
    currentState = STATE_SCANNING_BEACON;
    return;
  }
  delay(200);  // Allow connection to stabilize
  
  // Get service
  Serial.println("[BLE] Discovering service...");
  pBeaconService = pBeaconClient->getService(BLEUUID(SERVICE_UUID));
  if (pBeaconService == nullptr) {
    Serial.println("[ERROR] Service not found");
    pBeaconClient->disconnect();
    currentState = STATE_SCANNING_BEACON;
    return;
  }
  delay(100);  // Reduce stack pressure
  
  // Get characteristics for data reception and command sending
  // Note: getCharacteristic() calls retrieveDescriptors() which is stack-intensive
  Serial.println("[BLE] Getting characteristics...");
  
  // CRITICAL: These operations trigger deep stack recursion
  // Must have significant delays between them to allow stack unwinding
  pBeaconDataChar = pBeaconService->getCharacteristic(BLEUUID(BEACON_DATA_CHAR_UUID));
  delay(250);  // CRITICAL: Extended delay for descriptor retrieval to complete
  
  pBeaconCommandChar = pBeaconService->getCharacteristic(BLEUUID(BEACON_COMMAND_CHAR_UUID));
  delay(250);  // CRITICAL: Extended delay for descriptor retrieval to complete
  
  if (pBeaconDataChar == nullptr || pBeaconCommandChar == nullptr) {
    Serial.println("[ERROR] Characteristics not found");
    pBeaconClient->disconnect();
    currentState = STATE_SCANNING_BEACON;
    return;
  }
  
  // Subscribe to data notifications
  Serial.println("[BLE] Subscribing to notifications...");
  if (pBeaconDataChar->canNotify()) {
    pBeaconDataChar->registerForNotify(beaconDataNotifyCallback);
    delay(200);  // Allow notification setup to complete
  } else {
    Serial.println("[ERROR] Characteristic doesn't support notify");
    pBeaconClient->disconnect();
    currentState = STATE_SCANNING_BEACON;
    return;
  }
  
  // Additional delay before transitioning to data reception
  delay(200);
  
  // Connection established, ready to receive data
  Serial.println("[OK] Connected to beacon successfully");
  isBeaconConnected = true;
  ecgBufferIndex = 0;
  ecgDataComplete = false;
  
  // Yield before state transition
  yield();
  currentState = STATE_RECEIVING_DATA;
}

// --------------------------------------------------------------------------------
// Beacon Control
// --------------------------------------------------------------------------------

// Send sleep command to Beacon (0 = continuous mode, >0 = deep sleep seconds)
void sendSleepCommand(uint32_t sleepSeconds) {
  if (!isBeaconConnected || pBeaconCommandChar == nullptr) return;
  pBeaconCommandChar->writeValue((uint8_t*)&sleepSeconds, sizeof(uint32_t));
}
