/*
 * Neurowake Station - Awakening Manager
 *
 * Five-step smart alarm decision engine.  The awakening window is
 * populated by sleep_database after fetching the current night record
 * from Supabase.  Stage-entry timestamp is maintained by
 * sleep_detector on every stage change.
 */

#include "processing/awakening_manager.h"
#include "processing/sleep_metrics.h"
#include <ctime>

// --------------------------------------------------------------------------------
// Global State
// --------------------------------------------------------------------------------

AwakeningWindow awakeningWindow = {7, 0, 8, 0, false};

uint32_t stageEntryTime = 0;
uint8_t  userAge        = 35;

// --------------------------------------------------------------------------------
// Age-Adjusted Helpers
// --------------------------------------------------------------------------------

uint8_t getMinLightDuration(uint8_t age) {
  if (age < 30) return 3;
  if (age <= 60) return 5;
  return 3;
}

uint16_t getCycleLength(uint8_t age) {
  if (age < 30) return 90;
  if (age <= 60) return 85;
  return 80;
}

// --------------------------------------------------------------------------------
// Time Helpers
// --------------------------------------------------------------------------------

// Normalise a minute-of-day value into the 0–1439 range.
static int normMin(int m) {
  return ((m % 1440) + 1440) % 1440;
}

int getMinsUntilDeadline() {
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo)) {
    Serial.println("[WARN] Failed to get local time for deadline check");
    return 9999;
  }

  int nowMin = timeinfo.tm_hour * 60 + timeinfo.tm_min;
  int endMin = awakeningWindow.endHour * 60 + awakeningWindow.endMinute;

  // Handle midnight wraparound: if the deadline appears to be in the
  // past (by a large margin), it is actually tomorrow.
  int diff = endMin - nowMin;
  if (diff < -720) diff += 1440;

  return diff;
}

// --------------------------------------------------------------------------------
// Time Window Evaluation
// --------------------------------------------------------------------------------

bool isInAwakeningWindow() {
  if (!awakeningWindow.isActive) return false;

  struct tm timeinfo;
  if (!getLocalTime(&timeinfo)) {
    Serial.println("[WARN] Failed to get local time for awakening window check");
    return false;
  }

  int current = timeinfo.tm_hour * 60 + timeinfo.tm_min;
  int start   = awakeningWindow.startHour   * 60 + awakeningWindow.startMinute;
  int end     = awakeningWindow.endHour     * 60 + awakeningWindow.endMinute;

  if (start <= end) {
    // Window does not cross midnight.
    return (current >= start && current <= end);
  }

  // Window crosses midnight (e.g. 23:45–00:30).
  return (current >= start || current <= end);
}

// --------------------------------------------------------------------------------
// Smart Alarm Decision Engine
// --------------------------------------------------------------------------------

bool shouldTriggerAlarm(SleepStage stage, uint32_t deepSleepSeconds) {
  // Time spent in the current stage (millis-based, NTP-independent).
  uint32_t timeInStageMin = (stageEntryTime > 0)
                          ? (millis() - stageEntryTime) / 60000UL
                          : 0;

  // ---- STEP 0 — Hard deadline fallback (unconditional guarantee) ----
  int minsLeft = getMinsUntilDeadline();

  if (minsLeft <= 0) {
    Serial.printf("[ALARM] STEP 0 — Hard deadline reached (%d min remain). "
                  "Triggering unconditionally in stage %d.\n",
                  minsLeft, (int)stage);
    return true;
  }

  // ---- STEP 1 — Awakening window gate ----
  if (!isInAwakeningWindow()) {
    Serial.printf("[ALARM] STEP 1 — Not inside awakening window. No trigger.\n");
    return false;
  }

  // ---- STEP 2 — Minimum total sleep guard ----
  uint32_t totalSleepMin = (deepSleepSeconds + remSleepSeconds + lightSleepSeconds) / 60;

  if (totalSleepMin < MIN_TOTAL_SLEEP_MIN) {
    Serial.printf("[ALARM] STEP 2 — Total sleep %lu min < %lu min minimum. No trigger.\n",
                  (unsigned long)totalSleepMin, (unsigned long)MIN_TOTAL_SLEEP_MIN);
    return false;
  }

  // ---- STEP 3 — Sleep deprivation / SWS rebound modifier ----
  // Avoid waking during an ongoing SWS rebound: if deep sleep dominates
  // (>30 % of TST) but has not yet reached the 60-minute recovery floor,
  // defer the alarm so the brain can finish consolidating slow-wave activity.
  if (totalSleepMin > 0) {
    uint32_t deepPercent = (deepSleepSeconds * 100UL) / (totalSleepMin * 60UL);
    if (deepPercent > DEEP_DOMINANT_THRESHOLD && deepSleepSeconds < MIN_SWS_BEFORE_SMART_WAKE) {
      Serial.printf("[ALARM] STEP 3 — Deep sleep dominant (%lu%% > %u%%) but only "
                    "%lu s of SWS (need %lu s). No trigger.\n",
                    (unsigned long)deepPercent, DEEP_DOMINANT_THRESHOLD,
                    (unsigned long)deepSleepSeconds, (unsigned long)MIN_SWS_BEFORE_SMART_WAKE);
      return false;
    }
  }

  // ---- STEP 4 — Age-adjusted threshold lookup ----
  uint8_t minLightDur = getMinLightDuration(userAge);

  // ---- STEP 5 — Stage preference evaluation ----
  switch (stage) {
    case STAGE_LIGHT_SLEEP:
      if (timeInStageMin >= minLightDur) {
        Serial.printf("[ALARM] Triggering — stage LIGHT after %lu min in stage "
                      "(threshold %u min).\n",
                      (unsigned long)timeInStageMin, minLightDur);
        return true;
      }
      Serial.printf("[ALARM] STEP 5 — LIGHT for %lu min, need %u min. No trigger.\n",
                    (unsigned long)timeInStageMin, minLightDur);
      return false;

    case STAGE_AWAKE:
      if (timeInStageMin >= MIN_WAKE_DURATION_MIN) {
        Serial.printf("[ALARM] Triggering — stage WAKE after %lu min in stage.\n",
                      (unsigned long)timeInStageMin);
        return true;
      }
      Serial.printf("[ALARM] STEP 5 — WAKE for %lu min, need %u min. No trigger.\n",
                    (unsigned long)timeInStageMin, MIN_WAKE_DURATION_MIN);
      return false;

    case STAGE_REM:
      if (minsLeft <= REM_FALLBACK_MARGIN_MIN && timeInStageMin >= MIN_REM_DURATION_MIN) {
        Serial.printf("[ALARM] Triggering — stage REM after %lu min in stage, "
                      "%d min until deadline.\n",
                      (unsigned long)timeInStageMin, minsLeft);
        return true;
      }
      Serial.printf("[ALARM] STEP 5 — REM for %lu min (need %u), deadline in %d min "
                    "(need <= %u). No trigger.\n",
                    (unsigned long)timeInStageMin, MIN_REM_DURATION_MIN,
                    minsLeft, REM_FALLBACK_MARGIN_MIN);
      return false;

    case STAGE_DEEP_SLEEP:
      Serial.printf("[ALARM] STEP 5 — DEEP stage — hard avoid. No trigger.\n");
      return false;

    default:
      Serial.printf("[ALARM] STEP 5 — Unknown stage %d. No trigger.\n", (int)stage);
      return false;
  }
}

// --------------------------------------------------------------------------------
// Beacon Power Management
// --------------------------------------------------------------------------------

uint32_t getBeaconSleepDuration() {
  return isInAwakeningWindow() ? 0 : 300;
}
