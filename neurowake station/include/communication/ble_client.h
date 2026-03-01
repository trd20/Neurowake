/*
 * Neurowake Station - BLE Client
 *
 * Handles scanning, connecting to, and receiving EOG epoch data from the
 * Neurowake Beacon.
 *
 * Public API:
 *   connectToBeacon()       — blocking call; scans, connects, subscribes.
 *                             Returns true when the beacon is ready to stream.
 *   sendBeaconSleepCommand()— sends a power-management duration to the beacon.
 *   epochReady              — set true by the notification callback when a full
 *                             1500-sample epoch has been received; cleared by main.
 */

#ifndef BLE_CLIENT_H
#define BLE_CLIENT_H

#include <Arduino.h>

// Samples per 30-second epoch (50 Hz × 30 s).  Must match SAMPLE_COUNT in
// the Beacon firmware — changing either value breaks inference.
#define ECG_BUFFER_SIZE 1500

// Epoch receive buffer.  Written exclusively by the BLE notification callback;
// read by the sleep-stage classifier after epochReady becomes true.
extern uint16_t          ecgDataBuffer[ECG_BUFFER_SIZE];
extern volatile uint16_t ecgBufferIndex;  // samples accumulated so far
extern volatile bool     epochReady;      // true once a full epoch has arrived

// Attempt a full connection cycle: BLE scan → connect → GATT setup → subscribe.
// Blocks for approximately 8–12 s on success, ~15 s on scan failure.
// Sets isBeaconConnected (declared in config.h) on success.
// Returns true if the beacon is connected and notifications are active.
bool connectToBeacon();

// Write a power-management sleep duration to the beacon (0 = stream continuously).
void sendBeaconSleepCommand(uint32_t sleepSeconds);

#endif // BLE_CLIENT_H
