/*
 * Neurowake Station - LED Controller
 * 
 * Visual feedback through LED state management
 */

#ifndef LED_CONTROLLER_H
#define LED_CONTROLLER_H

#include <Arduino.h>

// Initialize LED
void initLED();

// Update LED state based on current provisioning state
void updateLEDState();

#endif // LED_CONTROLLER_H
