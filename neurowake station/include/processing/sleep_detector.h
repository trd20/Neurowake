/*
 * Neurowake Station - Sleep Detector
 * 
 * ECG data processing and sleep stage detection
 */

#ifndef SLEEP_DETECTOR_H
#define SLEEP_DETECTOR_H

#include <Arduino.h>

// Sleep stages
enum SleepStage {
  STAGE_AWAKE,
  STAGE_LIGHT_SLEEP,
  STAGE_DEEP_SLEEP,
  STAGE_REM,
  STAGE_UNKNOWN
};

// Awakening window configuration
struct AwakeningWindow {
  uint8_t startHour;
  uint8_t startMinute;
  uint8_t endHour;
  uint8_t endMinute;
  bool isActive;
};

extern SleepStage currentSleepStage;
extern SleepStage lastSleepStage;
extern AwakeningWindow awakeningWindow;
extern uint32_t totalCyclesProcessed;
extern uint64_t currentNightId;

// Sleep metrics (in seconds)
extern uint32_t totalDuration;
extern uint32_t deepSleepSeconds;
extern uint32_t remSleepSeconds;
extern uint32_t lightSleepSeconds;
extern uint32_t awakenings;
extern uint32_t remLatency;
extern uint32_t sleepOnset;
extern float sleepEfficiency;

// Fetch latest night data from database
bool fetchCurrentNightData();

// Process ECG data and detect sleep stage
void processECGData();

// Format seconds to HH:mm string
String formatDuration(uint32_t seconds);

// Send sleep stage change to Supabase
void sendSleepStageToSupabase(SleepStage stage);

// Update night metrics in database
void updateNightMetrics();

// Check if current time is in awakening window
bool isInAwakeningWindow();

// Get sleep stage name as string
String getSleepStageName(SleepStage stage);

#endif // SLEEP_DETECTOR_H
