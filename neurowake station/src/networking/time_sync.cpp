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

// Synchronize system time with NTP servers (non-critical operation)
void syncTime() {
  // Configure timezone and NTP servers
  configTzTime(TIMEZONE, NTP_SERVER, "time.nist.gov", "time.google.com");
  
  // Wait for time sync with 10 second timeout
  int retry = 0;
  const int maxRetry = 10;
  
  while (time(nullptr) < 1000000000 && retry < maxRetry) {
    delay(1000);
    retry++;
  }
}
