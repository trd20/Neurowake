/*
 * Neurowake Station - WiFi Manager
 *
 * Async WiFi scanning and non-blocking connection management.
 */

#ifndef WIFI_MANAGER_H
#define WIFI_MANAGER_H

#include <Arduino.h>
#include <WiFi.h>

// Maximum number of unique networks stored from a single scan
#define MAX_NETWORKS 20

// WiFi connection timeout (milliseconds).
// Modem sleep must remain active while BLE is running (ESP-IDF coexistence
// requirement), which slows the WPA2 handshake — 60 s gives ample margin.
#define WIFI_CONNECT_TIMEOUT_MS 60000

// Scanned network storage (populated by async scan)
extern String scannedSSIDs[MAX_NETWORKS];
extern int    scannedRSSI[MAX_NETWORKS];
extern int    scannedEncryption[MAX_NETWORKS];
extern int    networkCount;

// Selected network credentials (set by BLE provisioning callback)
extern String selectedSSID;
extern String selectedPassword;

// Async operation state (read-only outside this module)
extern bool wifiScanPending;
extern bool wifiConnectPending;

// --------------------------------------------------------------------------------
// Lifecycle
// --------------------------------------------------------------------------------

// Initialise WiFi in STA mode. Safe to call before BLE init.
void initWiFi();

// Call once per loop() iteration. Handles async scan completion,
// non-blocking connection polling, and disconnection recovery.
void wifiLoop();

// --------------------------------------------------------------------------------
// Async Operations
// --------------------------------------------------------------------------------

// Start a non-blocking WiFi scan.  Results are delivered via wifiLoop()
// which calls sendWiFiListViaBLE() and sets state to WAITING_CREDENTIALS.
void requestWiFiScan();

// Start a non-blocking WiFi connection using selectedSSID/selectedPassword.
// Connection result is handled by wifiLoop() which sends BLE status.
void requestWiFiConnect();

// --------------------------------------------------------------------------------
// Utilities
// --------------------------------------------------------------------------------

String getEncryptionType(int encType);
String getSignalQuality(int rssi);

#endif // WIFI_MANAGER_H
