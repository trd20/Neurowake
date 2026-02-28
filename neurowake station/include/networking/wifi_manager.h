/*
 * Neurowake Station - WiFi Manager
 * 
 * Handles WiFi scanning, connection, and network management
 */

#ifndef WIFI_MANAGER_H
#define WIFI_MANAGER_H

#include <Arduino.h>
#include <WiFi.h>

// Maximum number of networks to store
#define MAX_NETWORKS 20

// Store scanned networks
extern String scannedSSIDs[MAX_NETWORKS];
extern int scannedRSSI[MAX_NETWORKS];
extern int scannedEncryption[MAX_NETWORKS];
extern int networkCount;

// Selected network credentials
extern String selectedSSID;
extern String selectedPassword;

// Initialize WiFi module
void initWiFi();

// Scan for available WiFi networks
void scanNetworks();

// Connect to selected WiFi network
void connectToWiFi();

// Helper functions
String getEncryptionType(int encType);
String getSignalQuality(int rssi);

#endif // WIFI_MANAGER_H
