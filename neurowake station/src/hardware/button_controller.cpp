/*
 * Neurowake Station - Button Controller Implementation
 */

#include "hardware/button_controller.h"
#include "core/config.h"

void initButtons() {
  // Configure button pins as inputs with internal pull-up resistors
  pinMode(Button_1_Pin, INPUT_PULLUP);
  pinMode(Button_2_Pin, INPUT_PULLUP);
  
  Serial.println("✓ Buttons initialized");
  Serial.printf("  Button 1: Pin %d\n", Button_1_Pin);
  Serial.printf("  Button 2: Pin %d\n", Button_2_Pin);
}

void checkButtons() {
  unsigned long now = millis();
  
  // Check Button 1 (active LOW with pull-up)
  if (digitalRead(Button_1_Pin) == LOW) {
    // Debounce check
    if (now - lastButton1Press > BUTTON_DEBOUNCE_DELAY) {
      button1Pressed = true;
      lastButton1Press = now;
      
      Serial.println();
      Serial.println("╔════════════════════════════════════════╗");
      Serial.println("║  🔘 BUTTON 1 PRESSED                   ║");
      Serial.println("╚════════════════════════════════════════╝");
      Serial.println();
    }
  }
  
  // Check Button 2 (active LOW with pull-up)
  if (digitalRead(Button_2_Pin) == LOW) {
    // Debounce check
    if (now - lastButton2Press > BUTTON_DEBOUNCE_DELAY) {
      button2Pressed = true;
      lastButton2Press = now;
      
      Serial.println();
      Serial.println("╔════════════════════════════════════════╗");
      Serial.println("║  🔘 BUTTON 2 PRESSED                   ║");
      Serial.println("╚════════════════════════════════════════╝");
      Serial.println();
    }
  }
}
