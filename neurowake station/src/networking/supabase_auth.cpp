/*
 * Neurowake Station - Supabase Authentication
 *
 * Validates the Supabase session JWT provisioned by the mobile app,
 * refreshes the access token when it expires, and provides a database
 * connectivity check after successful authentication.
 */

#include "networking/supabase_auth.h"
#include "core/config.h"
#include "communication/ble_server.h"
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

// --------------------------------------------------------------------------------
// Session Authentication
// --------------------------------------------------------------------------------

// Verify Supabase session by validating access token
void authenticateWithSession() {
  sendStatusViaBLE(STATUS_AUTHENTICATING, "Validating session");
  currentState = STATE_AUTHENTICATING;
  
  if (supabaseAccessToken.length() == 0) {
    sendStatusViaBLE(STATUS_AUTH_FAILED, "No access token");
    currentState = STATE_WAITING_SESSION;
    return;
  }
  
  WiFiClientSecure *client = new WiFiClientSecure;
  if (!client) {
    sendStatusViaBLE(STATUS_AUTH_FAILED, "Client creation failed");
    return;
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
          currentState = STATE_COMPLETE;
          authSuccess = true;
        } else {
          sendStatusViaBLE(STATUS_AUTH_FAILED, "Invalid user data");
        }
      } else {
        isSupabaseAuthenticated = false;
        currentState = STATE_WAITING_SESSION;
        
        // Parse error message if available
        String errorPayload = https.getString();
        JsonDocument errorDoc;
        String errorMsg = "Authentication failed";
        if (!deserializeJson(errorDoc, errorPayload)) {
          if (errorDoc.containsKey("message")) {
            errorMsg = errorDoc["message"].as<String>();
          } else if (errorDoc.containsKey("msg")) {
            errorMsg = errorDoc["msg"].as<String>();
          }
        }
        sendStatusViaBLE(STATUS_AUTH_FAILED, errorMsg.c_str());
      }
      https.end();
    } else {
      sendStatusViaBLE(STATUS_AUTH_FAILED, "Connection failed");
    }
  }
  
  delete client;
  
  if (authSuccess) {
    delay(100);
    sendStatusViaBLE(STATUS_AUTH_SUCCESS, "Authentication successful");
    shouldTestDatabase = true;
  }
}

// --------------------------------------------------------------------------------
// Token Refresh
// --------------------------------------------------------------------------------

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
  return success;
}

// --------------------------------------------------------------------------------
// Database Verification
// --------------------------------------------------------------------------------

// Test database connection by querying user's sleep data
void testDatabaseConnection() {
  WiFiClientSecure *client = new (std::nothrow) WiFiClientSecure;
  
  if (!client) {
    delay(50);
    sendStatusViaBLE(STATUS_COMPLETE, "Provisioning complete");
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
  delay(1000);
  sendStatusViaBLE(STATUS_COMPLETE, "Provisioning complete");
}
