/*
 * Neurowake Station - LED Controller Implementation
 * Single-color LED with different blink velocities for state indication
 */

#include "hardware/led_controller.h"
#include "core/config.h"

void initLED() {
  pinMode(ledPin, OUTPUT);
  digitalWrite(ledPin, LOW);
}

void updateLEDState() {
  static unsigned long lastBlink = 0;
  static bool ledState = false;
  
  unsigned long now = millis();
  unsigned int blinkInterval = 0;
  
  switch (currentState) {
    case STATE_IDLE:
    case STATE_BLE_ADVERTISING:
      // Slow blink (1 second) while advertising
      blinkInterval = 1000;
      break;
      
    case STATE_BLE_CONNECTED:
    case STATE_WAITING_CREDENTIALS:
    case STATE_WAITING_SESSION:
      // Medium blink (500ms) while waiting
      blinkInterval = 500;
      break;
      
    case STATE_SCANNING_WIFI:
    case STATE_CONNECTING_WIFI:
    case STATE_AUTHENTICATING:
    case STATE_SCANNING_BEACON:
    case STATE_CONNECTING_BEACON:
    case STATE_DISCOVERING_SERVICES:
      // Fast blink (100ms) while busy/processing
      blinkInterval = 100;
      break;
      
    case STATE_RECEIVING_DATA:
    case STATE_PROCESSING_DATA:
      // Very fast blink (50ms) during data operations
      blinkInterval = 50;
      break;
      
    case STATE_COMPLETE:
    case STATE_OPERATIONAL:
      // Solid on when complete/operational
      digitalWrite(ledPin, HIGH);
      return;
      
    case STATE_ERROR:
      // Ultra fast blink (25ms) on error
      blinkInterval = 25;
      break;
      
    case STATE_SENDING_COMMAND:
      // Medium-fast blink (200ms) when sending commands
      blinkInterval = 200;
      break;
      
    default:
      // Default to slow blink
      blinkInterval = 1000;
      break;
  }
  
  // Handle blinking
  if (now - lastBlink > blinkInterval) {
    ledState = !ledState;
    digitalWrite(ledPin, ledState);
    lastBlink = now;
  }
}
