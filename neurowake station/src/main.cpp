/*
 * Neurowake Station - Main Application
 * Hardware: Seeed Studio XIAO ESP32S3 Plus
 */

#include <Arduino.h>
#include <WiFi.h>
#include <BLEDevice.h>

#include "core/config.h"
#include "hardware/UserInterface.h"
#include "networking/wifi_manager.h"
#include "networking/supabase_auth.h"
#include "networking/time_sync.h"
#include "communication/ble_client.h"
#include "processing/sleep_detector.h"

// ─────────────────────────────────────────────────────────────────────────────
// SETUP
// ─────────────────────────────────────────────────────────────────────────────

void setup() {
  Serial.begin(115200);

  currentMode = MODE_BOOTING;
  UI_Init();

  currentMode = MODE_PROVISIONING;
  setupNetwork();          // Captive portal: blocks until WiFi connected + token stored

  syncTime();

  if (!authenticateWithSession()) {
    Serial.println("[Main] FATAL: Supabase authentication failed. Rebooting in 5 s.");
    delay(5000);
    ESP.restart();
  }

  testDatabaseConnection();
  fetchCurrentNightData();

  BLEDevice::init(BLE_DEVICE_NAME);
  BLEDevice::setMTU(517);

  currentMode = MODE_SEARCHING_BEACON;
  Serial.println("[Main] Setup complete.");
}

// ─────────────────────────────────────────────────────────────────────────────
// LOOP
// ─────────────────────────────────────────────────────────────────────────────

void loop() {
  UI_Update();

  switch (currentMode) {

    case MODE_SEARCHING_BEACON:
      if (!isBeaconScanning && !isBeaconConnected) {
        startBeaconScan();
      }
      break;

    case MODE_TRACKING_SLEEP:
      if (ecgDataComplete) {
        processECGData();
      }

      // Reception timeout guard
      if (ecgBufferIndex > 0 && (millis() - dataReceptionStart > 60000)) {
        Serial.println("[Main] Reception timeout – reconnecting.");
        if (pBeaconClient && pBeaconClient->isConnected()) {
          pBeaconClient->disconnect();
        }
        ecgBufferIndex    = 0;
        ecgDataComplete   = false;
        isBeaconConnected = false;
        currentMode = MODE_SEARCHING_BEACON;
      }
      break;

    default:
      break;
  }

  // WiFi watchdog – reboot on lost connection
  if (isWiFiConnected && WiFi.status() != WL_CONNECTED) {
    Serial.println("[Main] WiFi lost – rebooting.");
    ESP.restart();
  }
}
