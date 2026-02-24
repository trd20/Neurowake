/*
 * Neurowake Station - Configuration
 *
 * Centralised constants and global state.
 */

#ifndef CONFIG_H
#define CONFIG_H

#include <Arduino.h>

// ==================== NTP CONFIGURATION ====================
extern const char* NTP_SERVER;
extern const char* TIMEZONE;

// ==================== SUPABASE CONFIGURATION ====================
extern const char* SUPABASE_URL;
extern const char* SUPABASE_ANON_KEY;

extern String supabaseAccessToken;
extern String supabaseRefreshToken;
extern String authenticatedUserId;

// ==================== BLE BEACON CONFIGURATION ====================
// (Provisioning now handled via captive portal – only beacon UUIDs remain)
#define BLE_DEVICE_NAME          "Neurowake-Station"
#define SERVICE_UUID             "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define BEACON_DATA_CHAR_UUID    "beb5483e-36e1-4688-b7f5-ea07361b26a8"
#define BEACON_COMMAND_CHAR_UUID "d8f3c8a1-1fb5-459e-8fcc-c5c9c331914b"

// ==================== HARDWARE CONFIGURATION ====================
constexpr int ledPin            = 9;
constexpr int Button_1_Pin      = 8;
constexpr int Button_2_Pin      = 7;
constexpr int MAX98357A_LRC_Pin  = 2;
constexpr int MAX98357A_BCLK_Pin = 3;
constexpr int MAX98357A_DIN_Pin  = 4;
constexpr uint8_t Oled_SDA_Pin      = 5;
constexpr uint8_t Oled_SCL_Pin      = 6;
constexpr uint8_t Oled_I2C_Address  = 0x3C;

// ==================== SYSTEM MODE ====================
enum SystemMode {
  MODE_BOOTING,
  MODE_PROVISIONING,
  MODE_SEARCHING_BEACON,
  MODE_TRACKING_SLEEP
};

extern volatile SystemMode currentMode;

// ==================== CONNECTION STATE ====================
extern bool isWiFiConnected;
extern bool isSupabaseAuthenticated;
extern bool isBeaconConnected;
extern bool isBeaconScanning;

#endif // CONFIG_H
