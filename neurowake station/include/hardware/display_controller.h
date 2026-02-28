/*
 * Neurowake Station - Display Controller
 * 
 * OLED display management using Adafruit_SH110X library
 * Hardware: SH1107 128x128 display via I2C
 */

#ifndef DISPLAY_CONTROLLER_H
#define DISPLAY_CONTROLLER_H

#include <Arduino.h>

// Initialize OLED display with I2C scan
void initDisplay();

// Non-blocking display update loop (handles message timeouts)
void updateDisplayLoop();

// Show button press message on display
void showButtonMessage(int buttonNumber);

#endif // DISPLAY_CONTROLLER_H
