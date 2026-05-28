/*
 * Neurowake Station - BLE Server
 *
 * BLE GATT peripheral for provisioning — receives WiFi credentials and
 * Supabase session JWT from the mobile app, and reports status back.
 */

#ifndef BLE_SERVER_H
#define BLE_SERVER_H

#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

// BLE Objects (provisioning server)
extern BLEServer*          pServer;
extern BLEService*         pService;
extern BLECharacteristic*  pCommandChar;
extern BLECharacteristic*  pWiFiListChar;
extern BLECharacteristic*  pCredentialsChar;
extern BLECharacteristic*  pSessionChar;
extern BLECharacteristic*  pStatusChar;

// Initialise BLE server with provisioning service and characteristics
void initBLE();

// Start BLE advertising to make device discoverable
void startBLEAdvertising();

// Deinitialise the BLE stack to release the shared 2.4 GHz radio so that
// WiFi.begin() can complete the WPA2 handshake without radio starvation.
// Call initBLE() again once WiFi is connected to resume provisioning.
void stopBLEForWiFiConnect();

// Set the WiFi list characteristic value and send a BLE notification.
// The caller (wifi_manager) supplies the pre-built JSON string.
void sendWiFiListViaBLE(const String& json);

// Send a status JSON notification to the app (call from main loop only)
void sendStatusViaBLE(const char* status, const char* message = "");

// Queue a status notification for deferred dispatch from the main loop.
// Safe to call from BLE callbacks (BTC_TASK stack).
void queueStatusNotification(const char* status, const char* message = "");

// Dispatch any queued notification — call once per loop() iteration.
void processPendingNotifications();

#endif // BLE_SERVER_H
