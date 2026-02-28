/*
 * Neurowake Station - Awakening Manager
 *
 * Owns the AwakeningWindow state and all decision logic related to the
 * smart alarm trigger.  Evaluates wall-clock time against the stored
 * window and checks physiological readiness criteria before signalling
 * that the alarm should fire.
 */

#ifndef AWAKENING_MANAGER_H
#define AWAKENING_MANAGER_H

#include <Arduino.h>
#include "processing/sleep_detector.h"

// --------------------------------------------------------------------------------
// Thresholds
// --------------------------------------------------------------------------------

/**
 * Minimum accumulated deep sleep (in seconds) required before the smart
 * alarm is permitted to trigger.  The user must have obtained at least
 * this much restorative sleep for a wakeup to be considered optimal.
 *
 * 3600 seconds = 60 minutes.
 */
constexpr uint32_t MIN_DEEP_SLEEP_FOR_WAKE_S = 3600;

// --------------------------------------------------------------------------------
// State
// --------------------------------------------------------------------------------

extern AwakeningWindow awakeningWindow;

// --------------------------------------------------------------------------------
// Functions
// --------------------------------------------------------------------------------

/**
 * Check whether the current wall-clock time falls within the awakening
 * window.
 *
 * Uses getLocalTime() to read the system clock (NTP-synchronised).
 *
 * @return  true if the window is active and the current time is between
 *          startHour:startMinute and endHour:endMinute (inclusive).
 *          false if the window is inactive, or the system clock is
 *          unavailable.
 *
 * Side effects: prints a warning to Serial if the local time cannot be
 *               read.
 */
bool isInAwakeningWindow();

/**
 * Evaluate whether all conditions for triggering the smart alarm are
 * satisfied.
 *
 * The alarm fires when:
 *   1. The current time is inside the awakening window, AND
 *   2. The classified stage is Light Sleep, REM, or Awake, AND
 *   3. At least MIN_DEEP_SLEEP_FOR_WAKE_S seconds of deep sleep have
 *      been accumulated.
 *
 * @param stage             The most recently classified sleep stage.
 * @param deepSleepSeconds  Accumulated deep sleep in seconds so far
 *                          this night.
 *
 * @return  true if the alarm should be triggered now; false otherwise.
 */
bool shouldTriggerAlarm(SleepStage stage, uint32_t deepSleepSeconds);

/**
 * Determine the Beacon sleep duration command based on the current
 * awakening window state.
 *
 * Inside the window the Beacon is kept in continuous mode (0 seconds)
 * to ensure uninterrupted data flow.  Outside the window it is sent a
 * 300-second sleep command to conserve battery.
 *
 * @return  0 if currently inside the awakening window; 300 otherwise.
 */
uint32_t getBeaconSleepDuration();

#endif // AWAKENING_MANAGER_H
