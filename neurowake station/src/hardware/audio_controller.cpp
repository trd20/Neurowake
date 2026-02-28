/*
 * Neurowake Station - Audio Controller Implementation
 * I2S audio alarm system using MAX98357A amplifier and ESP8266Audio library
 */

#include "hardware/audio_controller.h"
#include "core/config.h"
#include "AudioOutputI2S.h"
#include "AudioGeneratorRTTTL.h"
#include "AudioFileSourcePROGMEM.h"

// Test alarm tune (constant tone for testing)
const char testTune[] PROGMEM = "ConstantTone:d=1,o=5,b=48:g";

// Audio objects (static to keep them persistent)
static AudioOutputI2S *audioOutput = nullptr;
static AudioGeneratorRTTTL *audioGenerator = nullptr;
static AudioFileSourcePROGMEM *audioSource = nullptr;

void initAudio() {
  Serial.println("🔊 Initializing Audio System...");
  
  // Create audio output with I2S pins
  audioOutput = new AudioOutputI2S();
  
  // Configure I2S pins for MAX98357A
  audioOutput->SetPinout(MAX98357A_BCLK_Pin, MAX98357A_LRC_Pin, MAX98357A_DIN_Pin);
  
  // Set gain (0.0 to 4.0, default is 1.0)
  audioOutput->SetGain(1.0);
  
  Serial.println("✓ Audio system initialized");
  Serial.printf("  BCLK Pin: %d\n", MAX98357A_BCLK_Pin);
  Serial.printf("  LRC Pin:  %d\n", MAX98357A_LRC_Pin);
  Serial.printf("  DIN Pin:  %d\n", MAX98357A_DIN_Pin);
}

void playAlarm() {
  if (isAlarmPlaying) {
    Serial.println("⚠️ Alarm already playing");
    return;
  }
  
  Serial.println("\n╔════════════════════════════════════════╗");
  Serial.println("║  🔊 STARTING ALARM                     ║");
  Serial.println("╚════════════════════════════════════════╝\n");
  
  // Create audio source from PROGMEM data
  audioSource = new AudioFileSourcePROGMEM(testTune, strlen_P(testTune));
  
  // Create RTTTL generator
  audioGenerator = new AudioGeneratorRTTTL();
  
  // Start playing
  if (audioGenerator->begin(audioSource, audioOutput)) {
    isAlarmPlaying = true;
    Serial.println("✓ Alarm started successfully");
  } else {
    Serial.println("❌ Failed to start alarm");
    delete audioGenerator;
    delete audioSource;
    audioGenerator = nullptr;
    audioSource = nullptr;
  }
}

void stopAlarm() {
  if (!isAlarmPlaying) {
    Serial.println("⚠️ Alarm not playing");
    return;
  }
  
  Serial.println("\n╔════════════════════════════════════════╗");
  Serial.println("║  🔇 STOPPING ALARM                     ║");
  Serial.println("╚════════════════════════════════════════╝\n");
  
  // Stop generator
  if (audioGenerator != nullptr) {
    audioGenerator->stop();
    delete audioGenerator;
    audioGenerator = nullptr;
  }
  
  // Clean up source
  if (audioSource != nullptr) {
    delete audioSource;
    audioSource = nullptr;
  }
  
  isAlarmPlaying = false;
  Serial.println("✓ Alarm stopped");
}

void updateAudioLoop() {
  // Non-blocking audio update
  if (isAlarmPlaying && audioGenerator != nullptr) {
    // Check if audio is still running
    if (audioGenerator->isRunning()) {
      // Continue playing (non-blocking)
      if (!audioGenerator->loop()) {
        // Playback finished or error
        stopAlarm();
      }
    } else {
      // Audio finished naturally
      stopAlarm();
    }
  }
}
