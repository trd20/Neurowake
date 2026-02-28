/*
 * Neurowake Station - Main Application
 * 
 * This is the main orchestration file that coordinates all modules.
 * Individual functionalities are now organized in separate files:
 * 
 * - config.h/cpp: Configuration constants and global state
 * - ble_server.h/cpp: BLE server for provisioning (WiFi + Supabase)
 * - ble_client.h/cpp: BLE client for connecting to Neurowake Beacon
 * - wifi_manager.h/cpp: WiFi scanning and connection
 * - supabase_auth.h/cpp: Supabase authentication and API calls
 * - sleep_detector.h/cpp: ECG data processing and sleep stage detection
 * - led_controller.h/cpp: LED state management for visual feedback
 * - time_sync.h/cpp: NTP time synchronization
 * 
 * Hardware: Seeed Studio XIAO ESP32S3 Plus
 */

#include <Arduino.h>
#include <WiFi.h>

// Include all module headers
#include "core/config.h"
#include "communication/ble_server.h"
#include "communication/ble_client.h"
#include "networking/wifi_manager.h"
#include "networking/supabase_auth.h"
#include "processing/sleep_detector.h"
#include "hardware/led_controller.h"
#include "hardware/button_controller.h"
#include "hardware/audio_controller.h"
#include "hardware/display_controller.h"
#include "networking/time_sync.h"

void setup() {
  // Initialize serial communication
  Serial.begin(115200);
  delay(2000);  // Wait for serial monitor to connect
  
  // Initialize LED
  initLED();
  
  // Initialize Buttons
  initButtons();
  
  // Initialize Display
  initDisplay();
  
  // Initialize Audio
  initAudio();
  
  // Initialize WiFi (before BLE to ensure proper radio initialization)
  initWiFi();
  
  // Print startup banner
  Serial.println("\n\n");
  Serial.println("╔═══════════════════════════════════════════╗");
  Serial.println("║     NEUROWAKE STATION                     ║");
  Serial.println("║     BLE WiFi Provisioning                 ║");
  Serial.println("║                                           ║");
  Serial.println("║     Seeed Studio XIAO ESP32S3 Plus        ║");
  Serial.println("╚═══════════════════════════════════════════╝");
  Serial.println();
  Serial.println("📱 Protocol:");
  Serial.println("   1. Connect via BLE from mobile app");
  Serial.println("   2. Device scans WiFi networks");
  Serial.println("   3. Select network and enter password");
  Serial.println("   4. Send Supabase session for auth");
  Serial.println("   5. Device confirms successful connection");
  Serial.println();
  
  // Initialize BLE server for provisioning
  initBLE();
  
  Serial.println("\n⏳ Waiting for mobile app connection...");
  Serial.println("   BLE Device Name: " BLE_DEVICE_NAME);
  Serial.println("   Service UUID: " SERVICE_UUID);
}

void loop() {
  // Update LED based on current state
  updateLEDState();
  
  // Check for button presses
  checkButtons();
  
  // Update display (non-blocking)
  updateDisplayLoop();
  
  // Update audio (non-blocking)
  updateAudioLoop();
  
  // Yield to allow stack to unwind and prevent overflow
  yield();
  
  // ========================================
  // TEST: BUTTON 1 DISPLAY MESSAGE
  // ========================================
  if (button1Pressed) {
    button1Pressed = false;  // Reset flag
    showButtonMessage(1);
  }
  
  // ========================================
  // TEST: BUTTON 2 ALARM TOGGLE
  // ========================================
  if (button2Pressed) {
    button2Pressed = false;  // Reset flag
    
    // Toggle alarm state
    if (isAlarmPlaying) {
      stopAlarm();
    } else {
      playAlarm();
    }
  }
  
  // ========================================
  // PHASE 1: PROVISIONING (WiFi + Supabase)
  // ========================================
  
  // Handle data processing separately with heap check
  if (shouldProcessData) {
    shouldProcessData = false;
    
    // Check available heap before processing
    uint32_t freeHeap = ESP.getFreeHeap();
    if (freeHeap < 50000) {  // Require at least 50KB free heap
      Serial.printf("[WARN] Low heap (%d bytes), skipping processing\n", freeHeap);
      ecgDataComplete = false;
      ecgBufferIndex = 0;
      currentState = STATE_OPERATIONAL;
    } else {
      Serial.println("[INFO] Processing data with safety delay...");
      delay(500);  // Safety delay before heavy processing
      yield();
      processECGData();
    }
  }
  
  // Handle async provisioning operations (one at a time to avoid stack issues)
  if (shouldScanWiFi) {
    shouldScanWiFi = false;
    scanNetworks();
  }
  else if (shouldConnectWiFi) {
    shouldConnectWiFi = false;
    connectToWiFi();
  }
  else if (shouldAuthenticate) {
    shouldAuthenticate = false;
    authenticateWithSession();
  }
  else if (shouldTestDatabase) {
    shouldTestDatabase = false;
    delay(200);  // Extra delay before database test
    testDatabaseConnection();
    
    // After provisioning complete, transition to beacon communication
    if (currentState == STATE_COMPLETE) {
      Serial.println("\n\n");
      Serial.println("╔════════════════════════════════════════╗");
      Serial.println("║   ✅ PROVISIONING COMPLETE             ║");
      Serial.println("║   🔄 SWITCHING TO BEACON MODE          ║");
      Serial.println("╚════════════════════════════════════════╝");
      Serial.println();
      
      // Stop BLE Server (provisioning) to free resources
      if (pServer != nullptr) {
        Serial.println("[BLE] Stopping BLE server...");
        
        // Properly stop advertising and disconnect clients
        BLEDevice::getAdvertising()->stop();
        delay(200);
        
        // Stop server services
        if (pService != nullptr) {
          pService->stop();
          delay(200);
        }
        
        // Deinit and reinit BLE stack
        Serial.println("[BLE] Reinitializing BLE stack...");
        BLEDevice::deinit(false);  // Deinit but keep BLE stack
        delay(1500);  // Extended delay for complete cleanup
        
        BLEDevice::init(BLE_DEVICE_NAME);  // Reinit for client mode
        BLEDevice::setMTU(517);  // Set MTU for client mode
        delay(1000);  // Extended delay for init to complete
        
        Serial.println("[OK] BLE reinitialized for client mode");
        Serial.printf("[INFO] Free heap: %d bytes\n", ESP.getFreeHeap());
        Serial.printf("[INFO] Min free heap: %d bytes\n", ESP.getMinFreeHeap());
      }
      
      // Set awakening window to active for testing
      awakeningWindow.isActive = true;
      Serial.println("\n[INFO] Awakening Window Configuration:");
      Serial.printf("       Start: %02d:%02d\n", 
                    awakeningWindow.startHour, awakeningWindow.startMinute);
      Serial.printf("       End: %02d:%02d\n", 
                    awakeningWindow.endHour, awakeningWindow.endMinute);
      Serial.printf("       Status: %s\n", 
                    awakeningWindow.isActive ? "ACTIVE" : "INACTIVE");
      
      // Start beacon communication after cleanup
      Serial.println("[INFO] Waiting for BLE stack to stabilize...");
      delay(3000);  // Extended delay for complete BLE stack stabilization
      currentState = STATE_SCANNING_BEACON;
    }
  }
  
  // ========================================
  // PHASE 2: BEACON COMMUNICATION
  // ========================================
  
  if (currentState == STATE_COMPLETE || 
      currentState == STATE_SCANNING_BEACON ||
      currentState == STATE_CONNECTING_BEACON ||
      currentState == STATE_RECEIVING_DATA ||
      currentState == STATE_PROCESSING_DATA ||
      currentState == STATE_OPERATIONAL) {
    
    // Yield before processing beacon states to prevent stack buildup
    yield();
    
    // State machine for beacon communication
    switch (currentState) {
      case STATE_SCANNING_BEACON:
        if (!isBeaconScanning && !isBeaconConnected) {
          startBeaconScan();
        }
        yield();  // Yield after scan
        break;
        
      case STATE_CONNECTING_BEACON:
        // Connection in progress (handled in BLE callbacks)
        yield();  // Yield during connection
        break;
        
      case STATE_RECEIVING_DATA:
        // Data is being received via notifications (callback)
        // Check for timeout
        if (ecgBufferIndex > 0 && (millis() - dataReceptionStart > 60000)) {
          Serial.println("\n[WARN] Data reception timeout!");
          Serial.println("[BLE] Reconnecting to beacon...");
          if (pBeaconClient && pBeaconClient->isConnected()) {
            pBeaconClient->disconnect();
          }
          ecgBufferIndex = 0;
          ecgDataComplete = false;
          delay(1000);  // Delay before retry
          currentState = STATE_SCANNING_BEACON;
        }
        // Yield during data reception to prevent stack buildup
        yield();
        break;
        
      case STATE_PROCESSING_DATA:
        if (ecgDataComplete) {
          processECGData();
        yield();  // Yield after processing
        break;
        
      case STATE_OPERATIONAL:
        // Waiting for next data batch
        // Check if beacon is still connected
        if (!isBeaconConnected) {
          Serial.println("[WARN] Beacon connection lost in operational state");
          currentState = STATE_SCANNING_BEACON;
        }
        yield();  // Yield in operational state currentState = STATE_SCANNING_BEACON;
        }
        break;
        
      default:
        break;
    }
  }
  
  // ========================================
  // MONITORING & ERROR RECOVERY
  // ========================================
  
  // Monitor WiFi connection
  if (isWiFiConnected && WiFi.status() != WL_CONNECTED) {
    Serial.println("[WARN] WiFi connection lost!");
    isWiFiConnected = false;
    isSupabaseAuthenticated = false;
    
    if (isBLEConnected) {
      sendStatusViaBLE(STATUS_ERROR, "WiFi connection lost");
      currentState = STATE_WAITING_CREDENTIALS;
    }
    
    // Disconnect beacon if connected
    if (isBeaconConnected && pBeaconClient) {
      pBeaconClient->disconnect();
    }
  }
  
  // Small delay to prevent tight loop
  delay(10);
}
