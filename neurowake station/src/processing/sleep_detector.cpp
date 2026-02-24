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
    Serial.println("[Sleep] Failed to get local time");
    return false;
  }

  int currentMinutes = timeinfo.tm_hour * 60 + timeinfo.tm_min;
  int startMinutes   = awakeningWindow.startHour * 60 + awakeningWindow.startMinute;
  int endMinutes     = awakeningWindow.endHour   * 60 + awakeningWindow.endMinute;

  if (startMinutes <= endMinutes) {
    // Normal window (does not cross midnight)
    return (currentMinutes >= startMinutes && currentMinutes <= endMinutes);
  } else {
    // Window crosses midnight (e.g. 23:00 – 01:00)
    return (currentMinutes >= startMinutes || currentMinutes <= endMinutes);
  }
}

// Static conversion buffer – avoids heap allocation on every cycle.
static double ecgDataDouble[ECG_BUFFER_SIZE];

// ─────────────────────────────────────────────────────────────────────────────
// a) Feature extraction and XGBoost prediction
// ─────────────────────────────────────────────────────────────────────────────

static SleepStage analyzeECG(double* ecgBuffer, uint16_t length) {
  double features[32];
  extractFeatures(ecgBuffer, length, features);

  float featuresFloat[32];
  for (uint8_t i = 0; i < 32; i++) {
    featuresFloat[i] = (float)features[i];
  }

  uint8_t predictedClass = xgboost_predict_class(featuresFloat);
  Serial.printf("[ML] Predicted class: %u\n", predictedClass);

  switch (predictedClass) {
    case 0:  return STAGE_AWAKE;
    case 1:  return STAGE_LIGHT_SLEEP;
    case 2:  return STAGE_DEEP_SLEEP;
    case 3:  return STAGE_REM;
    default: return STAGE_UNKNOWN;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// b) Duration counters, REM latency, sleep efficiency
// ─────────────────────────────────────────────────────────────────────────────

static void updateSleepMetrics(SleepStage stage) {
  totalDuration += 30;  // each cycle represents 30 seconds of data

  if (stage != lastSleepStage) {
    Serial.printf("[Sleep] Stage: %s -> %s\n",
                  getSleepStageName(lastSleepStage).c_str(),
                  getSleepStageName(stage).c_str());
    if (stage == STAGE_AWAKE &&
        (lastSleepStage == STAGE_LIGHT_SLEEP ||
         lastSleepStage == STAGE_DEEP_SLEEP  ||
         lastSleepStage == STAGE_REM)) {
      awakenings++;
    }
    lastSleepStage = stage;
  }
  currentSleepStage = stage;

  if      (stage == STAGE_DEEP_SLEEP)  deepSleepSeconds  += 30;
  else if (stage == STAGE_REM)         remSleepSeconds   += 30;
  else if (stage == STAGE_LIGHT_SLEEP) lightSleepSeconds += 30;

  if (stage == STAGE_REM && remLatency == 0)       remLatency = totalDuration;
  if ((stage == STAGE_LIGHT_SLEEP ||
       stage == STAGE_DEEP_SLEEP  ||
       stage == STAGE_REM) && sleepOnset == 0)     sleepOnset = totalDuration;

  totalCyclesProcessed++;

  uint32_t totalSleepSec = deepSleepSeconds + remSleepSeconds + lightSleepSeconds;
  uint32_t awakeSeconds  = totalDuration > totalSleepSec ? totalDuration - totalSleepSec : 0;
  uint32_t awakeCycles   = awakeSeconds / 30;
  uint32_t sleepCycles   = totalCyclesProcessed > awakeCycles ? totalCyclesProcessed - awakeCycles : 0;
  sleepEfficiency = (totalCyclesProcessed > 0)
                    ? (sleepCycles * 100.0f / totalCyclesProcessed) : 0.0f;

  Serial.printf("[Sleep] %s  Deep:%s  REM:%s  Light:%s  Eff:%.1f%%\n",
                formatDuration(totalDuration).c_str(),
                formatDuration(deepSleepSeconds).c_str(),
                formatDuration(remSleepSeconds).c_str(),
                formatDuration(lightSleepSeconds).c_str(),
                sleepEfficiency);
}

// ─────────────────────────────────────────────────────────────────────────────
// c) Awakening window logic and beacon sleep command
// ─────────────────────────────────────────────────────────────────────────────

static void controlBeacon(SleepStage stage) {
  uint32_t beaconSleepSec = 300;  // default: 5-minute sleep between cycles

  if (isInAwakeningWindow()) {
    beaconSleepSec = 0;  // continuous readings during the wake window

    bool optimalWake = (stage == STAGE_LIGHT_SLEEP ||
                        stage == STAGE_REM          ||
                        stage == STAGE_AWAKE)
                       && (deepSleepSeconds >= 3600);  // at least 60 min deep sleep

    if (optimalWake) {
      Serial.println("[Sleep] Optimal wake condition – activating alarm.");
      updateNightMetrics();
      sendSleepCommand(86400);  // tell beacon to sleep for the day
      return;
    }
  }

  sendSleepCommand(beaconSleepSec);
}

// ─────────────────────────────────────────────────────────────────────────────
// d) Supabase HTTPS POST
// ─────────────────────────────────────────────────────────────────────────────

static void logToDatabase(SleepStage stage) {
  sendSleepStageToSupabase(stage);
}

// ─────────────────────────────────────────────────────────────────────────────
// Main entry point – called from loop() when ecgDataComplete is set
// ─────────────────────────────────────────────────────────────────────────────

void processECGData() {
  if (currentNightId == 0) {
    fetchCurrentNightData();
  }

  Serial.printf("[ML] Processing %u samples. Free heap: %u B\n",
                (unsigned)ecgBufferIndex, (unsigned)ESP.getFreeHeap());

  // Populate the static double buffer (no heap allocation)
  for (uint16_t i = 0; i < ecgBufferIndex; i++) {
    ecgDataDouble[i] = (double)ecgDataBuffer[i];
  }

  SleepStage prevStage = lastSleepStage;  // capture before metrics update
  SleepStage stage     = analyzeECG(ecgDataDouble, ecgBufferIndex);

  updateSleepMetrics(stage);
  controlBeacon(stage);
  if (stage != prevStage) logToDatabase(stage);

  ecgBufferIndex  = 0;
  ecgDataComplete = false;
}
