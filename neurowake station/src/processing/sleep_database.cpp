/*
 * Neurowake Station - Sleep Database
 *
 * Supabase HTTPS interactions for the sleep subsystem.  Each function
 * allocates a WiFiClientSecure on the heap, performs a single request,
 * and frees the client before returning.  Authentication state and
 * token values are read from the globals defined in config / supabase_auth.
 *
 * CRITICAL — destruction order:
 * HTTPClient stores a raw pointer to the WiFiClientSecure passed via begin().
 * Its destructor calls _client->stop().  If WiFiClientSecure is freed before
 * HTTPClient is destroyed, the destructor accesses freed memory, corrupting
 * the heap free-list.  The next malloc() then panics (LoadProhibited).
 * Every function below wraps HTTPClient in a {} scope that closes BEFORE
 * `delete client`, guaranteeing: https destroyed first, then client freed.
 */

#include "processing/sleep_database.h"
#include "processing/sleep_metrics.h"
#include "processing/sleep_detector.h"
#include "processing/awakening_manager.h"
#include "networking/supabase_auth.h"
#include "core/config.h"
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include "time.h"

// --------------------------------------------------------------------------------
// Fetch Latest Night Record
// --------------------------------------------------------------------------------

bool fetchCurrentNightData() {
  if (!isSupabaseAuthenticated || authenticatedUserId.length() == 0) {
    return false;
  }

  WiFiClientSecure *client = new WiFiClientSecure;
  if (!client) return false;

  client->setInsecure();

  bool success = false;

  {  // HTTPClient scope — must close before delete client
    HTTPClient https;
    String url = String(SUPABASE_URL) + "/rest/v1/nights?user_id=eq." + authenticatedUserId +
                 "&order=Go_to_sleep.desc&limit=1&select=night_id,Max_wake_up,Awakening_window";

    if (https.begin(*client, url)) {
      https.addHeader("apikey", SUPABASE_ANON_KEY);
      https.addHeader("Authorization", String("Bearer ") + supabaseAccessToken);

      int httpCode = https.GET();

      if (httpCode == 200) {
        String response = https.getString();
        JsonDocument doc;
        DeserializationError error = deserializeJson(doc, response);

        if (!error && doc.size() > 0) {
          uint64_t fetchedId = doc[0]["night_id"].as<uint64_t>();
          if (fetchedId != currentNightId) {
            resetSleepMetrics();
            currentSleepStage    = STAGE_UNKNOWN;
            lastSleepStage       = STAGE_UNKNOWN;
            totalCyclesProcessed = 0;
            currentNightId       = fetchedId;
          }

          String maxWakeUp = doc[0]["Max_wake_up"].as<String>();
          uint64_t awakeningWindowMinutes = doc[0]["Awakening_window"].as<uint64_t>();

          struct tm timeinfo;
          if (strptime(maxWakeUp.c_str(), "%Y-%m-%dT%H:%M:%S", &timeinfo) != NULL) {
            int endMinutes   = timeinfo.tm_hour * 60 + timeinfo.tm_min;
            int startMinutes = endMinutes - (int)awakeningWindowMinutes;

            if (startMinutes < 0) startMinutes += 1440;

            awakeningWindow.endHour     = timeinfo.tm_hour;
            awakeningWindow.endMinute   = timeinfo.tm_min;
            awakeningWindow.startHour   = startMinutes / 60;
            awakeningWindow.startMinute = startMinutes % 60;
            awakeningWindow.isActive    = true;

            success = true;
          }
        }
      } else {
        Serial.printf("[DB] fetchCurrentNightData: HTTP %d\n", httpCode);
      }

      https.end();
    }
  }  // https destroyed here — before delete client

  delete client;

  if (success) {
    fetchUserAge();
  }

  return success;
}

// --------------------------------------------------------------------------------
// Post Stage Transition
// --------------------------------------------------------------------------------

void sendSleepStageToSupabase(SleepStage stage) {
  if (!isSupabaseAuthenticated || authenticatedUserId.length() == 0) {
    return;
  }

  WiFiClientSecure *client = new WiFiClientSecure;
  if (!client) return;

  client->setInsecure();

  {  // HTTPClient scope — must close before delete client
    HTTPClient https;
    String url = String(SUPABASE_URL) + "/rest/v1/sleep_data";

    if (https.begin(*client, url)) {
      https.addHeader("apikey", SUPABASE_ANON_KEY);
      https.addHeader("Authorization", String("Bearer ") + supabaseAccessToken);
      https.addHeader("Content-Type", "application/json");
      https.addHeader("Prefer", "return=minimal");

      JsonDocument doc;
      doc["user_id"]     = authenticatedUserId;
      doc["sleep_stage"] = static_cast<int>(stage);
      doc["night_id"]    = (unsigned long)currentNightId;

      String requestBody;
      serializeJson(doc, requestBody);

      int httpCode = https.POST(requestBody);
      if (httpCode != 201 && httpCode != 200) {
        Serial.printf("[DB] sendSleepStage: HTTP %d — %s\n", httpCode, https.getString().c_str());
      }

      https.end();
    }
  }  // https destroyed here — before delete client

  delete client;
}

// --------------------------------------------------------------------------------
// Patch Final Night Metrics
// --------------------------------------------------------------------------------

void updateNightMetrics() {
  if (!isSupabaseAuthenticated || authenticatedUserId.length() == 0 || currentNightId == 0) {
    return;
  }

  WiFiClientSecure *client = new WiFiClientSecure;
  if (!client) return;

  client->setInsecure();

  {  // HTTPClient scope — must close before delete client
    HTTPClient https;
    String url = String(SUPABASE_URL) + "/rest/v1/nights?night_id=eq." +
                 String((unsigned long)currentNightId);

    if (https.begin(*client, url)) {
      https.addHeader("apikey", SUPABASE_ANON_KEY);
      https.addHeader("Authorization", String("Bearer ") + supabaseAccessToken);
      https.addHeader("Content-Type", "application/json");
      https.addHeader("Prefer", "return=minimal");

      JsonDocument doc;
      doc["sleep_efficiency"] = (int)sleepEfficiency;
      doc["total_duration"]   = totalDuration / 60.0;
      doc["deep_sleep"]       = deepSleepSeconds / 3600.0;
      doc["rem_sleep"]        = remSleepSeconds / 3600.0;
      doc["light_sleep"]      = lightSleepSeconds / 3600.0;
      doc["sleep_onset"]      = sleepOnset / 3600.0;
      doc["rem_latency"]      = remLatency / 3600.0;

      String requestBody;
      serializeJson(doc, requestBody);

      int httpCode = https.PATCH(requestBody);
      if (httpCode != 200 && httpCode != 204) {
        Serial.printf("[DB] updateNightMetrics: HTTP %d — %s\n", httpCode, https.getString().c_str());
      }

      https.end();
    }
  }  // https destroyed here — before delete client

  delete client;
}

// --------------------------------------------------------------------------------
// Fetch User Age
// --------------------------------------------------------------------------------

bool fetchUserAge() {
  if (!isSupabaseAuthenticated || authenticatedUserId.length() == 0) {
    Serial.println("[WARN] Cannot fetch user age — not authenticated. Defaulting to 35.");
    userAge = 35;
    return false;
  }

  WiFiClientSecure *client = new WiFiClientSecure;
  if (!client) {
    userAge = 35;
    return false;
  }

  client->setInsecure();

  bool success = false;

  {  // HTTPClient scope — must close before delete client
    HTTPClient https;
    String url = String(SUPABASE_URL) + "/rest/v1/user_info?user_id=eq." +
                 authenticatedUserId + "&select=age&limit=1";

    if (https.begin(*client, url)) {
      https.addHeader("apikey", SUPABASE_ANON_KEY);
      https.addHeader("Authorization", String("Bearer ") + supabaseAccessToken);

      int httpCode = https.GET();

      if (httpCode == 200) {
        String response = https.getString();
        JsonDocument doc;
        DeserializationError error = deserializeJson(doc, response);

        if (!error && doc.size() > 0 && doc[0]["age"].is<int>()) {
          int fetchedAge = doc[0]["age"].as<int>();
          if (fetchedAge > 0 && fetchedAge < 150) {
            userAge = (uint8_t)fetchedAge;
            Serial.printf("[DB] User age fetched: %u\n", userAge);
            success = true;
          } else {
            Serial.printf("[WARN] Invalid age value %d — defaulting to 35\n", fetchedAge);
            userAge = 35;
          }
        } else {
          Serial.println("[WARN] Age field missing from user_info — defaulting to 35");
          userAge = 35;
        }
      } else {
        Serial.printf("[WARN] fetchUserAge: HTTP %d — defaulting to 35\n", httpCode);
        userAge = 35;
      }

      https.end();
    } else {
      userAge = 35;
    }
  }  // https destroyed here — before delete client

  delete client;
  return success;
}
