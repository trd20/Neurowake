/*
 * Neurowake Station - Button Controller
 * 
 * Handle button press detection and debouncing
 */

#ifndef BUTTON_CONTROLLER_H
#define BUTTON_CONTROLLER_H

#include <Arduino.h>

// Debounce delay in milliseconds
#define BUTTON_DEBOUNCE_DELAY 200

// Initialize buttons
void initButtons();

// Check and handle button presses
void checkButtons();

#endif // BUTTON_CONTROLLER_H
