/*
 * Neurowake Station - BLE Client
 * 
 * BLE client for connecting to Neurowake Beacon and receiving ECG data
 */

#ifndef BLE_CLIENT_H
#define BLE_CLIENT_H

#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEClient.h>

// ECG Data Buffer Configuration - OPTIMIZED FOR HIGH THROUGHPUT
#define ECG_BUFFER_SIZE 1500
#define SAMPLES_PER_PACKET 240  // OPTIMIZED: Matches Beacon's packet size for efficiency

// BLE Client objects for Beacon connection
extern BLEClient* pBeaconClient;
extern BLERemoteService* pBeaconService;
extern BLERemoteCharacteristic* pBeaconDataChar;
extern BLERemoteCharacteristic* pBeaconCommandChar;
extern BLEAddress* pBeaconAddress;
extern esp_ble_addr_type_t beaconAddrType;
extern bool hasBeaconAddress;

// ECG Data Buffer
extern uint16_t ecgDataBuffer[ECG_BUFFER_SIZE];
extern volatile uint16_t ecgBufferIndex;
extern volatile bool ecgDataComplete;
extern uint32_t dataReceptionStart;
extern uint16_t packetsReceived;

// Scan for Neurowake Beacon
void startBeaconScan();

// Connect to Neurowake Beacon
void connectToBeacon();

// Send sleep command to Beacon
void sendSleepCommand(uint32_t sleepSeconds);

// Notification callback for ECG data (needs to be accessible)
void beaconDataNotifyCallback(BLERemoteCharacteristic* pBLERemoteCharacteristic,
                              uint8_t* pData, 
                              size_t length, 
                              bool isNotify);

#endif // BLE_CLIENT_H
