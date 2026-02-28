/*
 * Neurowake Station - Sleep Detector
 *
 * Top-level orchestrator for the sleep classification pipeline.  Owns
 * the shared type definitions (SleepStage, AwakeningWindow) and the
 * public processECGData() entry point.  All business logic is delegated
 * to the following sub-modules:
 *
 *   sleep_stage_classifier — raw samples to SleepStage enum
 *   sleep_metrics          — per-night metric accumulators
 *   awakening_manager      — smart alarm decision logic
 *   sleep_database         — Supabase HTTPS interactions
 */

#ifndef SLEEP_DETECTOR_H
#define SLEEP_DETECTOR_H

#include <Arduino.h>

// --------------------------------------------------------------------------------
// Shared Type Definitions
// --------------------------------------------------------------------------------

// Sleep stage encoding.  Values 0-3 are shared with the XGBoost model,
// the database schema, and the mobile app hypnogram renderer.
enum SleepStage {
  STAGE_AWAKE,
  STAGE_LIGHT_SLEEP,
  STAGE_DEEP_SLEEP,
  STAGE_REM,
  STAGE_UNKNOWN
};

// Time window within which the smart alarm is permitted to fire.
struct AwakeningWindow {
  uint8_t startHour;
  uint8_t startMinute;
  uint8_t endHour;
  uint8_t endMinute;
  bool isActive;
};

// --------------------------------------------------------------------------------
// Stage Tracking (owned by sleep_detector.cpp)
// --------------------------------------------------------------------------------

extern SleepStage currentSleepStage;
extern SleepStage lastSleepStage;
extern uint32_t   totalCyclesProcessed;

// --------------------------------------------------------------------------------
// Public API
// --------------------------------------------------------------------------------

/**
 * Process a complete EOG epoch received from the Beacon.
 *
 * Orchestrates classification, metric accumulation, stage-change
 * detection and database logging, awakening evaluation, beacon power
 * management, and smart alarm triggering.  Resets the shared ECG
 * buffer on completion.
 *
 * Signature is unchanged from the original monolithic implementation
 * so that main.cpp call sites require no modification.
 *
 * Side effects: mutates global state across all sub-modules, performs
 *               network I/O, may trigger the hardware alarm.
 */
void processECGData();

#endif // SLEEP_DETECTOR_H
