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
8. [Wireless Communication](#8-wireless-communication)
9. [WiFi and Cloud Integration](#9-wifi-and-cloud-integration)
10. [Hardware Interface Subsystem](#10-hardware-interface-subsystem)
11. [On-Device AI Model](#11-on-device-ai-model)
12. [System Operation Loop](#12-system-operation-loop)
13. [Additional information](#13-additional-information)
14. [Related Documentation](#14-related-documentation)

---

## 1. System Overview

The Neurowake Station is the central intelligence node of the Neurowake sleep monitoring system. It sits physically near the user's sleeping environment and operates across two sequential phases each night: first establishing a provisioned identity (WiFi credentials, Supabase session), then switching the BLE radio from provisioning server to a GATT central client that connects to the [Neurowake Beacon](../neurowake%20beacon/README.md) and classifies sleep in real time.

The Station's primary responsibility is to receive raw electrooculography (EOG) epochs from the Beacon over BLE, classify each 30-second window into one of four AASM sleep stages using an on-device XGBoost model, evaluate whether to trigger the smart alarm using a five-step medical decision engine, and persist all session metrics to the [Supabase cloud database](../database/README.md).

```mermaid
graph TD
    subgraph Physical["Physical Environment"]
        Beacon["Neurowake Beacon\nWearable eye-movement sensor"]
        Station["Neurowake Station\nSleep classification hub"]
    end

    subgraph Cloud["Cloud Storage"]
        DB[("Cloud Database\nSleep records & history")]
    end

    subgraph App["Mobile Application"]
        AppUI["Neurowake App\nSchedule · Dashboard · History"]
    end

    Beacon -- "Wireless sensor data\nevery 30 seconds" --> Station
    Station -- "Uploads sleep stages\nand session metrics" --> DB
    AppUI -- "Reads and writes\nsleep schedule & history" --> DB
    AppUI -- "Initial setup\nWiFi and account credentials" --> Station
```

---

## 2. Hardware Platform

The Station firmware targets the **Seeed Studio XIAO ESP32-S3 (Plus variant)**. The ESP32-S3 is a dual-core microcontroller integrating a 2.4 GHz radio capable of simultaneous BLE and WiFi operations.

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

---

## 3. Architecture

The firmware is structured as in different modular files, each with a specific responsibility wihtin the overall system. No module contains logic that belongs to another, classification does not interact with the database directly, the alarm engine does not drive hardware, and the BLE server does not perform WiFi operations.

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

Each boot progresses through two sequential phases, phase 1 for provisioning the station with the necessary credentials and pahse 2 for establishing connection with the beacon and operating the main cycle of the system.

```mermaid
sequenceDiagram
    participant App as Mobile App
    participant Station as Neurowake Station
    participant Cloud as Cloud Database
    participant Beacon as Neurowake Beacon

    Note over Station: PHASE 1 — Setup and Credential Configuration

    Station->>Station: Begin broadcasting for app connection
    App->>Station: App connects over Bluetooth
    App->>Station: Request nearby WiFi networks
    Station-->>App: Send list of available networks
    App->>Station: User selects network and enters password
    App->>Station: Connect to WiFi
    Station->>Station: Joins the home WiFi network
    Station-->>App: WiFi connected
    App->>Station: Send user account credentials
    Station->>Cloud: Verify user account is valid
    Station-->>App: Account verified, setup complete
    Station->>Cloud: Confirm cloud connection is working

    Note over Station: PHASE 2 — Sleep Monitoring

    Station->>Station: Switch from setup mode to monitoring mode
    Station->>Station: Sync accurate time from the internet

    loop Every 30 seconds throughout the night
        Station->>Beacon: Find and connect to the Beacon
        Beacon-->>Station: Send 30 seconds of eye-movement readings
        Station->>Station: Classify current sleep stage
        Station->>Station: Check whether to trigger the alarm
        Station->>Cloud: Record any sleep stage change
        Station->>Beacon: Tell Beacon when to sleep to save battery
    end

    Station->>Cloud: Save final sleep session summary
    Station->>Station: Trigger alarm
```

### Phase Transition

Once setup is complete, the Station switches from serving the app to actively monitoring sleep. It stops being a Bluetooth accessory for the app, reinitialises its Bluetooth radio as a client that can connect to the Beacon, and synchronises the internal clock with an internet time server — a prerequisite for the smart alarm window comparisons. The system then begins scanning for the Beacon and enters the monitoring loop.

---

## 5. Module Reference

### 5.1 Central Configuration

All shared settings — hardware pin numbers, Bluetooth identifiers, system-wide constants, and the state definitions used across the firmware — are declared in a single configuration file. Any value that two or more modules need to agree on lives there, ensuring consistency across the whole system.

### 5.2 Bluetooth Setup Server

During Phase 1, the Station acts as a Bluetooth accessory that the mobile app can connect to. Through this connection, the app delivers the home WiFi network credentials and the user's account session. The Station uses this information to join the network and authenticate with the cloud database.

### 5.3 Bluetooth Beacon Client

During Phase 2, the Station switches to acting as a Bluetooth client that seeks out and connects to the Beacon. Once connected, it subscribes to receive a continuous stream of eye-movement readings. Several specific compatibility measures are applied internally to ensure a reliable connection between the two different hardware platforms.

### 5.4 WiFi Manager

All WiFi operations — scanning for available networks and connecting to one — run without blocking the rest of the system. This allows the Station to remain responsive to the app over Bluetooth while simultaneously managing the WiFi connection in the background.

### 5.5 Account Authentication

The Station validates the user's account credentials against the cloud before each data upload. If the credentials have expired, it automatically renews them. This check runs periodically in the background so that cloud communication is always ready without interrupting the monitoring loop.

### 5.6 Sleep Processing Orchestrator

This is the central coordinator of the monitoring pipeline. Each time a complete 30-second block of eye-movement data arrives from the Beacon, this module drives the full analysis sequence: classifying the sleep stage, updating the running session totals, detecting any stage change, evaluating the smart alarm, and refreshing the on-screen display.

---

## 6. Sleep Classification Pipeline

Each 30-second epoch from the Beacon is processed through a deterministic pipeline:

```mermaid
flowchart TD
    A["Eye-movement readings arrive\nwirelessly from the Beacon\n(1,500 data points per 30 s)"] -->|Data collection complete| B

    B["System detects the data block is ready\nand begins the analysis"] --> C

    C["Readings are converted into\na format suitable for analysis"] --> D

    D["31 signal characteristics are extracted\nfrom the eye-movement recording\ne.g. movement frequency, signal complexity"] --> E

    E["The on-device AI model analyses\nthe 31 characteristics and predicts\nthe current sleep stage"] --> F

    F{Which sleep stage?}
    F -->|0| G[Awake]
    F -->|1| H[Light Sleep]
    F -->|2| I[Deep Sleep]
    F -->|3| J[REM Sleep]
    F -->|unrecognised| K[Unknown]

    G & H & I & J --> L["Session totals updated\nStage change recorded if different\nAlarm evaluated"]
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


### 6.2 Memory Management During Classification

Converting 1,500 readings into the high-precision format required for analysis requires roughly 12 KB of temporary memory. Rather than reserving this space permanently, the system allocates it only for the brief moment it is needed and releases it immediately afterwards. This matters because the microcontroller juggles multiple tasks simultaneously — wireless communication alone occupies a substantial portion of available memory — so keeping temporary allocations short-lived prevents the system from running out of space mid-operation.

---

## 7. Smart Alarm Engine

The heart of the Neurowake system is a five-step decision algorithm that runs after every 30-second sleep classification to determine whether conditions are right to trigger the alarm. Rather than waking the user at a fixed time, it seeks the optimal moment within the user's chosen wake-up window — preferring light sleep for a gentler, more alert awakening, while guaranteeing the alarm fires no later than the user's hard deadline regardless of sleep stage.

For the complete research justification, sleep-stage physiology, and peer-reviewed literature citations behind every decision threshold, see the [Smart Alarm Research Justification](src/processing/README.md).

---

## 8. Wireless Communication

The Station uses its Bluetooth radio in two distinct modes across its lifetime, never simultaneously. During setup it acts as a Bluetooth accessory that the app connects to. Once monitoring begins, it switches to being a client that actively seeks and connects to the Beacon.

```mermaid
stateDiagram-v2
    [*] --> Peripheral : Power on

    state "Phase 1 — Setup Mode" as Peripheral {
        Advertising --> Connected : App connects
        Connected --> Advertising : App disconnects before finishing
        Connected --> Complete : Setup complete
    }

    Complete --> Transition : Switch to monitoring mode

    state "Transition" as Transition {
        [*] --> Deinit : Stop setup Bluetooth
        Deinit --> Reinit : Restart as Beacon client
        Reinit --> [*]
    }

    Transition --> Central : Clock synchronised

    state "Phase 2 — Monitoring Mode" as Central {
        Scanning --> Connecting : Beacon found
        Connecting --> Connected2 : Connection established
        Connected2 --> Receiving : Subscribed to data stream
        Receiving --> Processing : 30 s of data ready
        Processing --> Receiving : Ready for next block
        Connected2 --> Scanning : Beacon disconnected
    }
```

### Data Receive Flow

As packets of eye-movement readings arrive wirelessly from the Beacon, the Station assembles them into a complete 30-second block. Once all 1,500 readings have arrived, a flag is set to signal that a full block is ready for analysis. The main processing loop detects this flag and begins the classification pipeline.

---

## 9. WiFi and Cloud Integration

### 9.1 WiFi Setup Flow

During the initial setup phase, the Station needs to scan for available WiFi networks and connect to the one chosen by the user — all while remaining connected to the mobile app over Bluetooth. To avoid interrupting the Bluetooth link, WiFi operations run in the background and are checked for completion on each pass of the main loop rather than waiting for them to finish.

```mermaid
sequenceDiagram
    participant App as Mobile App
    participant Station as Neurowake Station
    participant Cloud as Cloud Database

    App->>Station: Request list of nearby WiFi networks
    Station->>Station: Begin scanning in the background
    Station-->>App: Return list of available networks
    App->>Station: Send chosen network and password
    App->>Station: Connect to WiFi
    Station->>Station: Attempt to join the network
    Station-->>App: Successfully connected to WiFi
    Station->>Cloud: Confirm cloud connection is reachable
    Station-->>App: Setup complete
```

### 9.2 Cloud Database Integration

All communication with the cloud database happens over a secure encrypted connection. Every request is preceded by a credential check to ensure the user's session is still valid, and the session is silently renewed in the background if it has expired.

The Station interacts with the cloud for six distinct purposes:

| Purpose | When it happens |
|---|---|
| **Load tonight's schedule** — reads the user's target wake-up time and alarm window set in the app | At startup and when a new night is detected |
| **Record a stage change** — logs the new sleep stage and timestamp to build the nightly hypnogram | Every time the classified stage changes |
| **Save the final session summary** — writes total sleep time, stage breakdown, and actual wake-up time | When the alarm is triggered at the end of the night |
| **Fetch the user's age** — used by the alarm engine to apply age-appropriate thresholds | Once per session, after loading the night record |
| **Verify account credentials** — confirms the user's session token is still valid | At startup, then every 5 minutes |
| **Renew account credentials** — automatically refreshes an expired session token | Whenever the cloud rejects a request due to an expired session |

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

### 10.3 Audio Alarm

The alarm tone is produced by a small audio amplifier connected to the Station's microcontroller via a digital audio interface. When the alarm engine decides it is time to wake the user, the system begins playing the alarm melody and continues until dismissed. Each loop iteration advances the audio playback by a small step, keeping it smooth without blocking other tasks.

The user dismisses the alarm by pressing Button 2. This stops playback and releases the audio hardware cleanly, ready for the next alarm cycle if needed.

---

## 11. On-Device AI Model

The core of Neurowake's sleep classification capability is a machine learning model that runs entirely on the Station's microcontroller — no internet connection is required to classify sleep. This section describes the model, how it was built, and how it integrates into the firmware.

### 11.1 What the Model Does

Every 30 seconds, the model receives 31 numerical characteristics extracted from the latest eye-movement recording and outputs one of four sleep stage predictions: Awake, Light Sleep, Deep Sleep, or REM. This prediction drives both the running session statistics and the smart alarm decision.

### 11.2 How the Model Was Built

The model is an XGBoost classifier — a type of ensemble model that combines 800 individual decision trees, each contributing a vote toward the final prediction. It was trained on eye-movement recordings collected across multiple nights using the Neurowake Beacon, with each 30-second segment manually labelled against a ground-truth reference sleep monitor. Cohen's Kappa was used as the training scoring metric rather than plain accuracy, because sleep stage data is naturally imbalanced — most of any night is spent in light or deep sleep — and Kappa accounts for this by measuring agreement beyond chance.

### 11.3 The 31 Signal Characteristics

Before the model can make a prediction, the raw eye-movement signal must be transformed into 31 numerical descriptors that capture different aspects of the recording. These fall into five groups:

| Group | What it captures |
|---|---|
| **Statistical** | Basic signal properties: average level, spread, minimum, maximum, and distribution shape |
| **Shape & Distribution** | How the signal's peaks and troughs are distributed — useful for distinguishing REM bursts from slow waves |
| **Signal Dynamics** | How frequently the signal changes direction or crosses zero — a proxy for eye-movement activity |
| **Complexity & Fractal** | How irregular and unpredictable the signal is — deep sleep produces very regular patterns; REM is chaotic |
| **Specialised** | Additional mathematical descriptors sensitive to the specific waveform patterns associated with each sleep stage |

### 11.4 Deployment on the Microcontroller

To run on the Station without requiring an operating system or internet access, the trained model is exported as a self-contained C header file (`xgboost_model.h`). This file encodes all 800 decision trees as compiled code that the microcontroller can execute directly. The feature extraction library that computes the 31 characteristics is also written in C and runs natively on the hardware, with no external dependencies.

---

## 12. System Operation Loop

The following diagram shows the full sequence of events from the moment the Station is powered on through to the end of a sleep session. The two phases — initial setup and continuous monitoring — are shown together to illustrate how the system transitions between them and repeats the monitoring cycle throughout the night.

```mermaid
sequenceDiagram
    participant User as User / App
    participant Station as Neurowake Station
    participant Beacon as Neurowake Beacon
    participant Cloud as Cloud Database

    Note over Station: Power on
    Station->>User: Broadcast Bluetooth signal — ready for setup
    User->>Station: Open app and connect over Bluetooth
    User->>Station: Choose WiFi network and enter password
    Station->>Station: Connect to home WiFi
    User->>Station: Confirm account credentials
    Station->>Cloud: Verify account and load tonight's schedule
    Station-->>User: Setup complete — ready to monitor

    Note over Station: Switch to monitoring mode
    Station->>Station: Sync accurate time from the internet
    Station->>Beacon: Scan and connect to the Beacon

    loop Repeat every 30 seconds throughout the night
        Beacon->>Station: Send 30 seconds of eye-movement readings
        Station->>Station: Extract 31 signal characteristics
        Station->>Station: AI model predicts sleep stage
        Station->>Station: Update session totals
        alt Stage has changed
            Station->>Cloud: Record stage transition
        end
        Station->>Station: Evaluate smart alarm conditions
        alt Alarm conditions met
            Station->>User: Trigger alarm
            User->>Station: Dismiss alarm
            Station->>Cloud: Save final session summary
            Note over Station: Session complete
        end
        Station->>Beacon: Send power-saving instruction
    end
```

---

## 13. Additional information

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

---

## 14. Related Documentation

| Document | Description |
|---|---|
| [Beacon Firmware Reference](../neurowake%20beacon/README.md) | EOG acquisition, BLE peripheral implementation, power management |
| [Database Reference](../database/README.md) | Schema, RLS policies, component interaction diagrams |
| [Smart Alarm Research Justification](src/processing/README.md) | Peer-reviewed medical literature backing for every alarm threshold |
| [Model Directory](../Model/README.md) | Model training pipeline, feature extraction library, data sources |