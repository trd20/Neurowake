/*
 * Neurowake Station - Sleep Stage Classifier
 *
 * Encapsulates the full classification pipeline from raw ADC samples
 * to a SleepStage enum.  Heap allocation for the type-conversion
 * buffer is intentional — a 1500-element double array is ~12 KB and
 * will silently overflow the FreeRTOS task stack if placed there.
 */

#include "processing/sleep_stage_classifier.h"
#include "processing/feature_extraction.h"
#include "processing/xgboost_model.h"

SleepStage classifySleepStage(const uint16_t* sampleBuffer, uint16_t sampleCount) {
  // Heap-allocate the double buffer for feature extraction.
  // CRITICAL: ~12 KB — must not be stack-allocated on the ESP32-S3.
  double* ecgDataDouble = (double*)malloc(sampleCount * sizeof(double));
  if (ecgDataDouble == nullptr) {
    Serial.println("[ERROR] Failed to allocate memory for ECG conversion");
    return STAGE_UNKNOWN;
  }

  for (uint16_t i = 0; i < sampleCount; i++) {
    ecgDataDouble[i] = (double)sampleBuffer[i];
  }

  double features[31];
  extractFeatures(ecgDataDouble, sampleCount, features);

  // Free the large buffer immediately after use.
  free(ecgDataDouble);
  ecgDataDouble = nullptr;

  // Convert features to float for the XGBoost model.
  float featuresFloat[31];
  for (uint8_t i = 0; i < 31; i++) {
    featuresFloat[i] = (float)features[i];
  }

  uint8_t predictedClass = xgboost_predict_class(featuresFloat);

  Serial.printf("[MEM] Free heap after prediction: %d bytes\n", ESP.getFreeHeap());

  // Map model output to SleepStage enum.
  // Model classes: 0=Awake, 1=Light, 2=Deep, 3=REM.
  switch (predictedClass) {
    case 0:  return STAGE_AWAKE;
    case 1:  return STAGE_LIGHT_SLEEP;
    case 2:  return STAGE_DEEP_SLEEP;
    case 3:  return STAGE_REM;
    default: return STAGE_UNKNOWN;
  }
}
