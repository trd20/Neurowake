/*
 * Neurowake Station - Audio Controller
 * 
 * I2S audio alarm system using MAX98357A amplifier
 */

#ifndef AUDIO_CONTROLLER_H
#define AUDIO_CONTROLLER_H

#include <Arduino.h>

// Initialize audio system
void initAudio();

// Play alarm sound
void playAlarm();

// Stop alarm sound
void stopAlarm();

// Update audio loop (non-blocking, call in main loop)
void updateAudioLoop();

#endif // AUDIO_CONTROLLER_H
