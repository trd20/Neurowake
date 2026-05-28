/*
 * Neurowake Station - Sleep Metrics
 *
 * Owns all per-night runtime metric accumulators and the current night
 * identifier.  Provides functions to update each accumulator after a
 * classification cycle and to compute derived quantities such as sleep
 * efficiency.  No database, BLE, or hardware dependencies.
 */

#ifndef SLEEP_METRICS_H
#define SLEEP_METRICS_H

#include <Arduino.h>
#include "processing/sleep_detector.h"

// --------------------------------------------------------------------------------
// Metric Accumulators
// --------------------------------------------------------------------------------

extern uint64_t currentNightId;

// All durations are in seconds unless stated otherwise.
extern uint32_t totalDuration;
extern uint32_t deepSleepSeconds;
extern uint32_t remSleepSeconds;
extern uint32_t lightSleepSeconds;
extern uint32_t awakenings;
extern uint32_t remLatency;
extern uint32_t sleepOnset;
extern float    sleepEfficiency;

// --------------------------------------------------------------------------------
// Functions
// --------------------------------------------------------------------------------

/**
 * Zero every metric accumulator so a new night starts with clean state.
 *
 * Resets totalDuration, deepSleepSeconds, remSleepSeconds,
 * lightSleepSeconds, awakenings, remLatency, sleepOnset, and
 * sleepEfficiency.  Does NOT touch currentNightId — the caller is
 * responsible for setting that separately.
 */
void resetSleepMetrics();

/**
 * Accumulate one 30-second epoch into the stage-specific duration counter.
 *
 * @param stage  The classified stage for the current epoch.
 *               STAGE_DEEP_SLEEP, STAGE_REM, and STAGE_LIGHT_SLEEP each
 *               add 30 s to their respective accumulators.  STAGE_AWAKE
 *               and STAGE_UNKNOWN add nothing.
 *
 * Side effects: increments totalDuration by 30 unconditionally, then
 *               updates the appropriate stage counter.
 */
void updateStageDuration(SleepStage stage);

/**
 * Detect whether a stage transition constitutes an awakening event and,
 * if so, increment the awakenings counter.
 *
 * An awakening is defined as a transition from any sleep stage
 * (STAGE_LIGHT_SLEEP or higher) to STAGE_AWAKE.
 *
 * @param current   The newly classified stage.
 * @param previous  The stage classified on the preceding epoch.
 *
 * Side effects: increments the global `awakenings` counter when the
 *               transition qualifies.
 */
void trackAwakening(SleepStage current, SleepStage previous);

/**
 * Record the REM latency if this is the first epoch classified as REM.
 *
 * @param stage  The classified stage for the current epoch.
 *
 * Side effects: sets `remLatency` to the current `totalDuration` if
 *               `stage` is STAGE_REM and `remLatency` is still zero.
 */
void trackRemLatency(SleepStage stage);

/**
 * Record the sleep onset latency if this is the first epoch classified
 * as any sleep stage (i.e. not STAGE_AWAKE and not STAGE_UNKNOWN).
 *
 * @param stage  The classified stage for the current epoch.
 *
 * Side effects: sets `sleepOnset` to the current `totalDuration` if
 *               `stage` is a sleep stage and `sleepOnset` is still zero.
 */
void trackSleepOnset(SleepStage stage);

/**
 * Recompute sleep efficiency from the accumulated counters.
 *
 * Efficiency is defined as the ratio of epochs spent in any sleep stage
 * to total epochs processed, expressed as a percentage.
 *
 * @param cyclesProcessed  Total number of 30-second epochs processed so
 *                         far in the current night.
 *
 * Side effects: updates the global `sleepEfficiency`.
 */
void computeSleepEfficiency(uint32_t cyclesProcessed);

/**
 * Format a duration in seconds as an "HH:MM" string.
 *
 * @param seconds  Duration to format.
 * @return         Arduino String in "HH:MM" format.
 */
String formatDuration(uint32_t seconds);

/**
 * Return a human-readable name for the given sleep stage.
 *
 * @param stage  The stage to name.
 * @return       One of "Awake", "Light Sleep", "Deep Sleep", "REM Sleep",
 *               or "Unknown".
 */
String getSleepStageName(SleepStage stage);

#endif // SLEEP_METRICS_H
