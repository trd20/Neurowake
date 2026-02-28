/*
 * Neurowake Station - Awakening Manager
 *
 * Encapsulates the smart alarm decision logic.  The awakening window
 * is populated by sleep_database after fetching the current night
 * record from Supabase.
 */

#include "processing/awakening_manager.h"
#include <ctime>

// --------------------------------------------------------------------------------
// Global State
// --------------------------------------------------------------------------------

AwakeningWindow awakeningWindow = {7, 0, 8, 0, false};

// --------------------------------------------------------------------------------
// Time Window Evaluation
// --------------------------------------------------------------------------------

bool isInAwakeningWindow() {
  if (!awakeningWindow.isActive) return false;

  std::tm timeinfo;
  if (!getLocalTime(&timeinfo)) {
    Serial.println("[WARN] Failed to get local time for awakening window check");
    return false;
  }

  int currentMinutes = timeinfo.tm_hour * 60 + timeinfo.tm_min;
  int startMinutes   = awakeningWindow.startHour * 60 + awakeningWindow.startMinute;
  int endMinutes     = awakeningWindow.endHour   * 60 + awakeningWindow.endMinute;

  return (currentMinutes >= startMinutes && currentMinutes <= endMinutes);
}

// --------------------------------------------------------------------------------
// Alarm Decision
// --------------------------------------------------------------------------------

bool shouldTriggerAlarm(SleepStage stage, uint32_t deepSleepSec) {
  if (!isInAwakeningWindow()) return false;

  // The alarm fires only when the user is in a light, REM, or awake
  // stage AND has accumulated the minimum deep sleep threshold.
  return (stage == STAGE_LIGHT_SLEEP ||
          stage == STAGE_REM         ||
          stage == STAGE_AWAKE)      &&
         (deepSleepSec >= MIN_DEEP_SLEEP_FOR_WAKE_S);
}

uint32_t getBeaconSleepDuration() {
  return isInAwakeningWindow() ? 0 : 300;
}
