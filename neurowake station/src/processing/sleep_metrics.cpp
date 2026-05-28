/*
 * Neurowake Station - Sleep Metrics
 *
 * Runtime metric accumulators and derived calculations for a single
 * sleep session.  All durations are tracked in seconds; conversion to
 * other units happens only at the point of database serialisation
 * (see sleep_database.cpp).
 */

#include "processing/sleep_metrics.h"

// --------------------------------------------------------------------------------
// Global State
// --------------------------------------------------------------------------------

uint64_t currentNightId = 0;

uint32_t totalDuration      = 0;
uint32_t deepSleepSeconds   = 0;
uint32_t remSleepSeconds    = 0;
uint32_t lightSleepSeconds  = 0;
uint32_t awakenings         = 0;
uint32_t remLatency         = 0;
uint32_t sleepOnset         = 0;
float    sleepEfficiency    = 0.0;

// --------------------------------------------------------------------------------
// Reset
// --------------------------------------------------------------------------------

void resetSleepMetrics() {
  totalDuration     = 0;
  deepSleepSeconds  = 0;
  remSleepSeconds   = 0;
  lightSleepSeconds = 0;
  awakenings        = 0;
  remLatency        = 0;
  sleepOnset        = 0;
  sleepEfficiency   = 0.0;
}

// --------------------------------------------------------------------------------
// Helper Functions
// --------------------------------------------------------------------------------

String getSleepStageName(SleepStage stage) {
  switch (stage) {
    case STAGE_AWAKE:      return "Awake";
    case STAGE_LIGHT_SLEEP: return "Light Sleep";
    case STAGE_DEEP_SLEEP:  return "Deep Sleep";
    case STAGE_REM:         return "REM Sleep";
    default:                return "Unknown";
  }
}

String formatDuration(uint32_t seconds) {
  uint32_t hours   = seconds / 3600;
  uint32_t minutes = (seconds % 3600) / 60;
  char buffer[6];
  snprintf(buffer, sizeof(buffer), "%02lu:%02lu", hours, minutes);
  return String(buffer);
}

// --------------------------------------------------------------------------------
// Metric Update Functions
// --------------------------------------------------------------------------------

void updateStageDuration(SleepStage stage) {
  totalDuration += 30;

  if (stage == STAGE_DEEP_SLEEP) {
    deepSleepSeconds += 30;
  } else if (stage == STAGE_REM) {
    remSleepSeconds += 30;
  } else if (stage == STAGE_LIGHT_SLEEP) {
    lightSleepSeconds += 30;
  }
}

void trackAwakening(SleepStage current, SleepStage previous) {
  if (current == STAGE_AWAKE && previous >= STAGE_LIGHT_SLEEP) {
    awakenings++;
  }
}

void trackRemLatency(SleepStage stage) {
  if (stage == STAGE_REM && remLatency == 0) {
    remLatency = totalDuration;
  }
}

void trackSleepOnset(SleepStage stage) {
  if (stage > STAGE_AWAKE && sleepOnset == 0) {
    sleepOnset = totalDuration;
  }
}

void computeSleepEfficiency(uint32_t cyclesProcessed) {
  uint32_t totalSleepSeconds = deepSleepSeconds + remSleepSeconds + lightSleepSeconds;
  uint32_t awakeSeconds      = totalDuration - totalSleepSeconds;
  uint32_t awakeCycles = awakeSeconds / 30;
  uint32_t sleepCycles = (awakeCycles >= cyclesProcessed) ? 0 : cyclesProcessed - awakeCycles;

  if (cyclesProcessed > 0) {
    float efficiency = sleepCycles * 100.0f / cyclesProcessed;
    sleepEfficiency  = (efficiency > 100.0f) ? 100.0f : efficiency;
  } else {
    sleepEfficiency = 0.0f;
  }
}
