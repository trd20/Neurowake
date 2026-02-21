/*
 * Neurowake Station - Display Controller Implementation
 */

#include "hardware/display_controller.h"
#include "core/config.h"
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SH110X.h>

// Display object
Adafruit_SH1107 display(128, 128, &Wire);

// Message timeout duration (milliseconds)
constexpr unsigned long MESSAGE_TIMEOUT = 1000;

void initDisplay() {
  // Initialize I2C with custom pins
  Wire.begin(Oled_SDA_Pin, Oled_SCL_Pin);
  
  Serial.println("\n═══════════════════════════════════════");
  Serial.println("   🖥️  OLED DISPLAY INITIALIZATION");
  Serial.println("═══════════════════════════════════════");
  
  // I2C Scanner for debugging
  Serial.println("\n🔍 Scanning I2C Bus...");
  byte deviceCount = 0;
  for (byte address = 1; address < 127; address++) {
    Wire.beginTransmission(address);
    byte error = Wire.endTransmission();
    
    if (error == 0) {
      Serial.printf("   ✓ I2C device found at 0x%02X\n", address);
      deviceCount++;
    }
  }
  
  if (deviceCount == 0) {
    Serial.println("   ⚠️  No I2C devices found!");
  } else {  
    Serial.printf("   ✓ Found %d I2C device(s)\n", deviceCount);
  }
  
  // Initialize display with retry loop
  Serial.println("\n📺 Initializing SH1107 Display...");
  bool oledOk = false;
  int attemptCount = 0;
  
  while (!oledOk) {
    attemptCount++;
    Serial.printf("   OLED init attempt %d\n", attemptCount);
    oledOk = display.begin(Oled_I2C_Address, true);
    
    if (!oledOk) {
      Serial.println("   ⚠️  OLED init failed! Retrying in 500ms...");
      delay(500);
    }
  }
  
  Serial.println("   ✓ Display initialized successfully");
  Serial.printf("   • Resolution: 128x128\n");
  Serial.printf("   • I2C Address: 0x%02X\n", Oled_I2C_Address);
  Serial.printf("   • SDA Pin: %d\n", Oled_SDA_Pin);
  Serial.printf("   • SCL Pin: %d\n", Oled_SCL_Pin);
  Serial.printf("   • Total attempts: %d\n", attemptCount);
  
  // Clear display and show startup message
  display.clearDisplay();
  display.setRotation(0);
  display.setTextColor(SH110X_WHITE);
  
  // Show "OLED OK" header
  display.setTextSize(2);
  display.setCursor(20, 55);
  display.println("OLED OK");
  display.display();
  
  Serial.println("\n   ✅ Display system ready\n");
  Serial.println("═══════════════════════════════════════\n");
}

void updateDisplayLoop() {
  // Non-blocking message timeout handling
  if (messageActive) {
    unsigned long now = millis();
    
    // Check if message timeout has elapsed
    if (now - messageStartMillis >= MESSAGE_TIMEOUT) {
      messageActive = false;
      
      // Revert to default header
      display.clearDisplay();
      display.setTextSize(2);
      display.setCursor(20, 55);
      display.println("OLED OK");
      display.display();
      
      Serial.println("   🖥️  Display: Reverted to default");
    }
  }
}

void showButtonMessage(int buttonNumber) {
  // Activate message mode
  messageActive = true;
  messageStartMillis = millis();
  
  // Clear display and show button message
  display.clearDisplay();
  display.setTextSize(2);
  display.setCursor(10, 40);
  display.print("Button ");
  display.println(buttonNumber);
  display.setCursor(15, 65);
  display.println("Pressed!");
  display.display();
  
  Serial.printf("   🖥️  Display: Showing Button %d message\n", buttonNumber);
}
