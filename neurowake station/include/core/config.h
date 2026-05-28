/*
 * Neurowake Station - Configuration
 *
 * Compile-time constants, pin assignments, BLE UUIDs, state machine
 * enumeration, and extern declarations for all global state shared
 * across modules.
 */

#ifndef CONFIG_H
#define CONFIG_H

#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEServer.h>

// --------------------------------------------------------------------------------
// NTP Configuration
// --------------------------------------------------------------------------------
extern const char* NTP_SERVER;
extern const char* TIMEZONE;

// --------------------------------------------------------------------------------
// Supabase Configuration
// --------------------------------------------------------------------------------
extern const char* SUPABASE_URL;
extern const char* SUPABASE_ANON_KEY;

// Global variables for authenticated session
extern String supabaseAccessToken;
extern String supabaseRefreshToken;
extern String authenticatedUserId;

// --------------------------------------------------------------------------------
// BLE Configuration
// --------------------------------------------------------------------------------
#define BLE_DEVICE_NAME "Neurowake-Station"

// BLE Service UUID (shared with Beacon)
#define SERVICE_UUID              "4fafc201-1fb5-459e-8fcc-c5c9c331914b"

// BLE Characteristic UUIDs - Provisioning (Server Mode)
#define CHAR_COMMAND_UUID         "beb5483e-36e1-4688-b7f5-ea07361b26a8"
#define CHAR_WIFI_LIST_UUID       "beb5483e-36e1-4688-b7f5-ea07361b26a9"
#define CHAR_CREDENTIALS_UUID     "beb5483e-36e1-4688-b7f5-ea07361b26aa"
#define CHAR_SESSION_UUID         "beb5483e-36e1-4688-b7f5-ea07361b26ab"
#define CHAR_STATUS_UUID          "beb5483e-36e1-4688-b7f5-ea07361b26ac"

// BLE Characteristic UUIDs - Beacon Communication (Client Mode)
#define BEACON_DATA_CHAR_UUID     "beb5483e-36e1-4688-b7f5-ea07361b26a8"
#define BEACON_COMMAND_CHAR_UUID  "d8f3c8a1-1fb5-459e-8fcc-c5c9c331914b"

// BLE Commands
#define CMD_SCAN_WIFI       "SCAN_WIFI"
#define CMD_CONNECT         "CONNECT"
#define CMD_GET_STATUS      "GET_STATUS"
#define CMD_DISCONNECT      "DISCONNECT"

// BLE Status Codes
#define STATUS_READY              "READY"
#define STATUS_SCANNING           "SCANNING"
#define STATUS_WIFI_LIST_READY    "WIFI_LIST_READY"
#define STATUS_CONNECTING_WIFI    "CONNECTING_WIFI"
#define STATUS_WIFI_CONNECTED     "WIFI_CONNECTED"
#define STATUS_WIFI_FAILED        "WIFI_FAILED"
#define STATUS_AUTHENTICATING     "AUTHENTICATING"
#define STATUS_AUTH_SUCCESS       "AUTH_SUCCESS"
#define STATUS_AUTH_FAILED        "AUTH_FAILED"
#define STATUS_COMPLETE           "COMPLETE"
#define STATUS_ERROR              "ERROR"

// --------------------------------------------------------------------------------
// Hardware Pin Assignments
// --------------------------------------------------------------------------------
// LED Configuration
constexpr int ledPin = 9;

// Button Configuration
constexpr int Button_1_Pin = 8;
constexpr int Button_2_Pin = 7;

// MAX98357A Amplifier Configuration
constexpr int MAX98357A_LRC_Pin  = 2; // Left Right Clock
constexpr int MAX98357A_BCLK_Pin = 3; // Bit Clock
constexpr int MAX98357A_DIN_Pin  = 4; // Data Input

// OLED Display Configuration (SH1107 128x128)
constexpr uint8_t Oled_SDA_Pin = 5;
constexpr uint8_t Oled_SCL_Pin = 6;
constexpr uint8_t Oled_I2C_Address = 0x3C;

// --------------------------------------------------------------------------------
// State Machine
// --------------------------------------------------------------------------------
enum ProvisioningState {
  STATE_IDLE,
  STATE_BLE_ADVERTISING,
  STATE_BLE_CONNECTED,
  STATE_SCANNING_WIFI,
  STATE_WAITING_CREDENTIALS,
  STATE_CONNECTING_WIFI,
  STATE_WAITING_SESSION,
  STATE_AUTHENTICATING,
  STATE_COMPLETE,
  STATE_ERROR,
  // Beacon communication states
  STATE_SCANNING_BEACON,
  STATE_CONNECTING_BEACON,
  STATE_DISCOVERING_SERVICES,
  STATE_RECEIVING_DATA,
  STATE_PROCESSING_DATA,
  STATE_SENDING_COMMAND,
  STATE_OPERATIONAL
};

extern ProvisioningState currentState;

// --------------------------------------------------------------------------------
// Connection State
// --------------------------------------------------------------------------------
extern bool isWiFiConnected;
extern bool isBLEConnected;
extern bool isSupabaseAuthenticated;
extern bool isBeaconConnected;

// --------------------------------------------------------------------------------
// Async Operation Flags
// --------------------------------------------------------------------------------
extern bool shouldScanWiFi;
extern bool shouldConnectWiFi;
extern bool shouldAuthenticate;
extern bool shouldTestDatabase;
extern bool wifiCredentialsReceived;
extern bool sessionReceived;

// --------------------------------------------------------------------------------
// Button State
// --------------------------------------------------------------------------------
extern bool button1Pressed;
extern bool button2Pressed;
extern unsigned long lastButton1Press;
extern unsigned long lastButton2Press;

// --------------------------------------------------------------------------------
// Audio State
// --------------------------------------------------------------------------------
extern bool isAlarmPlaying;

// --------------------------------------------------------------------------------
// Display State
// --------------------------------------------------------------------------------
extern bool messageActive;
extern unsigned long messageStartMillis;

// --------------------------------------------------------------------------------
// BLE Debug Configuration
// --------------------------------------------------------------------------------
// Set to 1 for verbose BLE provisioning debug output.
// Set to 0 (or remove entirely) once the provisioning flow is stable.
#define NEUROWAKE_BLE_DEBUG 1

// --------------------------------------------------------------------------------
// Deferred BLE Notification Queue
// --------------------------------------------------------------------------------
// BLE callbacks execute on the BTC_TASK stack (~3 KB on ESP32-S3).
// Calling notify() inside a callback adds BLE processing frames on top
// of the callback handler frames, risking stack overflow.  These globals
// allow callbacks to *queue* a status notification that the main loop
// dispatches from a safe stack context.
extern bool pendingStatusNotification;
extern char pendingStatusCode[32];
extern char pendingStatusMessage[128];

#endif // CONFIG_H
