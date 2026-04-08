/*
 * Neurowake Station - Main Application
 *
 * Orchestrates all modules across two sequential phases:
 *
 *   Phase 1 — Provisioning (WiFi + Supabase)
 *     On every boot the station exposes a BLE GATT server for the mobile
 *     app to supply WiFi credentials and a Supabase session.
 *
 *   Phase 2 — Beacon Communication
 *     Once provisioned, the station switches the BLE stack from server
 *     (GATT peripheral) to client (GATT central), connects to the
 *     Neurowake Beacon, and begins real-time sleep stage classification.
 *
 * Hardware: Seeed Studio XIAO ESP32S3 Plus
 */

#include <Arduino.h>
#include <WiFi.h>

#include "core/config.h"
#include "communication/ble_server.h"
#include "communication/ble_client.h"
#include "networking/wifi_manager.h"
#include "networking/supabase_auth.h"
#include "networking/time_sync.h"
#include "processing/sleep_detector.h"
#include "processing/awakening_manager.h"
#include "processing/sleep_database.h"
#include "hardware/interface_controller.h"

// --------------------------------------------------------------------------------
// Post-Provisioning Transition
// --------------------------------------------------------------------------------

// Tear down BLE server, re-init for client mode, and enter beacon scanning.
static void transitionToBeaconMode() {
  Serial.println("\n--- PROVISIONING COMPLETE | SWITCHING TO BEACON MODE ---\n");

  // Sync system clock before entering operational mode
  syncTime();

  // Tear down the provisioning GATT server cleanly, then restart the BLE
  // stack in central (client) mode.
  //
  // IMPORTANT: use deinit(false) — release_memory=false.
  // deinit(true) calls esp_bt_controller_mem_release(), which permanently
  // hands the BT controller memory pool back to the system heap.  That
  // allocation is one-way: subsequent init() calls will start the controller
  // without the memory it needs for GAP, causing every
  // esp_ble_gap_set_scan_params call to return ESP_ERR_INVALID_STATE (259).
  if (pServer != nullptr || BLEDevice::getInitialized()) {
    Serial.println("[BLE] Stopping provisioning server...");
    if (BLEDevice::getInitialized()) {
      BLEDevice::getAdvertising()->stop();
      delay(200);
    }
    if (pService != nullptr) {
      pService->stop();
      delay(100);
    }
    BLEDevice::deinit(false);  // release_memory=false: keep BT memory pool intact
    delay(500);
  }

  pServer  = nullptr;
  pService = nullptr;

  BLEDevice::init(BLE_DEVICE_NAME);

  // Match the Beacon's requestMtuExchange(247) exactly so no second MTU
  // exchange is attempted after the link is up (which Bluefruit rejects).
  BLEDevice::setMTU(247);

  // Allow the BT controller and WiFi/BT coexistence to fully settle before
  // the first GAP scan window is opened.
  delay(2000);
  Serial.println("[BLE] Stack reinitialised for client mode");
  Serial.printf("[MEM] Free heap: %d bytes\n", ESP.getFreeHeap());

  showProvisioningStatus("Connecting...", "Seeking Beacon");
  currentState = STATE_SCANNING_BEACON;
}

// --------------------------------------------------------------------------------
// Setup
// --------------------------------------------------------------------------------

void setup() {
  Serial.begin(115200);
  delay(2000);

  // Hardware peripherals
  initLED();
  initButtons();
  initDisplay();
  initAudio();

  // WiFi driver (STA mode, no connection yet)
  initWiFi();

  Serial.println("");
  Serial.println("--- Neurowake Station ---");
  Serial.println("    Seeed Studio XIAO ESP32S3\n");

  // Every boot starts with BLE provisioning — no NVS fast-path.
  Serial.println("Provisioning protocol:");
  Serial.println("   1. Connect via BLE from mobile app");
  Serial.println("   2. Scan WiFi networks");
  Serial.println("   3. Select network and enter password");
  Serial.println("   4. Send Supabase session for auth");
  Serial.println("   5. Device confirms successful connection\n");

  initBLE();
  showProvisioningStatus("BLE Ready", "Connect in App");
  Serial.printf("[INFO] Waiting for app — BLE name: %s\n", BLE_DEVICE_NAME);
}

// --------------------------------------------------------------------------------
// Loop
// --------------------------------------------------------------------------------

void loop() {
  // --- Hardware updates (non-blocking) ---
  updateLEDState();
  checkButtons();
  updateDisplayLoop();
  updateAudioLoop();
  yield();

  // --- BLE notification dispatch ---
  processPendingNotifications();

  // --- WiFi async operations (scan + connect polling) ---
  wifiLoop();

  // --- Button handlers ---
  if (button1Pressed) {
    button1Pressed = false;
    showButtonMessage(1);
  }

  if (button2Pressed) {
    button2Pressed = false;
    if (isAlarmPlaying) { stopAlarm(); } else { playAlarm(); }
  }

  // --- Epoch processing (beacon mode) ---
  if (epochReady) {
    epochReady = false;
    uint32_t freeHeap = ESP.getFreeHeap();
    if (freeHeap < 50000) {
      Serial.printf("[WARN] Low heap (%d bytes) — skipping epoch\n", freeHeap);
      ecgBufferIndex = 0;
    } else {
      processEOGData();
    }
  }

  // -----------------------------------------------------------------------
  // Phase 1 — Provisioning triggers (set by BLE callbacks, handled here)
  // -----------------------------------------------------------------------
  if (shouldScanWiFi) {
    shouldScanWiFi = false;
    requestWiFiScan();
  }

  if (shouldConnectWiFi) {
    shouldConnectWiFi = false;
    requestWiFiConnect();
  }

  if (shouldAuthenticate) {
    shouldAuthenticate = false;
    authenticateWithSession();
  }

  if (shouldTestDatabase) {
    shouldTestDatabase = false;
    delay(200);
    testDatabaseConnection();

    if (currentState == STATE_COMPLETE) {
      transitionToBeaconMode();
    }
  }

  // -----------------------------------------------------------------------
  // Phase 2 — Beacon communication
  // -----------------------------------------------------------------------
  if (currentState == STATE_SCANNING_BEACON ||
      currentState == STATE_OPERATIONAL     ||
      currentState == STATE_PROCESSING_DATA) {

    if (!isBeaconConnected) {
      currentState = STATE_SCANNING_BEACON;
      showProvisioningStatus("Connecting...", "Seeking Beacon");
      if (!connectToBeacon()) {
        showProvisioningStatus("Not found", "Retrying in 5s");
        delay(5000);
      }
      return;
    }
  }

  // Small delay to prevent a tight loop from starving other FreeRTOS tasks
  delay(10);
}