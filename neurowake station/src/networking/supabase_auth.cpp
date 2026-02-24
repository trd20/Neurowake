#include "networking/supabase_auth.h"
#include "core/config.h"
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

// ============================================================================
// SESSION AUTHENTICATION
// ============================================================================

// Verify Supabase session by validating access token
bool authenticateWithSession() {
  Serial.println("[Supabase] Validating session...");

  if (supabaseAccessToken.length() == 0) {
    Serial.println("[Supabase] No access token – skipping auth.");
    return false;
  }
  
  WiFiClientSecure *client = new WiFiClientSecure;
  if (!client) {
    Serial.println("[Supabase] Client creation failed.");
    return false;
  }
  
  client->setInsecure();
  bool authSuccess = false;
  
  {
    HTTPClient https;
    String userUrl = String(SUPABASE_URL) + "/auth/v1/user";
    
    if (https.begin(*client, userUrl)) {
      // Set auth headers with access token
      https.addHeader("apikey", SUPABASE_ANON_KEY);
      https.addHeader("Authorization", String("Bearer ") + supabaseAccessToken);
      https.addHeader("Content-Type", "application/json");
      
      int httpCode = https.GET();
      
      if (httpCode == HTTP_CODE_OK || httpCode == 200) {
        String payload = https.getString();
        JsonDocument responseDoc;
        
        if (!deserializeJson(responseDoc, payload) && responseDoc.containsKey("id")) {
          authenticatedUserId = responseDoc["id"].as<String>();
          isSupabaseAuthenticated = true;
          authSuccess = true;
          Serial.printf("[Supabase] Auth OK – user: %s\n", authenticatedUserId.c_str());
        } else {
          Serial.println("[Supabase] Auth failed – invalid user data.");
        }
      } else {
        isSupabaseAuthenticated = false;
        supabaseAccessToken = "";

        String errorPayload = https.getString();
        JsonDocument errorDoc;
        String errorMsg = "Authentication failed";
        if (!deserializeJson(errorDoc, errorPayload)) {
          if (errorDoc.containsKey("message"))     errorMsg = errorDoc["message"].as<String>();
          else if (errorDoc.containsKey("msg"))    errorMsg = errorDoc["msg"].as<String>();
        }
        Serial.printf("[Supabase] Auth failed: %s\n", errorMsg.c_str());
      }
      https.end();
    } else {
      Serial.println("[Supabase] Connection failed.");
    }
  }
  
  delete client;

  if (authSuccess) {
    Serial.println("[Supabase] Authentication successful.");
  }
  return authSuccess;
}

// ============================================================================
// TOKEN REFRESH
// ============================================================================

// Refresh expired access token using refresh token
bool refreshAccessToken() {
  if (supabaseRefreshToken.length() == 0) return false;
  
  WiFiClientSecure *client = new WiFiClientSecure;
  if (!client) return false;
  
  client->setInsecure();
  bool success = false;
  
  {
    HTTPClient https;
    String refreshUrl = String(SUPABASE_URL) + "/auth/v1/token?grant_type=refresh_token";
    
    if (https.begin(*client, refreshUrl)) {
      https.addHeader("apikey", SUPABASE_ANON_KEY);
      https.addHeader("Content-Type", "application/json");
      
      JsonDocument requestDoc;
      requestDoc["refresh_token"] = supabaseRefreshToken;
      String requestBody;
      serializeJson(requestDoc, requestBody);
      
      int httpCode = https.POST(requestBody);
      
      if (httpCode == HTTP_CODE_OK || httpCode == 200) {
        String payload = https.getString();
        JsonDocument responseDoc;
        
        if (!deserializeJson(responseDoc, payload) && responseDoc.containsKey("access_token")) {
          supabaseAccessToken = responseDoc["access_token"].as<String>();
          if (responseDoc.containsKey("refresh_token")) {
            supabaseRefreshToken = responseDoc["refresh_token"].as<String>();
          }
          success = true;
        }
      }
      https.end();
    }
  }
  
  delete client;

  if (!success) {
    supabaseAccessToken = "";
  }

  return success;
}

// ============================================================================
// DATABASE VERIFICATION
// ============================================================================

// Test database connection by querying user's sleep data
void testDatabaseConnection() {
  WiFiClientSecure *client = new (std::nothrow) WiFiClientSecure;
  
  if (!client) {
    Serial.println("[Supabase] DB test skipped – client alloc failed.");
    return;
  }
  
  client->setInsecure();
  
  {
    HTTPClient https;
    String url = String(SUPABASE_URL) + "/rest/v1/sleep_data?select=created_at&user_id=eq." + authenticatedUserId + "&limit=3";
    
    if (https.begin(*client, url)) {
      https.addHeader("apikey", SUPABASE_ANON_KEY);
      https.addHeader("Authorization", String("Bearer ") + supabaseAccessToken);
      https.addHeader("Content-Type", "application/json");
      
      https.GET();  // Test query, result doesn't affect provisioning
      https.end();
    }
  }
  
  delete client;
  Serial.println("[Supabase] DB connection test complete.");
}
