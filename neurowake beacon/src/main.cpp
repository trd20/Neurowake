
#include <bluefruit.h>
#include <Adafruit_SPIFlash.h>

// ===========================
// Configuration Constants
// ===========================
#define DEVICE_NAME           "Neurowake Beacon"  // Must match Station's scan filter
#define RECORDING_DURATION_MS 30000   // Recording duration (30 seconds)
#define SLEEP_DURATION_MS     1500    // Sleep duration (1.5 seconds)
#define SAMPLE_COUNT          1500    // Number of data points to collect
#define SAMPLE_INTERVAL_MS    (RECORDING_DURATION_MS / SAMPLE_COUNT)  // ~20ms per sample
#define AD8232_OUTPUT_PIN     1      // AD8232 output pin

// BLE UUIDs 
#define SERVICE_UUID          "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define DATA_CHAR_UUID        "beb5483e-36e1-4688-b7f5-ea07361b26a8"
#define COMMAND_CHAR_UUID     "d8f3c8a1-1fb5-459e-8fcc-c5c9c331914b"

// ===========================
// Hardware Objects
// ===========================
Adafruit_FlashTransport_QSPI flashTransport;
Adafruit_SPIFlash flash(&flashTransport);

// BLE Service and Characteristic - Matching Neurowake Station
BLEService eogService(SERVICE_UUID);
BLECharacteristic eogDataChar(DATA_CHAR_UUID);
BLECharacteristic eogCommandChar(COMMAND_CHAR_UUID);

// ===========================
// State Variables
// ===========================
bool isConnected = false;
uint16_t eogData[SAMPLE_COUNT];  // Buffer to store EOG samples
uint16_t sampleIndex = 0;

// ===========================
// Function Prototypes
// ===========================
void setupBluetooth();
void startAdvertising();
void recordEOGData();
void sendDataViaBLE();
void enterLightSleep();
void configurePowerSaving();
void activateAD8232();
void deactivateAD8232();

// ===========================
// BLE Callback Functions
// ===========================
void connect_callback(uint16_t conn_handle) {
  isConnected = true;
  
  BLEConnection* connection = Bluefruit.Connection(conn_handle);
  char central_name[32] = { 0 };
  connection->getPeerName(central_name, sizeof(central_name));
  
  // Request PHY 2M for 2x faster data rate (2Mbit/sec modulation)
  connection->requestPHY();
  delay(1000); // delay for request to complete
  
  // Request data length extension (27 --> 251 bytes)
  connection->requestDataLengthUpdate();
  
  // Request MTU exchange (23 --> 247 bytes) - CRITICAL for large packets
  connection->requestMtuExchange(247); // 244 data + 3 overhead
  
  // Request connection parameters optimized for throughput (7.5ms interval)
  connection->requestConnectionParameter(6);
  delay(1000); // delay for request to complete
}

void disconnect_callback(uint16_t conn_handle, uint8_t reason) {
  (void) conn_handle;
  (void) reason;
  isConnected = false;
  
  // Restart advertising if disconnected
  startAdvertising();
}

// ===========================
// Setup Function
// ===========================
void setup() {
  // Enable DC-DC converter for power efficiency
  NRF_POWER->DCDCEN = 1;
  
  // Disable built-in LED for power saving
  Bluefruit.autoConnLed(false);    // Disable auto connection LED
  Bluefruit.setConnLedInterval(0); // Disable connection LED blinking
  
  // Configure power saving settings
  configurePowerSaving();
  
  // Initialize Bluetooth
  setupBluetooth();
  
  // Start advertising
  startAdvertising();
}

// ===========================
// Main Loop
// ===========================
void loop() {
  // Wait for connection before starting recording cycle
  if (!isConnected) {
    delay(100);
    return;
  }
  
  // Recording phase: Activate sensor and collect data
  activateAD8232();
  recordEOGData();
  
  // Send collected data via BLE
  if (isConnected) {
    sendDataViaBLE();
  }
  
  // Sleep phase: Deactivate sensor and sleep
  deactivateAD8232();
  enterLightSleep();
}

// ===========================
// Bluetooth Setup
// ===========================
void setupBluetooth() {
  // Configure for maximum bandwidth BEFORE Bluefruit.begin()
  Bluefruit.configPrphBandwidth(BANDWIDTH_MAX);
  Bluefruit.configUuid128Count(15);
  
  Bluefruit.begin();
  Bluefruit.setTxPower(0); // 0dBm for close proximity (saves power)
  Bluefruit.setName(DEVICE_NAME);
  Bluefruit.setConnLedInterval(50);
  
  // Configure for maximum throughput
  Bluefruit.Periph.setConnInterval(6, 12); // 7.5ms - 15ms connection interval
  
  // Set connection callbacks
  Bluefruit.Periph.setConnectCallback(connect_callback);
  Bluefruit.Periph.setDisconnectCallback(disconnect_callback);
  
  // Configure EOG Service - must be done BEFORE adding characteristics
  eogService.begin();
  
  // Configure EOG Data Characteristic - add to service AFTER service.begin()
  eogDataChar.setProperties(CHR_PROPS_NOTIFY);
  eogDataChar.setPermission(SECMODE_OPEN, SECMODE_NO_ACCESS);
  eogDataChar.setFixedLen(244); // Fixed length for maximum throughput
  eogDataChar.begin();
  
  // Write initial value
  uint8_t initialData[2] = {0, 0};
  eogDataChar.write(initialData, 2);
  
  // Configure Command Characteristic (for Station to send commands)
  eogCommandChar.setProperties(CHR_PROPS_WRITE);
  eogCommandChar.setPermission(SECMODE_OPEN, SECMODE_OPEN);
  eogCommandChar.setMaxLen(20);
  eogCommandChar.begin();
}

// ===========================
// Start BLE Advertising
// ===========================
void startAdvertising() {
  Bluefruit.Advertising.addFlags(BLE_GAP_ADV_FLAGS_LE_ONLY_GENERAL_DISC_MODE);
  Bluefruit.Advertising.addTxPower();
  Bluefruit.Advertising.addName();
  Bluefruit.Advertising.addService(eogService); // Add the EOG service to advertising
  
  // Set advertising interval (in units of 0.625 ms)
  Bluefruit.Advertising.restartOnDisconnect(true);
  Bluefruit.Advertising.setInterval(32, 244); // Fast mode: 20ms - 152.5ms
  Bluefruit.Advertising.setFastTimeout(30);   // Fast mode timeout (seconds)
  
  Bluefruit.Advertising.start(0); // 0 = Don't stop advertising after n seconds
}

// ===========================
// Record EOG Data
// ===========================
void recordEOGData() {
  sampleIndex = 0;
  unsigned long startTime = millis();
  unsigned long nextSampleTime = startTime;
  
  while (sampleIndex < SAMPLE_COUNT) {
    unsigned long currentTime = millis();
    
    // Check if it's time for the next sample
    if (currentTime >= nextSampleTime) {
      // Read analog value from AD8232
      eogData[sampleIndex] = analogRead(AD8232_OUTPUT_PIN);
      
      sampleIndex++;
      nextSampleTime += SAMPLE_INTERVAL_MS;
    }
    
    // Small delay to prevent busy waiting
    delayMicroseconds(100);
  }
}

// ===========================
// Send Data via BLE
// ===========================
void sendDataViaBLE() {
  if (!isConnected) return;
  
  // Use 244 bytes per packet (max MTU payload after negotiation)
  // This matches msfujino's optimized settings
  const uint16_t DATA_NUM = 244; // Maximum payload: 244 bytes
  const uint16_t SAMPLES_PER_PACKET = DATA_NUM / 2; // 122 samples per packet
  
  uint16_t offset = 0;
  
  while (offset < SAMPLE_COUNT && isConnected) {
    uint16_t remaining = SAMPLE_COUNT - offset;
    uint16_t samplesToSend = (remaining < SAMPLES_PER_PACKET) ? remaining : SAMPLES_PER_PACKET;
    
    // Send notification
    eogDataChar.notify((uint8_t*)&eogData[offset], samplesToSend * 2);
    
    offset += samplesToSend;
    
    // Critical timing: allow ~2.8ms between transmissions
    // This prevents overwhelming the BLE stack while maximizing throughput
    delayMicroseconds(800);
    delay(2);
  }
}

// ===========================
// Configure Power Saving
// ===========================
void configurePowerSaving() {
  // Initially deactivate AD8232 sensor
  deactivateAD8232();

  // Disable all unused pins to minimize power consumption
  for (int pin = 0; pin <= 10; pin++) {
    if (pin != AD8232_OUTPUT_PIN) {
      pinMode(pin, INPUT);
      digitalWrite(pin, LOW);
    }
  }
}

// ===========================
// Activate AD8232 Sensor
// ===========================
void activateAD8232() {
  // Configure AD8232 pins for operation
  pinMode(AD8232_OUTPUT_PIN, INPUT);      // Analog output
  
  // Allow sensor to stabilize
  delay(100);
}

// ===========================
// Deactivate AD8232 Sensor
// ===========================
void deactivateAD8232() {
  // Set all AD8232 pins to low power state
  pinMode(AD8232_OUTPUT_PIN, INPUT);
  digitalWrite(AD8232_OUTPUT_PIN, LOW);
}

// ===========================
// Enter Light Sleep Mode
// ===========================
void enterLightSleep() {
  // Put onboard Flash into deep power-down mode
  flashTransport.begin();
  flashTransport.runCommand(0xB9); // Enter deep power-down mode
  delayMicroseconds(5); // tDP=3uS
  flashTransport.end();

  // Use proper System-ON sleep with WFI (Wait For Interrupt) pattern
  // This is msfujino's proven method for achieving <5uA sleep current
  // Reference: https://forum.seeedstudio.com/t/system-on-sleep-of-xiao-ble/270472/13
  
  unsigned long sleepStart = millis();
  unsigned long sleepTarget = sleepStart + SLEEP_DURATION_MS;
  
  while (millis() < sleepTarget) {
    // Enter sleep using ARM Cortex-M4 WFI instruction
    // This puts the CPU into low-power mode until an interrupt occurs
    __WFI();  // Wait For Interrupt
    __SEV();  // Set Event (to wake up)
    __WFI();  // Wait For Interrupt again (the proper sleep happens here)
  }
}