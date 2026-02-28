/*
 * Neurowake Station - Sleep Detector (Orchestrator)
 *
 * Thin coordinator that wires together the classification, metrics,
 * awakening, and database sub-modules.  processECGData() is the sole
 * public entry point; it delegates every meaningful decision to the
 * appropriate module.
 */

#include "processing/sleep_detector.h"
#include "processing/sleep_stage_classifier.h"
#include "processing/sleep_metrics.h"
#include "processing/awakening_manager.h"
#include "processing/sleep_database.h"
#include "communication/ble_client.h"
#include "core/config.h"

// --------------------------------------------------------------------------------
// Stage Tracking (owned here, declared extern in sleep_detector.h)
// --------------------------------------------------------------------------------

SleepStage currentSleepStage  = STAGE_UNKNOWN;
SleepStage lastSleepStage     = STAGE_UNKNOWN;
uint32_t   totalCyclesProcessed = 0;

// --------------------------------------------------------------------------------
// Orchestrator
// --------------------------------------------------------------------------------

void processECGData() {
  // Ensure the night record has been loaded at least once.
  if (currentNightId == 0) {
    fetchCurrentNightData();
  }

  Serial.println("\n[ML] Processing ECG data...");
  Serial.printf("[MEM] Free heap before processing: %d bytes\n", ESP.getFreeHeap());

  currentState = STATE_PROCESSING_DATA;

  // --- Stage classification ---
  SleepStage detectedStage = classifySleepStage(ecgDataBuffer, ecgBufferIndex);

  Serial.printf("[ML] Model prediction: -> %s\n",
                getSleepStageName(detectedStage).c_str());

  // --- Metric accumulation ---
  updateStageDuration(detectedStage);

  // --- Stage-change detection and database logging ---
  if (detectedStage != lastSleepStage) {
    Serial.printf("[SLEEP] Stage changed: %s -> %s\n",
                  getSleepStageName(lastSleepStage).c_str(),
                  getSleepStageName(detectedStage).c_str());

    stageEntryTime = millis();

    sendSleepStageToSupabase(detectedStage);
    trackAwakening(detectedStage, lastSleepStage);
    lastSleepStage = detectedStage;
  }

  currentSleepStage = detectedStage;

  // --- Latency tracking ---
  trackRemLatency(currentSleepStage);
  trackSleepOnset(currentSleepStage);

  totalCyclesProcessed++;

  // --- Sleep efficiency ---
  computeSleepEfficiency(totalCyclesProcessed);

  Serial.printf("Duration: %s | Deep: %s | REM: %s | Light: %s | Awakenings: %lu | Efficiency: %.1f%%\n",
                formatDuration(totalDuration).c_str(),
                formatDuration(deepSleepSeconds).c_str(),
                formatDuration(remSleepSeconds).c_str(),
                formatDuration(lightSleepSeconds).c_str(),
                awakenings,
                sleepEfficiency);

  // --- Awakening evaluation and beacon power management ---
  bool shouldWakeUser = shouldTriggerAlarm(currentSleepStage, deepSleepSeconds);
  uint32_t BeaconSleepDuration = getBeaconSleepDuration();

  if (shouldWakeUser) {
    Serial.println("[INFO] Optimal wake condition met - triggering alarm");
  }

  // --- Smart alarm trigger ---
  if (shouldWakeUser) {
    Serial.println("\n[ALARM] Activating smart alarm");
    updateNightMetrics();
    BeaconSleepDuration = 86400;  // Put beacon to extended sleep after wake
  }

  currentState = STATE_SENDING_COMMAND;
  sendSleepCommand(BeaconSleepDuration);

  // Reset the shared buffer for the next epoch.
  ecgBufferIndex  = 0;
  ecgDataComplete = false;
  currentState    = STATE_OPERATIONAL;
}
