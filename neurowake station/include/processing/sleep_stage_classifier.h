/*
 * Neurowake Station - Sleep Stage Classifier
 *
 * Pure classification pipeline: takes a raw uint16_t EOG sample buffer
 * and produces a SleepStage enum value.  Internally performs heap
 * allocation for the type-conversion buffer, calls the C feature
 * extraction library, runs XGBoost inference, and maps the raw class
 * index to the application enum.
 *
 * This module has no knowledge of the database, BLE, or alarm systems.
 */

#ifndef SLEEP_STAGE_CLASSIFIER_H
#define SLEEP_STAGE_CLASSIFIER_H

#include <Arduino.h>
#include "processing/sleep_detector.h"

/**
 * Classify a buffer of raw EOG samples into a sleep stage.
 *
 * The function performs four sequential steps:
 *   1. Heap-allocate a double buffer and convert every uint16_t sample.
 *   2. Extract 32 features via extractFeatures() from the C library.
 *   3. Feed the feature vector into xgboost_predict_class().
 *   4. Map the integer class (0-3) to the SleepStage enum.
 *
 * CRITICAL: The double conversion buffer (~12 KB for 1500 samples) is
 * heap-allocated and freed within this function.  Do not move it to
 * the stack — it will overflow the task stack.
 *
 * @param sampleBuffer  Pointer to the raw 12-bit ADC samples from the
 *                      Beacon.  Must contain at least `sampleCount`
 *                      elements.
 * @param sampleCount   Number of valid samples in the buffer.  Expected
 *                      to be ECG_BUFFER_SIZE (1500).
 *
 * @return  The classified SleepStage.  Returns STAGE_UNKNOWN if heap
 *          allocation fails or the model produces an unmapped class.
 */
SleepStage classifySleepStage(const uint16_t* sampleBuffer, uint16_t sampleCount);

#endif // SLEEP_STAGE_CLASSIFIER_H
