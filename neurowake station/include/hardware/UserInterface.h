/*
 * Neurowake Station - User Interface
 *
 * Consolidated hardware module: LED, Buttons, Display, Audio.
 *
 * Public API:
 *   UI_Init()    – initialise all four hardware peripherals.
 *   UI_Update()  – non-blocking update tick (call every loop iteration).
 */

#ifndef USER_INTERFACE_H
#define USER_INTERFACE_H

// Initialise LED, buttons, OLED display, and I2S audio amplifier.
void UI_Init();

// Handle non-blocking LED blink, button debounce, display timeout, and
// audio streaming.  Must be called from loop() on every iteration.
void UI_Update();

#endif // USER_INTERFACE_H
