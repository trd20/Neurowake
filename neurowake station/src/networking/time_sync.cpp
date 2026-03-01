/*
 * Neurowake Station - Time Synchronisation
 *
 * Configures the ESP32 SNTP client and blocks until wall-clock time is
 * available.  Accurate local time is required for the awakening window
 * comparison in the sleep detector.
 */

#include "networking/time_sync.h"
#include "core/config.h"
#include "time.h"

// --------------------------------------------------------------------------------
// NTP Time Synchronisation
// --------------------------------------------------------------------------------

void syncTime() {
  Serial.println("[TIME] Synchronising with NTP...");

  configTzTime(TIMEZONE, NTP_SERVER, "time.nist.gov", "time.google.com");

  int retry = 0;
  const int maxRetry = 15;

  while (time(nullptr) < 1000000000 && retry < maxRetry) {
    delay(1000);
    retry++;
  }

  if (time(nullptr) >= 1000000000) {
    struct tm timeinfo;
    getLocalTime(&timeinfo);
    char buf[64];
    strftime(buf, sizeof(buf), "%Y-%m-%d %H:%M:%S %Z", &timeinfo);
    Serial.printf("[TIME] Synced — %s\n", buf);
  } else {
    Serial.println("[TIME] Sync failed — alarm timing may be inaccurate");
  }
}
