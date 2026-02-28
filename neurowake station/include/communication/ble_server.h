/*
 * Neurowake Station - BLE Server
 * 
 * BLE server for provisioning - receives WiFi credentials and session from mobile app
 */

#ifndef BLE_SERVER_H
#define BLE_SERVER_H

#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

// BLE Objects (provisioning server)
extern BLEServer* pServer;
extern BLEService* pService;
extern BLECharacteristic* pCommandChar;
extern BLECharacteristic* pWiFiListChar;
extern BLECharacteristic* pCredentialsChar;
extern BLECharacteristic* pSessionChar;
extern BLECharacteristic* pStatusChar;

// Initialize BLE server for provisioning
void initBLE();

// Start BLE advertising
void startBLEAdvertising();

// Send WiFi list to mobile app
void sendWiFiListViaBLE();

// Send status update to mobile app
void sendStatusViaBLE(const char* status, const char* message = "");

#endif // BLE_SERVER_H
