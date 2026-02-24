/*
 * Neurowake Station - WiFi Manager
 *
 * Uses the WiFiManager captive portal library to handle provisioning.
 * The portal also collects the Supabase token from the user so no BLE
 * server is required.
 */

#include "networking/wifi_manager.h"
#include "core/config.h"
#include <WiFi.h>
#include <WiFiManager.h>

// Supabase token field presented in the captive portal
static WiFiManagerParameter tokenParam(
    "supabase_token",       // HTML input id
    "Supabase Token",       // Label shown in the portal
    "",                     // Default value (empty – user must fill it in)
    512                     // Max length
);

// Called by the WiFiManager library if no saved credentials are found and
// the access point / portal is launched.
static void onPortalStarted(WiFiManager* wm) {
  Serial.println("[WiFiManager] Captive portal started.");
  Serial.println("[WiFiManager] Connect to 'Neurowake-Setup' and open 192.168.4.1");
}

/*
 * setupNetwork()
 *
 * Blocking call.  Returns only when:
 *   1. WiFi is connected.
 *   2. A Supabase token has been entered in the portal (if provisioning
 *      was required).
 */
void setupNetwork() {
  Serial.println("[WiFiManager] Starting network setup...");

  WiFiManager wm;

  // Suppress debug output from the library itself
  wm.setDebugOutput(false);

  // Add the custom Supabase-token parameter to the portal page
  wm.addParameter(&tokenParam);

  // Notify us when the portal starts (helpful for Serial debugging)
  wm.setAPCallback(onPortalStarted);

  // Portal page title
  wm.setTitle("Neurowake Setup");

  // autoConnect blocks here until WiFi is established.
  // If saved credentials work it connects immediately (portal never appears).
  // If not, it creates the "Neurowake-Setup" AP and serves the portal.
  bool connected = wm.autoConnect("Neurowake-Setup");

  if (!connected) {
    // autoConnect should not return false under normal circumstances
    // (it retries indefinitely), but handle it defensively.
    Serial.println("[WiFiManager] autoConnect failed – restarting.");
    delay(3000);
    ESP.restart();
  }

  // WiFi is now connected
  isWiFiConnected = true;
  Serial.print("[WiFiManager] Connected to WiFi. IP: ");
  Serial.println(WiFi.localIP());

  // Retrieve the Supabase token entered in the portal
  String token = String(tokenParam.getValue());
  token.trim();

  if (token.length() > 0) {
    supabaseAccessToken = token;
    Serial.println("[WiFiManager] Supabase token stored.");
  } else {
    Serial.println("[WiFiManager] No Supabase token entered – token left empty.");
  }
}
