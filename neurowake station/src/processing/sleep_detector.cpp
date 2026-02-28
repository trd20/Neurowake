/*
 * Neurowake Station - Sleep Detector Implementation
 */

#include "processing/sleep_detector.h"
#include "core/config.h"
#include "communication/ble_client.h"
#include "time.h"
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include "processing/xgboost_model.h"
#include "processing/feature_extraction.h"



// ------------------------------------------------------------------------------------------------------------------------
// Global variables
// ------------------------------------------------------------------------------------------------------------------------

SleepStage currentSleepStage = STAGE_UNKNOWN;
SleepStage lastSleepStage = STAGE_UNKNOWN;
AwakeningWindow awakeningWindow = {7, 0, 8, 0, false};
uint32_t totalCyclesProcessed = 0;
uint64_t currentNightId = 0;

// Sleep metrics (in seconds)
uint32_t totalDuration = 0;
uint32_t deepSleepSeconds = 0;
uint32_t remSleepSeconds = 0;
uint32_t lightSleepSeconds = 0;
uint32_t awakenings = 0;
uint32_t remLatency = 0;
uint32_t sleepOnset = 0;
float sleepEfficiency = 0.0;

// ------------------------------------------------------------------------------------------------------------------------
// Helper functions
// ------------------------------------------------------------------------------------------------------------------------


String getSleepStageName(SleepStage stage) {
  switch (stage) {
    case STAGE_AWAKE: return "Awake";
    case STAGE_LIGHT_SLEEP: return "Light Sleep";
    case STAGE_DEEP_SLEEP: return "Deep Sleep";
    case STAGE_REM: return "REM Sleep";
    default: return "Unknown";
  }
}

String formatDuration(uint32_t seconds) {
  uint32_t hours = seconds / 3600;
  uint32_t minutes = (seconds % 3600) / 60;
  char buffer[6];
  snprintf(buffer, sizeof(buffer), "%02lu:%02lu", hours, minutes);
  return String(buffer);
}

// ------------------------------------------------------------------------------------------------------------------------
// Database functionalities
// ------------------------------------------------------------------------------------------------------------------------

// 1. Fetch latest night data from database

bool fetchCurrentNightData() { 

  if (!isSupabaseAuthenticated || authenticatedUserId.length() == 0) {
    return false;
  }

  WiFiClientSecure *client = new WiFiClientSecure;
  if (!client) return false;
  
  client->setInsecure();
  
  HTTPClient https;
  String url = String(SUPABASE_URL) + "/rest/v1/nights?user_id=eq." + authenticatedUserId + 
               "&order=Go_to_sleep.desc&limit=1&select=night_id,Max_wake_up,Awakening_window";
  
  bool success = false;
  
  if (https.begin(*client, url)) {
    https.addHeader("apikey", SUPABASE_ANON_KEY);
    https.addHeader("Authorization", String("Bearer ") + supabaseAccessToken);
    
    int httpCode = https.GET();
    
    if (httpCode == 200) {
      String response = https.getString();
      JsonDocument doc;
      DeserializationError error = deserializeJson(doc, response);
      
      if (!error && doc.size() > 0) {
        currentNightId = doc[0]["night_id"].as<uint64_t>();
        
        String maxWakeUp = doc[0]["Max_wake_up"].as<String>();
        uint64_t awakeningWindowMinutes = doc[0]["Awakening_window"].as<uint64_t>();
        
        struct tm timeinfo;
        if (strptime(maxWakeUp.c_str(), "%Y-%m-%dT%H:%M:%S", &timeinfo) != NULL) {
          int endMinutes = timeinfo.tm_hour * 60 + timeinfo.tm_min;
          int startMinutes = endMinutes - awakeningWindowMinutes;
          
          if (startMinutes < 0) startMinutes += 1440;
          
          awakeningWindow.endHour = timeinfo.tm_hour;
          awakeningWindow.endMinute = timeinfo.tm_min;
          awakeningWindow.startHour = startMinutes / 60;
          awakeningWindow.startMinute = startMinutes % 60;
          awakeningWindow.isActive = true;
          
          success = true;
        }
      }
    }
    
    https.end();
  }
  
  delete client;
  return success;
}

// 2. Send sleep stage change to Supabase

void sendSleepStageToSupabase(SleepStage stage) { 
  if (!isSupabaseAuthenticated || authenticatedUserId.length() == 0) {
    return;
  }

  WiFiClientSecure *client = new WiFiClientSecure;
  if (!client) return;
  
  client->setInsecure();
  
  HTTPClient https;
  String url = String(SUPABASE_URL) + "/rest/v1/sleep_data";
  
  if (https.begin(*client, url)) {
    https.addHeader("apikey", SUPABASE_ANON_KEY);
    https.addHeader("Authorization", String("Bearer ") + supabaseAccessToken);
    https.addHeader("Content-Type", "application/json");
    https.addHeader("Prefer", "return=minimal");
    
    JsonDocument doc;
    doc["user_id"] = authenticatedUserId;
    doc["sleep_stage"] = static_cast<int>(stage);
    doc["night_id"] = (unsigned long)currentNightId;

    String requestBody;
    serializeJson(doc, requestBody);
    
    int httpCode = https.POST(requestBody);
    
    if (httpCode != 201 && httpCode != 200) {
      Serial.printf("Failed to log stage [%d]: %s\n", httpCode, https.getString().c_str());
    }
    
    https.end();
  }
  
  delete client;
}

// 3. Update night metrics in database

void updateNightMetrics() { 
  if (!isSupabaseAuthenticated || authenticatedUserId.length() == 0 || currentNightId == 0) {
    return;
  }

  WiFiClientSecure *client = new WiFiClientSecure;
  if (!client) return;
  
  client->setInsecure();
  
  HTTPClient https;
  String url = String(SUPABASE_URL) + "/rest/v1/nights?night_id=eq." + String((unsigned long)currentNightId);
  
  if (https.begin(*client, url)) {
    https.addHeader("apikey", SUPABASE_ANON_KEY);
    https.addHeader("Authorization", String("Bearer ") + supabaseAccessToken);
    https.addHeader("Content-Type", "application/json");
    https.addHeader("Prefer", "return=minimal");
    
    JsonDocument doc;
    doc["sleep_efficiency"] = (int)sleepEfficiency;
    doc["total_duration"] = totalDuration / 60.0;  // Convert to minutes
    doc["deep_sleep"] = deepSleepSeconds / 3600.0;  // Convert to hours
    doc["rem_sleep"] = remSleepSeconds / 3600.0;
    doc["light_sleep"] = lightSleepSeconds / 3600.0;
    doc["sleep_onset"] = sleepOnset / 3600.0;  // in hours
    doc["rem_latency"] = remLatency / 3600.0;  // in hours
    
    String requestBody;
    serializeJson(doc, requestBody);  
    
    https.PATCH(requestBody);
    https.end();
  }
  
  delete client;
}

// ------------------------------------------------------------------------------------------------------------------------
// EOG data processing and sleep stage detection
// ------------------------------------------------------------------------------------------------------------------------


bool isInAwakeningWindow() {
  if (!awakeningWindow.isActive) return false;
  
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo)) {
    Serial.println("⚠️ Failed to get local time for awakening check");
    return false;
  }
  
  int currentMinutes = timeinfo.tm_hour * 60 + timeinfo.tm_min;
  int startMinutes = awakeningWindow.startHour * 60 + awakeningWindow.startMinute;
  int endMinutes = awakeningWindow.endHour * 60 + awakeningWindow.endMinute;
  
  return (currentMinutes >= startMinutes && currentMinutes <= endMinutes);
}

void processECGData() {
  if (currentNightId == 0) {
    fetchCurrentNightData();
  }
  
  Serial.println("\n[ML] Processing ECG data...");
  Serial.printf("[MEM] Free heap before processing: %d bytes\n", ESP.getFreeHeap());
  
  currentState = STATE_PROCESSING_DATA;

// ------------------------------------------------------------------------------------------------------------------------
// Feature extraction and XGBoost model prediction
// ------------------------------------------------------------------------------------------------------------------------
  
  // CRITICAL: Use heap allocation instead of stack to prevent overflow
  // Stack allocation would use 12KB+ which causes crash
  double* ecgDataDouble = (double*)malloc(ECG_BUFFER_SIZE * sizeof(double));
  if (ecgDataDouble == nullptr) {
    Serial.println("[ERROR] Failed to allocate memory for ECG conversion");
    currentState = STATE_OPERATIONAL;
    return;
  }
  
  // Convert ECG data from uint16_t to double for feature extraction
  for (uint16_t i = 0; i < ecgBufferIndex; i++) {
    ecgDataDouble[i] = (double)ecgDataBuffer[i];
  }
  
  // Extract 32 features from the ECG signal
  double features[32];
  extractFeatures(ecgDataDouble, ecgBufferIndex, features);
  
  // Free the large array immediately after use
  free(ecgDataDouble);
  ecgDataDouble = nullptr;
  
  // Convert features to float for XGBoost model
  float featuresFloat[32];
  for (uint8_t i = 0; i < 32; i++) {
    featuresFloat[i] = (float)features[i];
  }
  
  // Predict sleep stage using XGBoost model
  uint8_t predictedClass = xgboost_predict_class(featuresFloat);
  
  Serial.printf("[MEM] Free heap after prediction: %d bytes\n", ESP.getFreeHeap());
  
  // Map model output to SleepStage enum
  // Model classes: 0=Awake, 1=Light, 2=Deep, 3=REM
  SleepStage detectedStage;
  switch (predictedClass) {
    case 0:
      detectedStage = STAGE_AWAKE;
      break;
    case 1:
      detectedStage = STAGE_LIGHT_SLEEP;
      break;
    case 2:
      detectedStage = STAGE_DEEP_SLEEP;
      break;
    case 3:
      detectedStage = STAGE_REM;
      break;
    default:
      detectedStage = STAGE_UNKNOWN;
      break;
  }
  
  Serial.printf("[ML] Model prediction: Class %d -> %s\n", 
                predictedClass, 
                getSleepStageName(detectedStage).c_str());

// ------------------------------------------------------------------------------------------------------------------------
// Update sleep metrics and send commands to beacon based on detected stage and awakening window
// ------------------------------------------------------------------------------------------------------------------------
  // Update total duration (30 seconds per cycle)
  totalDuration += 30;
  
  // Check for stage change and log to database
  if (detectedStage != lastSleepStage) {
    Serial.printf("[SLEEP] Stage changed: %s -> %s\n", 
                  getSleepStageName(lastSleepStage).c_str(),
                  getSleepStageName(detectedStage).c_str());
    
    sendSleepStageToSupabase(detectedStage);
    
    // Track awakenings (transition from sleep to awake)
    if (detectedStage == STAGE_AWAKE && lastSleepStage >= STAGE_LIGHT_SLEEP) {
      awakenings++;
    }
    
    lastSleepStage = detectedStage;
  }
  
  currentSleepStage = detectedStage;
  
  // Update stage-specific durations
  if (currentSleepStage == STAGE_DEEP_SLEEP) {
    deepSleepSeconds += 30;
  } else if (currentSleepStage == STAGE_REM) {
    remSleepSeconds += 30;
  } else if (currentSleepStage == STAGE_LIGHT_SLEEP) {
    lightSleepSeconds += 30;
  }
  
  // Track REM latency (time to first REM)
  if (currentSleepStage == STAGE_REM && remLatency == 0) {
    remLatency = totalDuration;
  }
  
  // Track sleep onset (time to first sleep stage)
  if (currentSleepStage > STAGE_AWAKE && sleepOnset == 0) {
    sleepOnset = totalDuration;
  }
  
  totalCyclesProcessed++;
  
  // Calculate sleep efficiency
  uint32_t sleepCycles = totalCyclesProcessed - awakenings;
  uint32_t awakeCycles = 0;
  
  // Count awake cycles from duration
  uint32_t totalSleepSeconds = deepSleepSeconds + remSleepSeconds + lightSleepSeconds;
  uint32_t awakeSeconds = totalDuration - totalSleepSeconds;
  awakeCycles = awakeSeconds / 30;
  
  sleepCycles = totalCyclesProcessed - awakeCycles;
  sleepEfficiency = (totalCyclesProcessed > 0) ? (sleepCycles * 100.0 / totalCyclesProcessed) : 0.0;
  
  Serial.printf("Duration: %s | Deep: %s | REM: %s | Light: %s | Awakenings: %lu | Efficiency: %.1f%%\n",
                formatDuration(totalDuration).c_str(),
                formatDuration(deepSleepSeconds).c_str(),
                formatDuration(remSleepSeconds).c_str(),
                formatDuration(lightSleepSeconds).c_str(),
                awakenings,
                sleepEfficiency);
  
  // ========================================
  // AWAKENING DECISION LOGIC
  // ========================================
  
  bool shouldWakeUser = false;
  uint32_t BeaconSleepDuration = 0;  // 0 = continuous, >0 = sleep for N seconds
  
  bool inWindow = isInAwakeningWindow();
  
  if (inWindow) {
    BeaconSleepDuration = 0;
    
    if ((currentSleepStage == STAGE_LIGHT_SLEEP || 
         currentSleepStage == STAGE_REM || 
         currentSleepStage == STAGE_AWAKE) && 
        deepSleepSeconds >= 3600) {  // At least 60 minutes of deep sleep
      shouldWakeUser = true;
      Serial.println("🎯 Optimal wake condition met!");
    }
  } else {
    BeaconSleepDuration = 300;
  }
  
  // Send sleep command to beacon
  currentState = STATE_SENDING_COMMAND;
  sendSleepCommand(BeaconSleepDuration);
  
  if (shouldWakeUser) {
    Serial.println("\n⏰ Activating smart alarm...");
    
    updateNightMetrics();
    
    BeaconSleepDuration = 86400;
    sendSleepCommand(BeaconSleepDuration);
  }
  
  // Reset for next cycle
  ecgBufferIndex = 0;
  ecgDataComplete = false;
  currentState = STATE_OPERATIONAL;
}
