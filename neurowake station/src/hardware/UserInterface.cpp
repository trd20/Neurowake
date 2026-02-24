/*
 * Neurowake Station - User Interface
 *
 * Merges the original LED, Button, Display, and Audio controllers.
 *
 * Public functions
 * ─────────────────
 *  UI_Init()   – one-time hardware initialisation
 *  UI_Update() – non-blocking per-loop tick
 */

#include "hardware/UserInterface.h"
#include "core/config.h"

#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SH110X.h>

#include "AudioOutputI2S.h"
#include "AudioGeneratorRTTTL.h"
#include "AudioFileSourcePROGMEM.h"

// ─────────────────────────────────────────────
// DISPLAY
// ─────────────────────────────────────────────

static Adafruit_SH1107 display(128, 128, &Wire);
static constexpr unsigned long MESSAGE_TIMEOUT_MS    = 1000;
static constexpr int           MAX_DISPLAY_INIT_RETRIES = 5;
static bool     displayAvailable = false;
static bool     msgActive        = false;
static unsigned long msgStart    = 0;

static void displayInit() {
  Wire.begin(Oled_SDA_Pin, Oled_SCL_Pin);

  Serial.println("[Display] Scanning I2C bus...");
  for (byte addr = 1; addr < 127; addr++) {
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() == 0) {
      Serial.printf("[Display] Found device at 0x%02X\n", addr);
    }
  }

  Serial.println("[Display] Initialising SH1107...");
  for (int attempt = 1; attempt <= MAX_DISPLAY_INIT_RETRIES; attempt++) {
    if (display.begin(Oled_I2C_Address, true)) {
      displayAvailable = true;
      break;
    }
    Serial.printf("[Display] Init failed (attempt %d/%d), retrying in 500 ms...\n",
                  attempt, MAX_DISPLAY_INIT_RETRIES);
    delay(500);
  }

  if (!displayAvailable) {
    Serial.printf("[Display] ERROR: OLED at 0x%02X did not respond after %d attempts. "
                  "Continuing in displayless mode.\n",
                  Oled_I2C_Address, MAX_DISPLAY_INIT_RETRIES);
    return;
  }

  display.clearDisplay();
  display.setRotation(0);
  display.setTextColor(SH110X_WHITE);
  display.setTextSize(2);
  display.setCursor(20, 55);
  display.println("OLED OK");
  display.display();
  Serial.println("[Display] Ready.");
}

static void displayShowButtonMsg(int btn) {
  if (!displayAvailable) return;
  msgActive = true;
  msgStart  = millis();

  display.clearDisplay();
  display.setTextSize(2);
  display.setCursor(10, 40);
  display.print("Button ");
  display.println(btn);
  display.setCursor(15, 65);
  display.println("Pressed!");
  display.display();
}

static void displayUpdate() {
  if (!displayAvailable) return;
  if (msgActive && (millis() - msgStart >= MESSAGE_TIMEOUT_MS)) {
    msgActive = false;
    display.clearDisplay();
    display.setTextSize(2);
    display.setCursor(20, 55);
    display.println("OLED OK");
    display.display();
  }
}

// ─────────────────────────────────────────────
// AUDIO
// ─────────────────────────────────────────────

const char alarmTune[] PROGMEM = "ConstantTone:d=1,o=5,b=48:g";

static AudioOutputI2S*         audioOut  = nullptr;
static AudioGeneratorRTTTL*    audioGen  = nullptr;
static AudioFileSourcePROGMEM* audioSrc  = nullptr;
static bool alarmActive = false;

static void audioInit() {
  audioOut = new (std::nothrow) AudioOutputI2S();
  if (!audioOut) {
    Serial.println("[Audio] ERROR: failed to allocate AudioOutputI2S");
    return;
  }
  audioOut->SetPinout(MAX98357A_BCLK_Pin, MAX98357A_LRC_Pin, MAX98357A_DIN_Pin);
  audioOut->SetGain(1.0f);
  Serial.printf("[Audio] Initialised  BCLK=%d  LRC=%d  DIN=%d\n",
                MAX98357A_BCLK_Pin, MAX98357A_LRC_Pin, MAX98357A_DIN_Pin);
}

static void alarmPlay() {
  if (alarmActive) return;
  audioSrc = new (std::nothrow) AudioFileSourcePROGMEM(alarmTune, strlen_P(alarmTune));
  if (!audioSrc) {
    Serial.println("[Audio] ERROR: failed to allocate AudioFileSourcePROGMEM");
    return;
  }
  audioGen = new (std::nothrow) AudioGeneratorRTTTL();
  if (!audioGen) {
    Serial.println("[Audio] ERROR: failed to allocate AudioGeneratorRTTTL");
    delete audioSrc; audioSrc = nullptr;
    return;
  }
  if (audioGen->begin(audioSrc, audioOut)) {
    alarmActive = true;
    Serial.println("[Audio] Alarm started.");
  } else {
    Serial.println("[Audio] Alarm start failed.");
    delete audioGen; audioGen = nullptr;
    delete audioSrc; audioSrc = nullptr;
  }
}

static void alarmStop() {
  if (!alarmActive) return;
  if (audioGen) { audioGen->stop(); delete audioGen; audioGen = nullptr; }
  if (audioSrc) { delete audioSrc; audioSrc = nullptr; }
  alarmActive = false;
  Serial.println("[Audio] Alarm stopped.");
}

static void audioUpdate() {
  if (!alarmActive || !audioGen) return;
  if (audioGen->isRunning()) {
    if (!audioGen->loop()) alarmStop();
  } else {
    alarmStop();
  }
}

// ─────────────────────────────────────────────
// LED
// ─────────────────────────────────────────────

static void ledInit() {
  pinMode(ledPin, OUTPUT);
  digitalWrite(ledPin, LOW);
}

static void ledUpdate() {
  static unsigned long lastBlink = 0;
  static bool ledState = false;
  unsigned long now = millis();
  unsigned int interval = 0;

  switch (currentMode) {
    case MODE_BOOTING:
      interval = 500;   // medium blink while booting
      break;
    case MODE_PROVISIONING:
      interval = 1000;  // slow blink – portal is blocking anyway
      break;
    case MODE_SEARCHING_BEACON:
      interval = 100;   // fast blink while scanning
      break;
    case MODE_TRACKING_SLEEP:
      digitalWrite(ledPin, HIGH);  // solid on while tracking
      return;
    default:
      interval = 1000;
      break;
  }

  if (now - lastBlink > interval) {
    ledState = !ledState;
    digitalWrite(ledPin, ledState ? HIGH : LOW);
    lastBlink = now;
  }
}

// ─────────────────────────────────────────────
// BUTTONS
// ─────────────────────────────────────────────

static constexpr unsigned long DEBOUNCE_MS = 200;
static unsigned long lastBtn1 = 0;
static unsigned long lastBtn2 = 0;

static void buttonsInit() {
  pinMode(Button_1_Pin, INPUT_PULLUP);
  pinMode(Button_2_Pin, INPUT_PULLUP);
  Serial.printf("[Buttons] Button1=Pin%d  Button2=Pin%d\n",
                Button_1_Pin, Button_2_Pin);
}

static void buttonsUpdate() {
  unsigned long now = millis();

  if (digitalRead(Button_1_Pin) == LOW && (now - lastBtn1 > DEBOUNCE_MS)) {
    lastBtn1 = now;
    Serial.println("[Button1] Pressed.");
    displayShowButtonMsg(1);
  }

  if (digitalRead(Button_2_Pin) == LOW && (now - lastBtn2 > DEBOUNCE_MS)) {
    lastBtn2 = now;
    Serial.println("[Button2] Pressed.");
    alarmActive ? alarmStop() : alarmPlay();
  }
}

// ─────────────────────────────────────────────
// API
// ─────────────────────────────────────────────

void UI_Init() {
  ledInit();
  buttonsInit();
  displayInit();
  audioInit();
}

void UI_Update() {
  ledUpdate();
  buttonsUpdate();
  displayUpdate();
  audioUpdate();
}
