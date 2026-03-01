/*
 * Neurowake Station - Interface Controller
 *
 * Unified implementation of the hardware interface subsystem:
 *   - LED state indicator
 *   - Debounced button polling
 *   - SH1107 128×128 OLED display (I2C)
 *   - I2S audio alarm (MAX98357A + ESP8266Audio RTTTL)
 */

#include "hardware/interface_controller.h"
#include "core/config.h"
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SH110X.h>
#include "AudioOutputI2S.h"
#include "AudioGeneratorRTTTL.h"
#include "AudioFileSourcePROGMEM.h"

// --------------------------------------------------------------------------------
// LED subsystem
// --------------------------------------------------------------------------------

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
    case STATE_COMPLETE:
    case STATE_OPERATIONAL:
      // Solid on when operational
      digitalWrite(ledPin, HIGH);
      return;

    case STATE_ERROR:
      // Rapid blink on error
      blinkInterval = 25;
      break;

    case STATE_SCANNING_WIFI:
    case STATE_CONNECTING_WIFI:
    case STATE_AUTHENTICATING:
    case STATE_SCANNING_BEACON:
    case STATE_CONNECTING_BEACON:
    case STATE_DISCOVERING_SERVICES:
    case STATE_RECEIVING_DATA:
    case STATE_PROCESSING_DATA:
    case STATE_SENDING_COMMAND:
      // Fast blink while actively working
      blinkInterval = 100;
      break;

    default:
      // Slow blink while idle or waiting (advertising, connected, waiting credentials)
      blinkInterval = 500;
      break;
  }

  if (now - lastBlink > blinkInterval) {
    ledState = !ledState;
    digitalWrite(ledPin, ledState);
    lastBlink = now;
  }
}

// --------------------------------------------------------------------------------
// Button subsystem
// --------------------------------------------------------------------------------

void initButtons() {
  pinMode(Button_1_Pin, INPUT_PULLUP);
  pinMode(Button_2_Pin, INPUT_PULLUP);

  Serial.println("[OK] Buttons initialized");
  Serial.printf("  Button 1: Pin %d\n", Button_1_Pin);
  Serial.printf("  Button 2: Pin %d\n", Button_2_Pin);
}

void checkButtons() {
  unsigned long now = millis();

  // Button 1 — active LOW with pull-up
  if (digitalRead(Button_1_Pin) == LOW) {
    if (now - lastButton1Press > BUTTON_DEBOUNCE_DELAY) {
      button1Pressed = true;
      lastButton1Press = now;
      Serial.println("[BTN] Button 1 pressed");
    }
  }

  // Button 2 — active LOW with pull-up
  if (digitalRead(Button_2_Pin) == LOW) {
    if (now - lastButton2Press > BUTTON_DEBOUNCE_DELAY) {
      button2Pressed = true;
      lastButton2Press = now;
      Serial.println("[BTN] Button 2 pressed");
    }
  }
}

// --------------------------------------------------------------------------------
// Display subsystem
// --------------------------------------------------------------------------------

// Display object (SH1107 128×128 over I2C)
Adafruit_SH1107 display(128, 128, &Wire);

// Set to true only when display.begin() succeeds; guards all subsequent
// display calls so the device operates in degraded mode without hanging.
static bool displayReady = false;

// Duration for which a temporary message is shown before reverting (ms)
constexpr unsigned long MESSAGE_TIMEOUT = 1000;

void initDisplay() {
  Wire.begin(Oled_SDA_Pin, Oled_SCL_Pin);

  Serial.println("\n--- OLED Display Initialization ---");

  // Scan I2C bus for diagnostics
  Serial.println("[INFO] Scanning I2C bus...");
  byte deviceCount = 0;
  for (byte address = 1; address < 127; address++) {
    Wire.beginTransmission(address);
    byte error = Wire.endTransmission();

    if (error == 0) {
      Serial.printf("   [OK] I2C device found at 0x%02X\n", address);
      deviceCount++;
    }
  }

  if (deviceCount == 0) {
    Serial.println("   [WARN] No I2C devices found");
  } else {
    Serial.printf("   [OK] Found %d I2C device(s)\n", deviceCount);
  }

  // Initialise display with bounded retry loop to avoid blocking
  // indefinitely when the OLED is absent or faulty.
  constexpr int MAX_OLED_INIT_ATTEMPTS = 10;

  Serial.println("[INFO] Initializing SH1107 display...");
  bool oledOk = false;
  int attemptCount = 0;

  while (!oledOk && attemptCount < MAX_OLED_INIT_ATTEMPTS) {
    attemptCount++;
    Serial.printf("   OLED init attempt %d/%d\n", attemptCount, MAX_OLED_INIT_ATTEMPTS);
    oledOk = display.begin(Oled_I2C_Address, true);

    if (!oledOk) {
      Serial.println("   [WARN] OLED init failed, retrying in 500 ms...");
      delay(500);
    }
  }

  if (!oledOk) {
    Serial.printf("[ERROR] OLED init failed after %d attempts (I2C addr 0x%02X). "
                  "Proceeding in degraded mode — display disabled.\n",
                  attemptCount, Oled_I2C_Address);
  } else {
    Serial.println("   [OK] Display initialized");
    Serial.printf("   • Resolution: 128x128\n");
    Serial.printf("   • I2C Address: 0x%02X\n", Oled_I2C_Address);
    Serial.printf("   • SDA Pin: %d\n", Oled_SDA_Pin);
    Serial.printf("   • SCL Pin: %d\n", Oled_SCL_Pin);
    Serial.printf("   • Total attempts: %d\n", attemptCount);

    displayReady = true;

    display.clearDisplay();
    display.setRotation(0);
    display.setTextColor(SH110X_WHITE);

    display.setTextSize(2);
    display.setCursor(20, 55);
    display.println("OLED OK");
    display.display();
  }

  Serial.println("[OK] Display system ready\n");
  Serial.println("---\n");
}

void updateDisplayLoop() {
  if (!displayReady) return;

  if (messageActive) {
    unsigned long now = millis();

    if (now - messageStartMillis >= MESSAGE_TIMEOUT) {
      messageActive = false;

      // During beacon/operational states, showSleepStatus() drives the
      // display from processECGData() — do not overwrite it with the
      // provisioning splash.  Only revert to the idle screen while still
      // in the provisioning phase.
      if (currentState < STATE_SCANNING_BEACON) {
        display.clearDisplay();
        display.setTextColor(SH110X_WHITE);
        display.setTextSize(1);
        display.setCursor(25, 2);
        display.println("NEUROWAKE");
        display.drawLine(0, 12, 127, 12, SH110X_WHITE);
        display.setCursor(10, 50);
        display.println("Waiting...");
        display.display();
      }
    }
  }
}

void showSleepStatus(const char* stageName, float efficiency,
                     uint32_t durationSec, uint32_t epochCount) {
  if (!displayReady) return;

  uint32_t hours = durationSec / 3600;
  uint32_t mins  = (durationSec % 3600) / 60;

  display.clearDisplay();
  display.setTextColor(SH110X_WHITE);

  // Title bar
  display.setTextSize(1);
  display.setCursor(25, 2);
  display.println("NEUROWAKE");
  display.drawLine(0, 12, 127, 12, SH110X_WHITE);

  // Stage name — centred, prominent
  display.setTextSize(2);
  size_t nameLen = strlen(stageName);
  int16_t stageX = (nameLen <= 10)
                   ? (int16_t)((128 - (int16_t)nameLen * 12) / 2)
                   : 0;
  display.setCursor(stageX, 16);
  display.println(stageName);

  display.drawLine(0, 50, 127, 50, SH110X_WHITE);

  // Metrics at textSize(1)
  char effLine[22];
  char durLine[22];
  char epLine[22];
  snprintf(effLine, sizeof(effLine), "Efficiency: %.0f%%", efficiency);
  snprintf(durLine, sizeof(durLine), "Duration: %02lu:%02lu", hours, mins);
  snprintf(epLine,  sizeof(epLine),  "Epochs:   %lu",
           (unsigned long)epochCount);

  display.setTextSize(1);
  display.setCursor(4, 56);
  display.println(effLine);
  display.setCursor(4, 70);
  display.println(durLine);
  display.setCursor(4, 84);
  display.println(epLine);

  display.display();
}

void showProvisioningStatus(const char* statusLine, const char* detailLine) {
  if (!displayReady) return;

  display.clearDisplay();
  display.setTextColor(SH110X_WHITE);

  // Title bar
  display.setTextSize(1);
  display.setCursor(25, 2);
  display.println("NEUROWAKE");
  display.drawLine(0, 12, 127, 12, SH110X_WHITE);

  // Primary status at textSize(2)
  display.setTextSize(2);
  display.setCursor(4, 22);
  display.println(statusLine);

  // Optional detail line at textSize(1)
  if (detailLine && *detailLine) {
    display.setTextSize(1);
    display.setCursor(4, 58);
    display.println(detailLine);
  }

  display.display();
}

void showButtonMessage(int buttonNumber) {
  if (!displayReady) return;

  messageActive = true;
  messageStartMillis = millis();

  display.clearDisplay();
  display.setTextSize(2);
  display.setCursor(10, 40);
  display.print("Button ");
  display.println(buttonNumber);
  display.setCursor(15, 65);
  display.println("Pressed!");
  display.display();

  Serial.printf("[DISPLAY] Showing Button %d message\n", buttonNumber);
}

// --------------------------------------------------------------------------------
// Audio subsystem
// --------------------------------------------------------------------------------

// Simple constant-tone alarm tune in RTTTL format
const char testTune[] PROGMEM = "ConstantTone:d=1,o=5,b=48:g";

static AudioOutputI2S          *audioOutput    = nullptr;
static AudioGeneratorRTTTL     *audioGenerator = nullptr;
static AudioFileSourcePROGMEM  *audioSource    = nullptr;

void initAudio() {
  Serial.println("[INFO] Initializing audio system...");

  if (audioOutput != nullptr) {
    delete audioOutput;
    audioOutput = nullptr;
  }

  audioOutput = new AudioOutputI2S();
  audioOutput->SetPinout(MAX98357A_BCLK_Pin, MAX98357A_LRC_Pin, MAX98357A_DIN_Pin);
  audioOutput->SetGain(1.0);

  Serial.println("[OK] Audio system initialized");
  Serial.printf("  BCLK Pin: %d\n", MAX98357A_BCLK_Pin);
  Serial.printf("  LRC Pin:  %d\n", MAX98357A_LRC_Pin);
  Serial.printf("  DIN Pin:  %d\n", MAX98357A_DIN_Pin);
}

void playAlarm() {
  if (isAlarmPlaying) {
    Serial.println("[WARN] Alarm already playing");
    return;
  }

  // Ensure the I2S output is available; it is released by stopAlarm() and
  // may not have been initialised yet on the very first call.
  if (audioOutput == nullptr) {
    initAudio();
    if (audioOutput == nullptr) {
      Serial.println("[ERROR] Audio output unavailable — cannot start alarm");
      return;
    }
  }

  Serial.println("\n[ALARM] STARTING ALARM\n");

  audioSource    = new AudioFileSourcePROGMEM(testTune, strlen_P(testTune));
  audioGenerator = new AudioGeneratorRTTTL();

  if (audioGenerator->begin(audioSource, audioOutput)) {
    isAlarmPlaying = true;
    Serial.println("[OK] Alarm started");
  } else {
    Serial.println("[ERROR] Failed to start alarm");
    delete audioGenerator;
    delete audioSource;
    audioGenerator = nullptr;
    audioSource    = nullptr;
  }
}

void stopAlarm() {
  if (!isAlarmPlaying) {
    Serial.println("[WARN] Alarm not playing");
    return;
  }

  Serial.println("\n[ALARM] STOPPING ALARM\n");

  if (audioGenerator != nullptr) {
    audioGenerator->stop();
    delete audioGenerator;
    audioGenerator = nullptr;
  }

  if (audioSource != nullptr) {
    delete audioSource;
    audioSource = nullptr;
  }

  // Release the I2S output so it is fully cleaned up between alarm cycles.
  if (audioOutput != nullptr) {
    delete audioOutput;
    audioOutput = nullptr;
  }

  isAlarmPlaying = false;
  Serial.println("[OK] Alarm stopped");
}

void updateAudioLoop() {
  if (isAlarmPlaying && audioGenerator != nullptr) {
    if (audioGenerator->isRunning()) {
      if (!audioGenerator->loop()) {
        stopAlarm();
      }
    } else {
      stopAlarm();
    }
  }
}
