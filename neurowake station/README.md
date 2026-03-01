# Neurowake Station — Firmware Reference

> **Platform:** Seeed Studio XIAO ESP32-S3  
> **Framework:** Arduino (PlatformIO)  
> **Role:** Sleep classification hub — BLE client, WiFi-connected edge node, smart alarm controller

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Hardware Platform](#2-hardware-platform)
3. [Architecture](#3-architecture)
4. [Firmware Phases](#4-firmware-phases)
5. [Module Reference](#5-module-reference)
6. [Sleep Classification Pipeline](#6-sleep-classification-pipeline)
7. [Smart Alarm Engine](#7-smart-alarm-engine)
8. [BLE Communication Layer](#8-ble-communication-layer)
9. [WiFi and Cloud Integration](#9-wifi-and-cloud-integration)
10. [Hardware Interface Subsystem](#10-hardware-interface-subsystem)
11. [Memory and Stack Architecture](#11-memory-and-stack-architecture)
12. [State Machine](#12-state-machine)
13. [Configuration Reference](#13-configuration-reference)
14. [Build and Flash](#14-build-and-flash)
15. [Related Documentation](#15-related-documentation)

---

## 1. System Overview

The Neurowake Station is the central intelligence node of the Neurowake sleep monitoring system. It sits physically near the user's sleeping environment and operates across two sequential phases each night: first establishing a provisioned identity (WiFi credentials, Supabase session), then switching the BLE radio from provisioning server to a GATT central client that connects to the [Neurowake Beacon](../neurowake%20beacon/README.md) and classifies sleep in real time.

The Station's primary responsibility is to receive raw electrooculography (EOG) epochs from the Beacon over BLE, classify each 30-second window into one of four AASM sleep stages using an on-device XGBoost model, evaluate whether to trigger the smart alarm using a five-step medical decision engine, and persist all session metrics to the [Supabase cloud database](../database/README.md).

```mermaid
graph TD
    subgraph Physical["Physical Environment"]
        Beacon["Neurowake Beacon\nnRF52840 — EOG acquisition"]
        Station["Neurowake Station\nESP32-S3 — Classification hub"]
    end

    subgraph Cloud["Supabase Cloud"]
        DB[("PostgreSQL\nnights · sleep_data\nuser_info")]
    end

    subgraph App["Mobile Application"]
        AppUI["React Native App\nSchedule · Dashboard · History"]
    end

    Beacon -- "BLE GATT\n1500-sample EOG epochs\nevery ~33 s" --> Station
    Station -- "HTTPS REST\nStage transitions\nFinal metrics" --> DB
    AppUI -- "HTTPS REST\nSleep schedule\nHypnogram read" --> DB
    AppUI -- "BLE provisioning\nWiFi credentials\nSupabase JWT" --> Station
```

### Component Responsibilities at a Glance

| Component | Sense | Classify | Decide | Store | Display |
|---|---|---|---|---|---|
| **Beacon** | ✅ EOG at 50 Hz | — | — | — | — |
| **Station** | — | ✅ XGBoost (4-class) | ✅ Alarm engine | ✅ Supabase | ✅ OLED |
| **App** | — | — | ✅ Schedule | ✅ Supabase | ✅ Dashboard |

---

## 2. Hardware Platform

The Station firmware targets the **Seeed Studio XIAO ESP32-S3 (Plus variant)**. The ESP32-S3 is a dual-core Xtensa LX7 microcontroller integrating a 2.4 GHz radio capable of simultaneous BLE and WiFi operation through an ESP-IDF coexistence scheduler.

### Pin Assignments

| Peripheral | Signal | GPIO |
|---|---|---|
| Status LED | Output | 9 |
| Button 1 (user input) | Input (pull-up) | 8 |
| Button 2 (alarm dismiss) | Input (pull-up) | 7 |
| MAX98357A — LRC | I²S Left-Right Clock | 2 |
| MAX98357A — BCLK | I²S Bit Clock | 3 |
| MAX98357A — DIN | I²S Data | 4 |
| SH1107 OLED — SDA | I²C Data | 5 |
| SH1107 OLED — SCL | I²C Clock | 6 |

### Key Hardware Constraints

The ESP32-S3 shares a single 2.4 GHz RF front-end between BLE and WiFi. During provisioning, both radios operate concurrently under ESP-IDF coexistence in modem-sleep mode. A known hardware limitation of the Seeed XIAO ESP32-S3 causes AUTH_EXPIRE failures during WPA2 authentication at the default TX power of 19.5 dBm; the firmware mitigates this by setting `WIFI_POWER_8_5dBm` immediately after `WiFi.begin()`. Full BLE stack teardown is also required before the initial WiFi connection in some configurations; the firmware handles this with `deinit(false)` to preserve the BT memory pool for subsequent reinitialisation.

---

## 3. Architecture

The firmware is structured as a collection of loosely coupled modules, each owning a specific domain of responsibility. No module contains logic that belongs to another — classification does not interact with the database directly, the alarm engine does not drive hardware, and the BLE server does not perform WiFi operations.

```mermaid
graph LR
    subgraph main["main.cpp — Orchestrator"]
        Loop["loop()"]
    end

    subgraph comm["Communication"]
        BLEServer["ble_server.cpp\nProvisioning GATT peripheral"]
        BLEClient["ble_client.cpp\nBeacon GATT central"]
    end

    subgraph net["Networking"]
        WiFiMgr["wifi_manager.cpp\nAsync scan & connect"]
        SupaAuth["supabase_auth.cpp\nJWT session management"]
        TimeSync["time_sync.cpp\nNTP synchronisation"]
    end

    subgraph proc["Processing"]
        Detector["sleep_detector.cpp\nEpoch orchestrator"]
        Classifier["sleep_stage_classifier.cpp\nXGBoost inference"]
        FeatExt["feature_extraction.c\n31-feature C library"]
        AwkMgr["awakening_manager.cpp\n5-step alarm engine"]
        Metrics["sleep_metrics.cpp\nRuntime accumulators"]
        SleepDB["sleep_database.cpp\nSupabase HTTPS calls"]
    end

    subgraph hw["Hardware Interface"]
        IntCtrl["interface_controller.cpp\nLED · Buttons · OLED · Audio"]
    end

    subgraph cfg["Core"]
        Config["config.h\nGlobal state & constants"]
    end

    Loop --> BLEServer
    Loop --> BLEClient
    Loop --> WiFiMgr
    Loop --> Detector
    Loop --> IntCtrl
    Detector --> Classifier
    Classifier --> FeatExt
    Detector --> AwkMgr
    Detector --> Metrics
    Detector --> SleepDB
    SupaAuth --> SleepDB
    BLEServer --> WiFiMgr
    BLEClient --> Detector
    Config -.-> proc
    Config -.-> comm
    Config -.-> net
```

### Directory Structure

```
neurowake station/
├── platformio.ini
├── include/
│   ├── core/
│   │   └── config.h               # Global constants, enums, extern declarations
│   ├── communication/
│   │   ├── ble_server.h           # Provisioning GATT peripheral API
│   │   └── ble_client.h           # Beacon GATT central API
│   ├── networking/
│   │   ├── wifi_manager.h         # Async WiFi scan/connect
│   │   ├── supabase_auth.h        # JWT session management
│   │   └── time_sync.h            # NTP synchronisation
│   ├── hardware/
│   │   └── interface_controller.h # LED, button, OLED, audio
│   └── processing/
│       ├── sleep_detector.h       # Epoch pipeline public API
│       ├── sleep_stage_classifier.h
│       ├── feature_extraction.h   # C library interface
│       ├── awakening_manager.h    # Smart alarm engine
│       ├── sleep_metrics.h        # Per-night accumulators
│       └── sleep_database.h       # Supabase HTTPS calls
└── src/
    ├── main.cpp
    ├── communication/
    │   ├── ble_server.cpp
    │   └── ble_client.cpp
    ├── networking/
    │   ├── wifi_manager.cpp
    │   ├── supabase_auth.cpp
    │   └── time_sync.cpp
    ├── hardware/
    │   ├── interface_controller.cpp
    │   └── i2c_slave_stub.c       # ESP32-S3 link workaround
    └── processing/
        ├── sleep_detector.cpp
        ├── sleep_stage_classifier.cpp
        ├── feature_extraction.c   # 31-feature time-domain C library
        ├── awakening_manager.cpp
        ├── sleep_metrics.cpp
        └── sleep_database.cpp
```

---

## 4. Firmware Phases

Each boot progresses through two sequential phases. There is no NVM fast-path: provisioning occurs on every boot, ensuring the device always accepts fresh credentials.

```mermaid
sequenceDiagram
    participant App as Mobile App
    participant Station as Station (BLE Server)
    participant Supabase as Supabase
    participant Beacon as Neurowake Beacon

    Note over Station: PHASE 1 — Provisioning

    Station->>Station: initBLE() — start GATT peripheral
    App->>Station: BLE connect
    App->>Station: CMD_SCAN_WIFI
    Station-->>App: WiFi network list (JSON notify)
    App->>Station: WiFi credentials (SSID + password)
    App->>Station: CMD_CONNECT
    Station->>Station: requestWiFiConnect()
    Station-->>App: STATUS_WIFI_CONNECTED
    App->>Station: Supabase JWT session (access + refresh tokens)
    Station->>Supabase: GET /auth/v1/user — validate token
    Station-->>App: STATUS_AUTH_SUCCESS
    Station->>Supabase: testDatabaseConnection()

    Note over Station: PHASE 2 — Beacon Communication

    Station->>Station: transitionToBeaconMode()
    Station->>Station: BLEDevice::deinit(false) → reinit as central
    Station->>Station: syncTime() — NTP

    loop Every ~33 seconds throughout the night
        Station->>Beacon: BLE scan → connect → GATT subscribe
        Beacon-->>Station: 1500-sample EOG epoch (BLE notifications)
        Station->>Station: classifySleepStage()
        Station->>Station: shouldTriggerAlarm()
        Station->>Supabase: POST sleep_data (stage transition)
        Station->>Beacon: sendBeaconSleepCommand(duration)
    end

    Station->>Supabase: PATCH nights (final metrics)
    Station->>Station: playAlarm()
```

### Phase Transition

The transition from Phase 1 to Phase 2 is performed by `transitionToBeaconMode()` in `main.cpp`. This function:

1. Stops BLE advertising and tears down the provisioning GATT server with `BLEDevice::deinit(false)`. The `false` argument is critical — `deinit(true)` permanently releases the BT memory pool to the system heap via `esp_bt_controller_mem_release()`, preventing any subsequent `init()` call from succeeding.
2. Reinitialises the BLE stack as a GATT central (`BLEDevice::init()`) with MTU matched to the Beacon's `requestMtuExchange(247)`.
3. Calls `syncTime()` to obtain a NTP-synchronised wall clock, which is required by the awakening window comparisons in the alarm engine.
4. Transitions the state machine to `STATE_SCANNING_BEACON`.

---

## 5. Module Reference

### 5.1 `core/config.h`

The single source of truth for all compile-time constants, BLE UUIDs, hardware pin assignments, the `ProvisioningState` enum, and `extern` declarations for all global state shared across modules. Any value that two or more modules need to agree on lives here.

### 5.2 `communication/ble_server.cpp`

GATT peripheral used during Phase 1. Exposes five BLE characteristics:

| Characteristic | UUID suffix | Properties | Purpose |
|---|---|---|---|
| Command | `...26a8` | Write | Control messages from the app (`SCAN_WIFI`, `CONNECT`, etc.) |
| WiFi List | `...26a9` | Read + Notify | JSON array of scanned networks |
| Credentials | `...26aa` | Write | SSID and password JSON |
| Session | `...26ab` | Write | Supabase JWT (access token, refresh token, user ID) |
| Status | `...26ac` | Read + Notify | JSON status notifications to the app |

All BLE callbacks execute on the `BTC_TASK` stack (~3 KB on ESP32-S3). Callbacks never perform HTTPS requests, JSON parsing above minimal size, or blocking calls. Instead, they set boolean flags (`shouldScanWiFi`, `shouldAuthenticate`, etc.) that `loop()` handles from the main stack context. Status notifications are similarly deferred via `queueStatusNotification()` / `processPendingNotifications()` to prevent stack overflow.

### 5.3 `communication/ble_client.cpp`

GATT central used during Phase 2. `connectToBeacon()` is a sequential blocking function that performs: ESP whitelist clear → BLE scan → client creation → ACL connection → parameter settlement delay → GATT cache flush → service/characteristic discovery → CCCD write for notifications.

Three ESP32 / nRF52840 interoperability workarounds are applied; removing any one of them breaks the connection:

**Workaround 1 — `esp_ble_gap_clear_whitelist()`:** The nRF52840 SoftDevice sends a Service Changed INDICATION to known peers. Bluedroid acknowledges it with `WRITE_NO_RSP` (type 0x02) instead of the correct `ATT_HANDLE_VALUE_CONFIRMATION` (opcode 0x1E), which the Beacon rejects, dropping the link. Clearing the whitelist makes the Station appear as an unknown peer, preventing the indication.

**Workaround 2 — `esp_ble_gattc_cache_refresh()`:** Forces a live ATT discovery rather than using cached attribute handles from prior connections, preventing wrong-handle ATT requests on reconnection.

**Workaround 3 — Manual CCCD write:** arduino-esp32's automatic CCCD write via `registerForNotify(callback, true)` fails on Bluefruit peripherals. The CCCD is written manually via `esp_ble_gattc_write_char_descr()` using the Bluefruit convention that the CCCD handle is always `(value_handle + 1)`.

### 5.4 `networking/wifi_manager.cpp`

Fully asynchronous. `requestWiFiScan()` initiates a non-blocking scan (`WiFi.scanNetworks(true, ...)`); results are polled in `wifiLoop()` via `WiFi.scanComplete()`. `requestWiFiConnect()` calls `WiFi.begin()` and polls `WiFi.status()` in `wifiLoop()` with a 60-second timeout. The TX power is reduced to `WIFI_POWER_8_5dBm` after `WiFi.begin()` to work around the Seeed XIAO ESP32-S3 RF overdriving issue during WPA2 authentication.

### 5.5 `networking/supabase_auth.cpp`

Validates the provisioned Supabase JWT by calling `GET /auth/v1/user`. If validation returns HTTP 401, `refreshAccessToken()` attempts token renewal via `POST /auth/v1/token?grant_type=refresh_token`. `ensureValidToken()` wraps both operations with a 5-minute re-check interval, making it safe to call before every HTTPS request without rate-limiting the Supabase Auth endpoint.

### 5.6 `processing/sleep_detector.cpp`

The epoch pipeline orchestrator. `processECGData()` is the sole entry point, called from `loop()` when `epochReady` is set by the BLE notification callback. It:

1. Fetches the night record if `currentNightId == 0`.
2. Calls `classifySleepStage()` with the raw `ecgDataBuffer`.
3. Calls `updateStageDuration()` to accumulate 30 seconds into the correct counter.
4. Detects stage changes; on change, resets `stageEntryTime = millis()`, posts to Supabase, and tracks awakenings.
5. Updates latency trackers and recomputes sleep efficiency.
6. Evaluates the smart alarm via `shouldTriggerAlarm()`.
7. Sends a power-management command to the Beacon.
8. Resets `ecgBufferIndex` and updates the OLED display.

---

## 6. Sleep Classification Pipeline

Each 30-second epoch from the Beacon is processed through a deterministic pipeline:

```mermaid
flowchart TD
    A["BLE Notification Callback\nAccumulates uint16_t samples\ninto ecgDataBuffer[1500]"] -->|epochReady = true| B

    B["loop() detects epochReady\nHeap check ≥ 50 KB\nCalls processECGData()"] --> C

    C["sleep_stage_classifier.cpp\nmalloc ~12 KB double buffer\nConvert uint16_t → double"] --> D

    D["feature_extraction.c\nextractFeatures(data, 1500, features)\n31 time-domain & complexity features"] --> E

    E["xgboost_predict_class(featuresFloat)\nOn-device XGBoost inference\nReturns class 0–3"] --> F

    F{Map class to SleepStage}
    F -->|0| G[STAGE_AWAKE]
    F -->|1| H[STAGE_LIGHT_SLEEP]
    F -->|2| I[STAGE_DEEP_SLEEP]
    F -->|3| J[STAGE_REM]
    F -->|other| K[STAGE_UNKNOWN]

    G & H & I & J --> L["sleep_detector.cpp\nMetric accumulation\nStage-change detection\nDB logging"]
    K --> L
```

### 6.1 Feature Extraction

`feature_extraction.c` computes 31 time-domain and complexity features from the 1,500-sample double-precision buffer. The features are organised into five categories:

| Category | Features |
|---|---|
| **Statistical** | Mean, Median, Variance, Standard Deviation, Min, Max, Range, IQR, CV, MAD |
| **Shape & Distribution** | Skewness, Kurtosis, RSSQ, Shape Factor, Crest Factor, Impulse Factor, Margin Factor |
| **Signal Dynamics** | Zero Crossing Rate (ZRC), Slope Sign Changes (SSC), WAMP, Waveform Length |
| **Complexity & Fractal** | Katz Fractal Dimension, Log Energy Entropy, Mean TEO |
| **Specialised** | Log Detector, V-Order (v=3), V-Order (v=4), Autocorrelation (Lag 1), MAS, Mobility, Complexity |

Each feature captures a physiologically meaningful dimension of the EOG signal. Slow Rolling Eye Movements (SREMs) at 0.1–0.5 Hz, which characterise N1 onset, produce high Autocorrelation at lag-1 and low ZRC. Rapid saccadic bursts of REM sleep produce elevated ZRC and variance. The high-amplitude slow waves of N3/SWS yield low Waveform Length and distinctive kurtosis profiles. The XGBoost model was trained on Neurowake Beacon data validated against Sleep2 (NUKKUA) ground-truth polysomnography labels.

### 6.2 Memory Allocation Strategy

The type-conversion buffer (~12 KB for 1,500 `double` samples) is heap-allocated inside `classifySleepStage()` and freed immediately after `extractFeatures()` returns. Placing it on the FreeRTOS task stack would silently overflow it: the BLE stack alone consumes ~25 KB, and the ML processing arrays add ~15 KB, totalling approximately 40 KB against a stack configured to 65 KB. The heap allocation avoids this and also avoids leaving a 12 KB allocation live across the entire inference operation.

---

## 7. Smart Alarm Engine

The `shouldTriggerAlarm()` function in `awakening_manager.cpp` implements a five-step sequential decision engine. Steps are evaluated in strict order: any failing gate immediately returns `false`, and no subsequent step is reached. This architecture ensures the hard safety deadline (Step 0) can never be suppressed by downstream quality conditions.

For the complete medical justification and literature citations for every threshold and stage preference implemented here, see the [Smart Alarm Research Justification](../neurowake_alarm_justification.docx).

```mermaid
flowchart TD
    Start(["shouldTriggerAlarm(stage, deepSleepSeconds)\nCalled after every epoch classification"]) --> S0

    S0{"STEP 0\ngetMinsUntilDeadline() ≤ 0?"}
    S0 -->|Yes — hard deadline| FIRE["🔔 return true\nAlarm fires unconditionally"]
    S0 -->|No| S1

    S1{"STEP 1\nisInAwakeningWindow()?"}
    S1 -->|No — outside window| WAIT["return false\nWait for window to open"]
    S1 -->|Yes| S2

    S2{"STEP 2\ntotalSleepMin ≥ 240?\n(4-hour minimum guard)"}
    S2 -->|No — insufficient sleep| WAIT2["return false\nInsufficient total sleep"]
    S2 -->|Yes| S3

    S3{"STEP 3\ndeepPercent > 30% AND\ndeepSleepSeconds < 3600?"}
    S3 -->|Yes — SWS rebound active| WAIT3["return false\nAllow SWS rebound to complete"]
    S3 -->|No| S4

    S4["STEP 4\nminLightDur = getMinLightDuration(userAge)\nage < 30 → 3 min\n30–60 → 5 min\n> 60 → 3 min"]

    S4 --> S5

    S5{STEP 5\nStage?}

    S5 -->|LIGHT_SLEEP| LS{"timeInStage ≥ minLightDur?"}
    S5 -->|AWAKE| WK{"timeInStage ≥ 2 min?"}
    S5 -->|REM| RM{"minsLeft ≤ 10 AND\ntimeInStage ≥ 5 min?"}
    S5 -->|DEEP_SLEEP| AVOID["return false\nHard avoidance — never trigger\nexcept via Step 0"]

    LS -->|Yes| FIRE
    LS -->|No| WAIT4["return false\nConfirm light sleep duration"]
    WK -->|Yes| FIRE
    WK -->|No| WAIT5["return false\nMay be micro-awakening"]
    RM -->|Yes| FIRE
    RM -->|No| WAIT6["return false\nWait for better stage or deadline"]
```

### Stage Preference Summary

| Rank | Stage | PREF Score | Inertia Duration | Condition |
|---|---|---|---|---|
| 1 | Light Sleep (N1/N2) | 9.5 | 1–3 min | `timeInStage ≥ minLightDur` (age-adjusted) |
| 2 | Wake | 8.0 | 0 min | `timeInStage ≥ 2 min` (exclude micro-arousals) |
| 3 | REM | 5.5 | 5–15 min | `minsLeft ≤ 10` AND `timeInStage ≥ 5 min` |
| 4 | Deep Sleep (N3/SWS) | 1.5 | 20–60 min | **Never** (Step 0 only) |

### Stage Entry Timing

Step 5 requires `timeInStageMin`: the continuous duration in the current stage. This is derived from `stageEntryTime`, which is set to `millis()` on every detected stage change in `sleep_detector.cpp`. `millis()` is used rather than the NTP wall clock for three reasons: it is always available regardless of NTP status; it is monotonically increasing and cannot be affected by clock adjustments; and integer subtraction on `uint32_t` millisecond values is computationally trivial on the ESP32-S3.

---

## 8. BLE Communication Layer

The Station operates the BLE radio in two distinct modes across the firmware lifecycle, never simultaneously.

```mermaid
stateDiagram-v2
    [*] --> Peripheral : Boot — initBLE()
    
    state "Phase 1: GATT Peripheral (Provisioning)" as Peripheral {
        Advertising --> Connected : App connects
        Connected --> Advertising : App disconnects (not complete)
        Connected --> Complete : Auth success
    }

    Complete --> Transition : transitionToBeaconMode()

    state "Transition" as Transition {
        [*] --> Deinit : deinit(false)
        Deinit --> Reinit : BLEDevice::init() as central
        Reinit --> [*]
    }

    Transition --> Central : syncTime() complete

    state "Phase 2: GATT Central (Beacon)" as Central {
        Scanning --> Connecting : Beacon found
        Connecting --> Connected2 : ACL link established
        Connected2 --> Receiving : GATT subscribed
        Receiving --> Processing : epochReady = true
        Processing --> Receiving : ecgBufferIndex = 0
        Connected2 --> Scanning : Beacon disconnects
    }
```

### BLE Epoch Receive Flow

The BLE notification callback `beaconNotifyCallback()` runs on `BTC_TASK` and accumulates `uint16_t` samples from successive notification packets into `ecgDataBuffer[]`. The buffer index `ecgBufferIndex` is a `volatile uint16_t` shared between the callback and `loop()`. When `ecgBufferIndex` reaches `ECG_BUFFER_SIZE` (1,500), the callback sets `epochReady = true` without calling any allocating or blocking functions. `loop()` detects this flag, performs a heap check, and calls `processECGData()` from the main stack context where the 12 KB feature extraction buffer is safe to allocate.

---

## 9. WiFi and Cloud Integration

### 9.1 Async WiFi Architecture

All WiFi operations are non-blocking to prevent starving the BLE stack during the shared-radio provisioning phase. `wifiLoop()` is called on every `loop()` iteration and polls `WiFi.scanComplete()` or `WiFi.status()` as appropriate.

```mermaid
sequenceDiagram
    participant App
    participant BLEServer as BLE Server (callback)
    participant Flags as Shared Flags
    participant WiFiMgr as wifiLoop()
    participant Supabase

    App->>BLEServer: CMD_SCAN_WIFI
    BLEServer->>Flags: shouldScanWiFi = true
    Note over Flags: Returns from callback immediately
    
    Flags->>WiFiMgr: loop() detects flag
    WiFiMgr->>WiFiMgr: WiFi.scanNetworks(async=true)
    
    loop Until scan complete
        WiFiMgr->>WiFiMgr: WiFi.scanComplete() → RUNNING
    end
    
    WiFiMgr->>BLEServer: sendWiFiListViaBLE(json)
    App->>BLEServer: Credentials + CMD_CONNECT
    BLEServer->>Flags: shouldConnectWiFi = true
    Flags->>WiFiMgr: WiFi.begin(ssid, pass)
    WiFiMgr->>WiFiMgr: Poll WiFi.status() each loop()
    WiFiMgr->>Supabase: (after WL_CONNECTED)
    WiFiMgr->>BLEServer: sendStatusViaBLE(WIFI_CONNECTED)
```

### 9.2 Supabase Integration

The Station communicates with Supabase exclusively over HTTPS using `WiFiClientSecure` with `setInsecure()` (certificate pinning is deferred to a future firmware revision). Each database function allocates a `WiFiClientSecure` on the heap, opens an `HTTPClient` within a scoped block, performs the request, closes the `HTTPClient` before the scope ends, then frees the `WiFiClientSecure`. This destruction order is mandatory: `HTTPClient` stores a raw pointer to the `WiFiClientSecure` and calls `_client->stop()` in its destructor. Freeing the client before the `HTTPClient` destructor runs corrupts the heap free-list, causing the next `malloc()` to trigger a `LoadProhibited` exception.

| Operation | Endpoint | Trigger |
|---|---|---|
| Fetch night record | `GET /rest/v1/nights` | Boot / new night detected |
| Post stage transition | `POST /rest/v1/sleep_data` | Every stage change |
| Patch final metrics | `PATCH /rest/v1/nights` | Alarm fires |
| Fetch user age | `GET /rest/v1/user_info` | After night record fetch |
| Validate token | `GET /auth/v1/user` | On auth, then every 5 min |
| Refresh token | `POST /auth/v1/token` | On 401 response |

---

## 10. Hardware Interface Subsystem

`interface_controller.cpp` consolidates LED, button, display, and audio into a single module. All update functions are non-blocking and designed to be called every `loop()` iteration.

### 10.1 LED State Indicator

| State | Pattern | Interval |
|---|---|---|
| `STATE_COMPLETE`, `STATE_OPERATIONAL` | Solid ON | — |
| `STATE_ERROR` | Rapid blink | 25 ms |
| Active operations (scanning, connecting, classifying) | Fast blink | 100 ms |
| Idle / waiting (advertising, waiting credentials) | Slow blink | 500 ms |

### 10.2 OLED Display (SH1107 128×128)

The display is driven over I²C at address `0x3C`. `initDisplay()` performs an I²C bus scan and attempts to initialise the SH1107 with a bounded retry loop (10 attempts, 500 ms intervals) before entering degraded mode if the display is absent or faulty. All subsequent display calls are guarded by a `displayReady` flag.

During Phase 1, `showProvisioningStatus()` renders a two-line status screen updated at each major provisioning step. During Phase 2, `showSleepStatus()` renders the current sleep stage, efficiency percentage, accumulated session duration, and epoch count after each classification.

### 10.3 Audio Alarm (MAX98357A + ESP8266Audio)

The alarm is driven through an I²S interface to the MAX98357A class-D amplifier. `playAlarm()` instantiates `AudioFileSourcePROGMEM`, `AudioGeneratorRTTTL`, and `AudioOutputI2S` objects on the heap, begins playback, and sets `isAlarmPlaying`. `updateAudioLoop()` pumps the audio generator each `loop()` iteration. `stopAlarm()` destroys all three objects in reverse order and releases the I²S peripheral, allowing the same resources to be reinitialised cleanly on the next alarm cycle.

Button 2 calls `stopAlarm()` during an active alarm — this is the primary user-facing alarm dismiss mechanism.

---

## 11. Memory and Stack Architecture

The ESP32-S3 loop task stack is configured to 65,536 bytes via `CONFIG_ARDUINO_LOOP_STACK_SIZE=65536`. This is necessary because the `processECGData()` call chain places several large allocations on the stack and heap simultaneously:

| Allocation | Location | Size |
|---|---|---|
| BLE stack (Bluedroid) | System heap | ~25 KB |
| `ecgDataBuffer[1500]` (uint16_t) | BSS (global) | 3 KB |
| `ecgDataDouble` (double conversion) | Heap (freed after features) | ~12 KB |
| `features[31]` (double) | Stack | ~248 B |
| `featuresFloat[31]` (float) | Stack | ~124 B |
| XGBoost inference workspace | Heap (model-managed) | variable |

The 65 KB stack provides headroom above the ~40 KB minimum required for BLE + ML processing, with a safety margin for recursive ISR frames and FreeRTOS context switches.

The `i2c_slave_stub.c` provides a no-op implementation of `i2c_ll_slave_init()`, which the ESP32-S3 Arduino core linker expects but which is unused in this project (the I²C peripheral is used only in master mode for the OLED).

---

## 12. State Machine

The `ProvisioningState` enum drives LED behaviour, display content, and the main loop's routing logic.

```mermaid
stateDiagram-v2
    [*] --> STATE_IDLE : setup()
    STATE_IDLE --> STATE_BLE_ADVERTISING : initBLE()
    STATE_BLE_ADVERTISING --> STATE_BLE_CONNECTED : App connects
    STATE_BLE_CONNECTED --> STATE_SCANNING_WIFI : SCAN_WIFI command
    STATE_SCANNING_WIFI --> STATE_WAITING_CREDENTIALS : Scan complete
    STATE_WAITING_CREDENTIALS --> STATE_CONNECTING_WIFI : Credentials received + CONNECT
    STATE_CONNECTING_WIFI --> STATE_WAITING_SESSION : WL_CONNECTED
    STATE_CONNECTING_WIFI --> STATE_WAITING_CREDENTIALS : Timeout / failure
    STATE_WAITING_SESSION --> STATE_AUTHENTICATING : Session JWT received
    STATE_AUTHENTICATING --> STATE_COMPLETE : Token valid
    STATE_AUTHENTICATING --> STATE_WAITING_SESSION : Auth failed
    STATE_COMPLETE --> STATE_SCANNING_BEACON : transitionToBeaconMode()
    STATE_SCANNING_BEACON --> STATE_CONNECTING_BEACON : Beacon found
    STATE_CONNECTING_BEACON --> STATE_DISCOVERING_SERVICES : ACL link up
    STATE_DISCOVERING_SERVICES --> STATE_RECEIVING_DATA : GATT subscribed
    STATE_RECEIVING_DATA --> STATE_PROCESSING_DATA : epochReady
    STATE_PROCESSING_DATA --> STATE_SENDING_COMMAND : Classification done
    STATE_SENDING_COMMAND --> STATE_OPERATIONAL : Command sent
    STATE_OPERATIONAL --> STATE_RECEIVING_DATA : Next epoch
    STATE_OPERATIONAL --> STATE_SCANNING_BEACON : Beacon disconnects
```

---

## 13. Configuration Reference

### Compile-Time Constants (`config.h` / `ble_client.h`)

| Constant | Value | Description |
|---|---|---|
| `ECG_BUFFER_SIZE` | 1500 | Samples per 30-second epoch (50 Hz × 30 s). Must match Beacon `SAMPLE_COUNT`. |
| `BLE_DEVICE_NAME` | `"Neurowake-Station"` | BLE GAP device name for advertising |
| `WIFI_CONNECT_TIMEOUT_MS` | 60000 | WPA2 handshake timeout (modem-sleep coexistence slows the exchange) |
| `MAX_NETWORKS` | 20 | Maximum unique SSIDs stored from a single scan |
| `BUTTON_DEBOUNCE_DELAY` | 200 ms | Minimum interval between registered button presses |

### Alarm Engine Constants (`awakening_manager.h`)

| Constant | Value | Source |
|---|---|---|
| `MIN_TOTAL_SLEEP_MIN` | 240 min | Dinges et al. (1997) — 4-hour cognitive impairment threshold |
| `MIN_SWS_BEFORE_SMART_WAKE` | 3600 s | Dijk (1995) — SWS rebound duration |
| `DEEP_DOMINANT_THRESHOLD` | 30 % | Berry et al. (2017) — AASM normative SWS ceiling |
| `REM_FALLBACK_MARGIN_MIN` | 10 min | Carskadon & Rechtschaffen (2005) — REM inertia dissipation |
| `MIN_WAKE_DURATION_MIN` | 2 min | Ogilvie (2001) — micro-awakening self-resolution window |
| `MIN_REM_DURATION_MIN` | 5 min | Ferrara et al. (2006) — peak REM inertia interval |

---

## 14. Build and Flash

The project uses PlatformIO with the `seeed_xiao_esp32s3` environment.

```ini
[env:seeed_xiao_esp32s3]
platform     = espressif32
board        = seeed_xiao_esp32s3
framework    = arduino
upload_port  = /dev/cu.usbmodem*
upload_speed = 460800
monitor_speed = 115200
board_build.arduino.memory_type = qio_opi
build_flags  =
    -DARDUINO_USB_MODE=1
    -DARDUINO_USB_CDC_ON_BOOT=1
    -DCONFIG_ARDUINO_LOOP_STACK_SIZE=65536
    -I include/core
    -I include/networking
    -I include/communication
    -I include/hardware
    -I include/processing
```

### Library Dependencies

| Library | Version | Purpose |
|---|---|---|
| `adafruit/Adafruit SH110X` | ^2.1.10 | SH1107 OLED driver |
| `adafruit/Adafruit GFX Library` | ^1.11.9 | Graphics primitives |
| `adafruit/Adafruit SSD1306` | ^2.5.7 | Dependency of Adafruit GFX |
| `olikraus/U8g2` | ^2.35.19 | Alternative display backend |
| `bblanchon/ArduinoJson` | ^7.0.0 | BLE payload and HTTP response parsing |
| `earlephilhower/ESP8266Audio` | ^1.9.7 | I²S RTTTL alarm generation |

### Before Flashing

1. Populate `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `config.cpp`.
2. Populate `NTP_SERVER` and `TIMEZONE` in `config.cpp` for your locale.
3. Ensure the Neurowake Beacon firmware is flashed and advertising before the Station enters Phase 2.

---

## 15. Related Documentation

| Document | Description |
|---|---|
| [Beacon Firmware Reference](../neurowake%20beacon/README.md) | EOG acquisition, BLE peripheral implementation, power management |
| [Database Reference](../database/README.md) | Schema, RLS policies, component interaction diagrams |
| [Smart Alarm Research Justification](../neurowake_alarm_justification.docx) | Peer-reviewed medical literature backing for every alarm threshold |
| [Model Directory](../Model/README.md) | XGBoost training pipeline, feature extraction library, data sources |