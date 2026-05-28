/*
 * Neurowake Station - Awakening Manager
 *
 * Owns the AwakeningWindow state and the full smart alarm decision
 * engine (ECM3175 §3).  Evaluates wall-clock time against the stored
 * window, enforces minimum sleep guards, applies age-adjusted
 * thresholds, and checks stage-preference criteria before signalling
 * that the alarm should fire.
 */

#ifndef AWAKENING_MANAGER_H
#define AWAKENING_MANAGER_H

#include <Arduino.h>
#include "processing/sleep_detector.h"

// --------------------------------------------------------------------------------
// Thresholds
// --------------------------------------------------------------------------------

constexpr uint32_t MIN_TOTAL_SLEEP_MIN       = 240;   // 4-hour absolute minimum
constexpr uint32_t MIN_SWS_BEFORE_SMART_WAKE = 3600;  // 60 min SWS before rebound clears
constexpr uint8_t  DEEP_DOMINANT_THRESHOLD   = 30;    // % of TST
constexpr uint8_t  REM_FALLBACK_MARGIN_MIN   = 10;    // mins until deadline for REM trigger
constexpr uint8_t  MIN_WAKE_DURATION_MIN     = 2;     // Wake stage gate
constexpr uint8_t  MIN_REM_DURATION_MIN      = 5;     // REM stage gate

// --------------------------------------------------------------------------------
// State
// --------------------------------------------------------------------------------

extern AwakeningWindow awakeningWindow;

extern uint32_t stageEntryTime;   // millis() when the current stage began
extern uint8_t  userAge;          // fetched from Supabase, default 35

// --------------------------------------------------------------------------------
// Age-Adjusted Helpers
// --------------------------------------------------------------------------------

/**
 * Return the minimum continuous Light Sleep duration (minutes) required
 * before the smart alarm may trigger in STAGE_LIGHT_SLEEP.
 *
 * age < 30  → 3 min   (younger adults reach stable N1/N2 quickly)
 * 30–60     → 5 min   (standard bracket)
 * age > 60  → 3 min   (older adults fragment more; shorter windows)
 */
uint8_t getMinLightDuration(uint8_t age);

/**
 * Return a nominal ultradian sleep-cycle length (minutes) for the
 * given age.  Reserved for future use in cycle-aligned wake scoring.
 */
uint16_t getCycleLength(uint8_t age);

// --------------------------------------------------------------------------------
// Core Functions
// --------------------------------------------------------------------------------

/**
 * Check whether the current wall-clock time falls within the awakening
 * window.  Handles midnight wraparound correctly.
 */
bool isInAwakeningWindow();

/**
 * Five-step smart alarm decision engine.
 *
 * STEP 0 — Hard deadline fallback (unconditional at Max_wake_up).
 * STEP 1 — Awakening window gate.
 * STEP 2 — Minimum total sleep guard (4 h).
 * STEP 3 — Sleep deprivation / SWS rebound modifier.
 * STEP 4 — Age-adjusted threshold lookup.
 * STEP 5 — Stage preference evaluation (Light > Wake > REM >> Deep).
 *
 * @param stage             The most recently classified sleep stage.
 * @param deepSleepSeconds  Accumulated deep sleep in seconds so far.
 *
 * @return  true if the alarm should be triggered now; false otherwise.
 */
bool shouldTriggerAlarm(SleepStage stage, uint32_t deepSleepSeconds);

/**
 * Determine the Beacon sleep duration command based on the current
 * awakening window state.
 *
 * @return  0 inside the window; 300 outside.
 */
uint32_t getBeaconSleepDuration();

/**
 * Compute minutes remaining until the hard wakeup deadline
 * (awakeningWindow.endHour:endMinute).  Handles midnight wraparound.
 *
 * @return  Minutes until deadline, or a large value if the clock is
 *          unavailable.
 */
int getMinsUntilDeadline();

#endif // AWAKENING_MANAGER_H
