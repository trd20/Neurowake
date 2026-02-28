/*
 * Neurowake Station - Sleep Database
 *
 * All Supabase HTTPS interactions for the sleep subsystem: fetching the
 * latest night record, posting a sleep_data stage transition, and
 * patching final metrics onto the nights row.  Each operation is a
 * discrete, self-contained function.
 *
 * This module does not cache or duplicate state owned by other modules.
 * Night-record fields are written into the AwakeningWindow and
 * currentNightId globals owned by awakening_manager and sleep_metrics
 * respectively.
 */

#ifndef SLEEP_DATABASE_H
#define SLEEP_DATABASE_H

#include <Arduino.h>
#include "processing/sleep_detector.h"

// --------------------------------------------------------------------------------
// Functions
// --------------------------------------------------------------------------------

/**
 * Fetch the latest night record from Supabase for the authenticated
 * user and populate the awakening window and night ID.
 *
 * Issues a GET request to the `nights` table, ordered by `Go_to_sleep`
 * descending, limited to one row.  On success, parses `Max_wake_up`
 * and `Awakening_window` to compute the window start/end times and
 * stores the `night_id` in the global `currentNightId`.
 *
 * @return  true if the night record was fetched and parsed successfully;
 *          false on authentication failure, network error, or missing data.
 *
 * Side effects:
 *   - Mutates global `currentNightId` (sleep_metrics).
 *   - Mutates global `awakeningWindow` (awakening_manager).
 *   - Allocates and frees a WiFiClientSecure on the heap.
 */
bool fetchCurrentNightData();

/**
 * Post a stage transition row to the `sleep_data` table.
 *
 * Sends the authenticated user's ID, the numeric stage value, and the
 * current night ID as a JSON payload.  Only stage *changes* should be
 * logged — this function does not enforce that policy; the caller is
 * responsible for checking before invoking.
 *
 * @param stage  The new sleep stage to record.  The integer encoding
 *               (0 = Awake, 1 = Light, 2 = Deep, 3 = REM) matches the
 *               SleepStage enum.
 *
 * Side effects:
 *   - Performs an HTTPS POST (blocking).
 *   - Allocates and frees a WiFiClientSecure on the heap.
 *   - Prints an error to Serial on non-2xx responses.
 */
void sendSleepStageToSupabase(SleepStage stage);

/**
 * Patch the final sleep metrics onto the current night's row.
 *
 * Reads all metric accumulators from sleep_metrics globals and writes
 * them to the `nights` table via an HTTPS PATCH.  Called once when the
 * smart alarm triggers.
 *
 * Metrics written (with unit conversions):
 *   - sleep_efficiency  (integer percentage)
 *   - total_duration    (minutes, float)
 *   - deep_sleep        (hours, float)
 *   - rem_sleep         (hours, float)
 *   - light_sleep       (hours, float)
 *   - sleep_onset       (hours, float)
 *   - rem_latency       (hours, float)
 *
 * Side effects:
 *   - Performs an HTTPS PATCH (blocking).
 *   - Allocates and frees a WiFiClientSecure on the heap.
 */
void updateNightMetrics();

/**
 * Fetch the user's age from the Supabase user_info table.
 *
 * Issues a GET request filtered by the authenticated user ID, parses
 * the age field, and stores it in the global userAge variable
 * (awakening_manager).  Falls back to 35 on any failure.
 *
 * @return  true if the age was fetched successfully; false on error
 *          (userAge is set to 35 in either case).
 */
bool fetchUserAge();

#endif // SLEEP_DATABASE_H
