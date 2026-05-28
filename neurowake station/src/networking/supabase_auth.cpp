/*
 * Neurowake Station - Supabase Authentication
 *
 * Validates the Supabase session JWT provisioned by the mobile app,
 * refreshes the access token when it expires, and persists the session
 * to NVS so subsequent boots skip provisioning.
 *
 * Call ensureValidToken() before every HTTPS call to guarantee a fresh
 * access token.  The function is cheap when the token is still valid
 * (one GET to /auth/v1/user) and transparent when a refresh is needed.
 */

#include "networking/supabase_auth.h"
#include "core/config.h"
#include "communication/ble_server.h"
#include "hardware/interface_controller.h"
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

// Track the last successful validation so we avoid hitting the
// Supabase endpoint on every single call to ensureValidToken().
static unsigned long lastTokenCheckMs = 0;
static const unsigned long TOKEN_CHECK_INTERVAL_MS = 300000;  // 5 minutes

// --------------------------------------------------------------------------------
// Internal Helpers
// --------------------------------------------------------------------------------

// Perform a single GET /auth/v1/user to verify the access token.
// Returns true if the token is valid and the user ID is populated.
static bool validateAccessToken() {
  if (supabaseAccessToken.length() == 0) return false;

  WiFiClientSecure *client = new (std::nothrow) WiFiClientSecure;
  if (!client) return false;

  client->setInsecure();
  bool valid = false;

  {
    HTTPClient https;
    String url = String(SUPABASE_URL) + "/auth/v1/user";

    if (https.begin(*client, url)) {
      https.addHeader("apikey", SUPABASE_ANON_KEY);
      https.addHeader("Authorization", String("Bearer ") + supabaseAccessToken);
      https.addHeader("Content-Type", "application/json");

      int code = https.GET();

      if (code == 200) {
        String payload = https.getString();
        JsonDocument doc;

        if (!deserializeJson(doc, payload) && doc["id"].is<const char*>()) {
          authenticatedUserId = doc["id"].as<String>();
          valid = true;
        }
      }
      https.end();
    }
  }

  delete client;
  return valid;
}

// --------------------------------------------------------------------------------
// Session Authentication
// --------------------------------------------------------------------------------

void authenticateWithSession() {
  sendStatusViaBLE(STATUS_AUTHENTICATING, "Validating session");
  currentState = STATE_AUTHENTICATING;

  if (supabaseAccessToken.length() == 0) {
    sendStatusViaBLE(STATUS_AUTH_FAILED, "No access token");
    currentState = STATE_WAITING_SESSION;
    return;
  }

  Serial.println("[AUTH] Validating access token...");

  bool valid = validateAccessToken();

  if (!valid && supabaseRefreshToken.length() > 0) {
    Serial.println("[AUTH] Token invalid — attempting refresh...");
    if (refreshAccessToken()) {
      valid = validateAccessToken();
    }
  }

  if (valid) {
    isSupabaseAuthenticated = true;
    lastTokenCheckMs = millis();
    currentState = STATE_COMPLETE;

    Serial.printf("[AUTH] Authenticated as user %s\n", authenticatedUserId.c_str());
    showProvisioningStatus("Auth OK", "Starting Beacon");
    delay(100);
    sendStatusViaBLE(STATUS_AUTH_SUCCESS, "Authentication successful");
    shouldTestDatabase = true;
  } else {
    isSupabaseAuthenticated = false;
    currentState = STATE_WAITING_SESSION;
    sendStatusViaBLE(STATUS_AUTH_FAILED, "Invalid or expired session");
    Serial.println("[AUTH] Authentication failed");
  }
}

// --------------------------------------------------------------------------------
// Token Refresh
// --------------------------------------------------------------------------------

bool refreshAccessToken() {
  if (supabaseRefreshToken.length() == 0) {
    Serial.println("[AUTH] No refresh token available");
    return false;
  }

  Serial.println("[AUTH] Refreshing access token...");

  WiFiClientSecure *client = new (std::nothrow) WiFiClientSecure;
  if (!client) return false;

  client->setInsecure();
  bool success = false;

  {
    HTTPClient https;
    String url = String(SUPABASE_URL) + "/auth/v1/token?grant_type=refresh_token";

    if (https.begin(*client, url)) {
      https.addHeader("apikey", SUPABASE_ANON_KEY);
      https.addHeader("Content-Type", "application/json");

      char body[256];
      snprintf(body, sizeof(body),
               "{\"refresh_token\":\"%s\"}", supabaseRefreshToken.c_str());

      int code = https.POST(body);

      if (code == 200) {
        String payload = https.getString();
        JsonDocument doc;

        if (!deserializeJson(doc, payload) && doc["access_token"].is<const char*>()) {
          supabaseAccessToken = doc["access_token"].as<String>();

          if (doc["refresh_token"].is<const char*>()) {
            supabaseRefreshToken = doc["refresh_token"].as<String>();
          }

          lastTokenCheckMs = millis();
          success = true;
          Serial.println("[AUTH] Token refreshed successfully");
        }
      } else {
        Serial.printf("[AUTH] Refresh failed with HTTP %d\n", code);
      }
      https.end();
    }
  }

  delete client;
  return success;
}

// --------------------------------------------------------------------------------
// Ensure Valid Token
// --------------------------------------------------------------------------------

bool ensureValidToken() {
  if (!isSupabaseAuthenticated) return false;

  // Skip the check if we validated recently
  if (millis() - lastTokenCheckMs < TOKEN_CHECK_INTERVAL_MS) {
    return true;
  }

  if (validateAccessToken()) {
    lastTokenCheckMs = millis();
    return true;
  }

  // Token expired — try refreshing
  if (refreshAccessToken() && validateAccessToken()) {
    lastTokenCheckMs = millis();
    return true;
  }

  // Both access and refresh tokens are invalid
  isSupabaseAuthenticated = false;
  Serial.println("[AUTH] Session expired — re-provisioning required");
  return false;
}

// --------------------------------------------------------------------------------
// Database Verification
// --------------------------------------------------------------------------------

void testDatabaseConnection() {
  Serial.println("[AUTH] Testing database connectivity...");

  WiFiClientSecure *client = new (std::nothrow) WiFiClientSecure;
  if (!client) {
    sendStatusViaBLE(STATUS_COMPLETE, "Provisioning complete");
    return;
  }

  client->setInsecure();

  {
    HTTPClient https;
    String url = String(SUPABASE_URL) + "/rest/v1/sleep_data?select=created_at&user_id=eq."
                 + authenticatedUserId + "&limit=1";

    if (https.begin(*client, url)) {
      https.addHeader("apikey", SUPABASE_ANON_KEY);
      https.addHeader("Authorization", String("Bearer ") + supabaseAccessToken);
      https.addHeader("Content-Type", "application/json");

      int code = https.GET();
      Serial.printf("[AUTH] Database test: HTTP %d\n", code);
      https.end();
    }
  }

  delete client;
}
