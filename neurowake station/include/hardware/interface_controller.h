/*
 * Neurowake Station - Interface Controller
 *
 * Unified interface subsystem consolidating LED, button, display, and audio
 * management into a single module.  Each subsystem retains its own init and
 * update functions; this header is the single include point for all hardware
 * interface concerns.
 */

#ifndef INTERFACE_CONTROLLER_H
#define INTERFACE_CONTROLLER_H

#include <Arduino.h>

// --------------------------------------------------------------------------------
// LED subsystem
// Drives a single-color LED with state-dependent blink patterns.
// --------------------------------------------------------------------------------

// Configure the LED pin and set it to the inactive state.
void initLED();

// Evaluate the current ProvisioningState and update the LED accordingly.
// Must be called every iteration of the main loop.
void updateLEDState();

// --------------------------------------------------------------------------------
// Button subsystem
// Debounced polling of the two user buttons.
// Sets the shared flags button1Pressed / button2Pressed consumed by the main loop.
// --------------------------------------------------------------------------------

// Debounce duration in milliseconds.
#define BUTTON_DEBOUNCE_DELAY 200

// Configure button pins with internal pull-up resistors.
void initButtons();

// Poll both buttons and set the shared pressed flags when a valid press is detected.
void checkButtons();

// --------------------------------------------------------------------------------
// Display subsystem
// Drives the SH1107 128×128 OLED over I2C.
// --------------------------------------------------------------------------------

// Initialise I2C, scan the bus, and bring up the display.
void initDisplay();

// Non-blocking update loop: handles automatic reversion of temporary messages.
// Must be called every iteration of the main loop.
void updateDisplayLoop();

// Briefly display a button-pressed notification for the given button number.
void showButtonMessage(int buttonNumber);

// Update the OLED with the current sleep-stage classification and session
// metrics.  Called once per processed epoch (every ~30 s) by sleep_detector.
// Parameters:
//   stageName   — human-readable stage string from getSleepStageName()
//   efficiency  — sleep efficiency 0–100 %
//   durationSec — total accumulated sleep-session duration in seconds
//   epochCount  — number of 30-second epochs classified so far
void showSleepStatus(const char* stageName, float efficiency,
                     uint32_t durationSec, uint32_t epochCount);

// Display a two-line provisioning progress message.  Used at each major
// provisioning step so the OLED gives the user real-time feedback without
// requiring a serial console.
//   statusLine — short action label shown at textSize(2), e.g. "WiFi OK"
//   detailLine — supporting detail at textSize(1), may be nullptr or ""
void showProvisioningStatus(const char* statusLine, const char* detailLine);

// --------------------------------------------------------------------------------
// Audio subsystem
// I2S alarm driver using the MAX98357A amplifier and ESP8266Audio RTTTL generator.
// --------------------------------------------------------------------------------

// Initialise the I2S output and configure the MAX98357A pin assignments.
void initAudio();

// Begin alarm playback.  No-op if the alarm is already playing.
void playAlarm();

// Halt alarm playback and release audio resources.
void stopAlarm();

// Non-blocking audio pump — must be called every iteration of the main loop
// while playback is active.
void updateAudioLoop();

#endif // INTERFACE_CONTROLLER_H
