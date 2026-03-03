# Neurowake Beacon — Firmware Reference

> **Platform:** Seeed Studio XIAO BLE (nRF52840)
> **Framework:** Arduino (PlatformIO)
> **Role:** Wearable EOG acquisition node — BLE peripheral, power-managed sensor streamer

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Hardware Platform](#2-hardware-platform)
3. [Architecture](#3-architecture)
4. [Firmware Phases](#4-firmware-phases)
5. [Module Reference](#5-module-reference)
6. [Signal Acquisition Pipeline](#6-signal-acquisition-pipeline)
7. [Power Management](#7-power-management)
8. [Wireless Communication](#8-wireless-communication)
9. [System Operation Loop](#9-system-operation-loop)
10. [Additional Information](#10-additional-information)
11. [Related Documentation](#11-related-documentation)

---

## 1. System Overview

The Neurowake Beacon is the wearable sensing node of the Neurowake sleep monitoring system. It sits close to the user during sleep and operates a tight, repeating cycle: record thirty seconds of eye-movement signal, stream the data to the Station over Bluetooth, then enter a power-saving state before repeating.

The Beacon's primary responsibility is acquisition and transmission only — it performs no local inference, applies no signal processing, and has no network connectivity. Its output is a raw stream of 1,500 twelve-bit ADC samples per epoch, delivered reliably to the Station every thirty seconds throughout the night.

```mermaid
graph TD
    subgraph Physical["Physical Environment"]
        Beacon["Neurowake Beacon - Wearable eye-movement sensor"]
        Station["Neurowake Station - Sleep classification hub"]
    end

    subgraph Cloud["Cloud Storage"]
        DB[("Supabase (Database) - Sleep records & history")]
    end

    subgraph App["Mobile Application"]
        AppUI["Neurowake App - Schedule · Dashboard · History"]
    end

    Beacon -- "Raw EOG epoch every 30 seconds over BLE" --> Station
    Station -- "Uploads sleep stages and session metrics" --> DB
    AppUI -- "Reads and writes sleep schedule & history" --> DB
    AppUI -- "Initial setup - WiFi and account credentials" --> Station
```

---

## 2. Hardware Platform

The Beacon firmware targets the **Seeed Studio XIAO BLE**, built on the Nordic Semiconductor nRF52840 SoC. This is a Cortex-M4 microcontroller with an integrated 2.4 GHz BLE radio and a 12-bit successive-approximation ADC.

### Pin Assignments

| Peripheral | Signal | GPIO |
|---|---|---|
| AD8232 EOG front-end | Analog output | 1 |

### Sensing Front-End

The **AD8232** is a dedicated single-lead biopotential measurement IC used here in an EOG configuration. Its analog output voltage is sampled by the nRF52840's 12-bit SAADC.

| Parameter | Value |
|---|---|
| Sensor IC | AD8232 |
| ADC resolution | 12-bit (0 – 4095) |
| Sample type | `uint16_t` |
| Buffer size | `eogData[SAMPLE_COUNT]` (1,500 elements) |

---

## 3. Architecture

The Beacon firmware is a single-file implementation. There are no application-layer sub-modules — the hardware constraints of the nRF52840 and the simplicity of the acquisition role make a monolithic structure appropriate. All logic for sensing, BLE, and power management is contained in `main.cpp`.

### Directory Structure

```
neurowake beacon/
├── platformio.ini          # PlatformIO build config (board, framework, dependencies)
├── src/
│   └── main.cpp            # Full firmware — sensing, BLE, power management
├── include/                # Project-local headers (currently empty)
├── lib/                    # Project-local libraries (currently empty)
└── test/                   # Unit test placeholder
```

---

## 4. Firmware Phases

The Beacon has two sequential phases on each boot: an initial connection phase where it advertises and waits for the Station to connect, and a continuous monitoring phase where it loops through record, transmit, and sleep cycles until the Station disconnects or issues a sleep command.

```mermaid
sequenceDiagram
    participant Station as Neurowake Station
    participant Beacon as Neurowake Beacon

    Note over Beacon: Power on — begin advertising

    Station->>Beacon: Scan, detect and connect
    Station->>Beacon: Negotiate high-throughput BLE link
    Station->>Beacon: Subscribe to data stream notifications

    loop Every ~33 seconds throughout the night
        Beacon->>Beacon: Activate AD8232, record 30 s of EOG data
        Beacon->>Beacon: Deactivate AD8232
        Beacon->>Station: Stream buffered epoch over BLE notifications
        Beacon->>Beacon: Enter System-ON sleep (1.5 s) or extended sleep if commanded
    end

    Station->>Beacon: Disconnect or send extended sleep command
    Note over Beacon: Resume advertising — await reconnection
```

### Phase Transition

Once the Station connects and subscribes to the data characteristic, the Beacon moves immediately into the monitoring loop. It does not require any further handshake. If the connection drops at any point — whether intentionally via a Station command or due to an RF interruption — the Beacon resumes advertising and re-enters the connection phase automatically.

---

## 5. Module Reference

### 5.1 Signal Acquisition — `recordEpoch()`

The core acquisition routine activates the AD8232 front-end, samples the analog output pin at 50 Hz for exactly 30 seconds, stores each sample as a `uint16_t` in the SRAM epoch buffer, then deactivates the sensor. Timing is controlled by `delayMicroseconds` inside the sample loop to maintain the precise 20 ms inter-sample cadence.

### 5.2 BLE Peripheral — Service and Characteristic Setup

On startup, the Beacon configures a custom GATT service exposing two characteristics: a data notification channel used to stream epoch samples to the Station, and a writable command channel through which the Station can issue sleep-duration instructions. Connection parameters are negotiated immediately after the Station links to maximise throughput for epoch delivery.

### 5.3 Epoch Transmission — `transmitEpoch()`

After each recording cycle, the buffered samples are packetised and sent to the Station as a sequence of BLE notifications. A short inter-packet gap (`delayMicroseconds(800)` + `delay(2)`) is maintained between packets to prevent GATT notification queue overflow on the Station side without sacrificing throughput. Packet size is controlled by `SAMPLES_PER_PACKET` and matched to the negotiated connection MTU.

### 5.4 Power Management — `enterSleep()`

Between the end of transmission and the start of the next recording cycle, the Beacon enters System-ON sleep. All peripherals that are not required — the AD8232, the SPI flash — are powered down or put into their lowest-power state before the CPU halts. The BLE radio remains active throughout so the Station connection is preserved.

---

## 6. Signal Acquisition Pipeline

Each 30-second epoch is produced through a fixed, deterministic sequence:

```mermaid
flowchart TD
    A["Station connects and subscribes to data notifications"] -->|Connection established| B

    B["Beacon activates AD8232 front-end and begins sampling"] --> C

    C["1,500 samples collected at 50 Hz over 30 seconds into uint16_t SRAM buffer"] --> D

    D["AD8232 deactivated — SPI flash put into deep power-down"] --> E

    E["Epoch buffer packetised and transmitted to Station via BLE notifications"] --> F

    F["Transmission complete — Beacon enters System-ON sleep"] --> G

    G{Sleep duration commanded?}
    G -->|0 — continuous| H[Sleep 1.5 s then begin next epoch]
    G -->|N seconds| I[Sleep N seconds then begin next epoch]

    H & I --> B
```

### Recording Cycle Constants

Each epoch is governed by fixed compile-time constants. These values are architectural invariants shared with the Station — do not alter them without a coordinated update across both firmware projects.

| Constant | Value | Meaning |
|---|---|---|
| `SAMPLE_COUNT` | `1 500` | Total samples collected per epoch |
| `RECORDING_DURATION_MS` | `30 000` ms | Duration of one acquisition window |
| `SAMPLE_INTERVAL_MS` | `20` ms | Inter-sample period (50 Hz cadence) |
| `SLEEP_DURATION_MS` | `1 500` ms | Default System-ON sleep gap between cycles |

---

## 7. Power Management

The firmware applies aggressive power-gating techniques at every available level to minimise average current draw over a full night. The goal is to keep the Beacon functional for an entire sleep session on a small rechargeable cell.

### 7.1 Techniques Summary

| Technique | Implementation | Effect |
|---|---|---|
| DC-DC converter enabled | `NRF_POWER->DCDCEN = 1` | ~30% reduction in radio supply current |
| Auto-connect LED disabled | `Bluefruit.autoConnLed(false)` | Eliminates LED switching current |
| Connection LED disabled | `Bluefruit.setConnLedInterval(0)` | Eliminates periodic LED pulses |
| Unused GPIO pull-down | All pins except pin 1 set `INPUT` + `LOW` | Prevents leakage through floating inputs |
| AD8232 active-only window | `activateAD8232()` / `deactivateAD8232()` | Sensor powered only during recording |
| SPI flash deep power-down | `flashTransport.runCommand(0xB9)` | Flash quiescent current below 1 µA |
| System-ON sleep (WFI) | `__WFI()` + `__SEV()` + `__WFI()` | CPU halted; only RTC and BLE radio active |

### 7.2 Sleep Implementation

The inter-epoch sleep uses the **ARM Cortex-M4 Wait-For-Interrupt (WFI)** pattern rather than a full System-OFF sleep. System-OFF would drop the BLE connection; System-ON sleep keeps the radio alive while halting the CPU core:

```c
// Proven double-WFI pattern — do not alter this sequence
__WFI();  // Arm the latch
__SEV();  // Clear any pending event
__WFI();  // True sleep; CPU wakes on next interrupt
```

The first `__WFI` followed by `__SEV` ensures any already-pending event is consumed before the true sleep instruction, preventing an immediate spurious wake. This pattern is documented in the ARM Cortex-M Architecture Reference Manual and has been validated on the nRF52840 target hardware.

### 7.3 Station-Dictated Power Policy

The Beacon has no autonomous power policy. The Station is the sole authority over how long the Beacon sleeps between epochs. Outside the awakening window — when continuous monitoring is not required — the Station sends an extended sleep duration via the command characteristic. This allows a single battery charge to last significantly longer by reducing the duty cycle of the radio and sensor during low-priority periods.

---

## 8. Wireless Communication

The Beacon communicates exclusively via Bluetooth Low Energy, acting as a peripheral that the Station (the central device) connects to and drives. The Beacon never initiates a connection; it advertises continuously until the Station connects.

```mermaid
stateDiagram-v2
    [*] --> Advertising : Power on

    state "Waiting for Connection" as Advertising {
        [*] --> Broadcasting
        Broadcasting --> Broadcasting : No Station in range
    }

    Advertising --> Connected : Station connects

    state "Connected — Monitoring Loop" as Connected {
        Idle --> Recording : Begin epoch
        Recording --> Transmitting : 1,500 samples collected
        Transmitting --> Sleeping : Epoch delivered to Station
        Sleeping --> Recording : Sleep duration elapsed
    }

    Connected --> Advertising : Station disconnects or connection lost
```

### BLE Service Layout

The Beacon exposes a single custom GATT service with two characteristics:

| Characteristic | UUID | Direction | Purpose |
|---|---|---|---|
| Data stream | `beb5483e-36e1-4688-b7f5-ea07361b26a8` | Beacon → Station | EOG epoch data delivered as BLE notifications |
| Command channel | `d8f3c8a1-1fb5-459e-8fcc-c5c9c331914b` | Station → Beacon | Sleep duration commands (`uint32_t` seconds; 0 = continuous monitoring) |

### High-Throughput Link Negotiation

Immediately after the Station connects, the Beacon requests upgraded connection parameters — reduced connection interval, maximum data length extension, and maximum MTU. This minimises the time spent transmitting each epoch and allows the Beacon to return to sleep sooner, reducing overall energy consumption.

---

## 9. System Operation Loop

The following diagram shows the complete sequence of events across a full night, from the moment the Beacon is powered on through to the end of the sleep session.

```mermaid
sequenceDiagram
    participant User as User / App
    participant Station as Neurowake Station
    participant Beacon as Neurowake Beacon
    participant Cloud as Supabase (Database)

    Note over Beacon: Power on — begin advertising
    Note over User: User sets sleep schedule in App
    User->>Cloud: Save tonight's schedule (Go-to-sleep, Max wake-up, Awakening window)

    Station->>Beacon: Scan and connect to Beacon
    Station->>Beacon: Negotiate high-throughput BLE link parameters
    Station->>Beacon: Subscribe to data notifications

    loop Repeat every ~33 seconds throughout the night
        Beacon->>Beacon: Activate AD8232, record 30 s EOG epoch
        Beacon->>Beacon: Deactivate AD8232
        Beacon->>Station: Stream epoch over BLE notifications
        Beacon->>Beacon: Enter System-ON sleep

        Station->>Station: Extract 31 signal characteristics
        Station->>Station: AI model predicts sleep stage
        Station->>Station: Evaluate smart alarm conditions

        alt Stage has changed
            Station->>Cloud: Record stage transition
        end

        alt Outside awakening window
            Station->>Beacon: Command extended sleep duration
        end

        alt Alarm conditions met
            Station->>User: Trigger alarm
            User->>Station: Dismiss alarm
            Station->>Cloud: Save final session summary
            Note over Beacon,Station: Session complete
        end
    end
```

---

## 10. Additional Information

The project uses PlatformIO with the `seeed-xiao-afruitnrf52-nrf52840` environment.

```ini
[env:seeed-xiao-afruitnrf52-nrf52840]
platform  = Seeed Studio
board     = seeed-xiao-afruitnrf52-nrf52840
framework = arduino
lib_deps  = adafruit/Adafruit SPIFlash@^5.1.1
```

### Library Dependencies

| Library | Version | Purpose |
|---|---|---|
| `adafruit/Adafruit SPIFlash` | ^5.1.1 | SPI flash deep power-down control |

---

## 11. Related Documentation

| Document | Description |
|---|---|
| [Station Firmware Reference](../neurowake%20station/README.md) | BLE central implementation, sleep classification pipeline, smart alarm engine |
| [Database Reference](../database/README.md) | Schema, RLS policies, component interaction diagrams |
| [Smart Alarm Research Justification](../neurowake%20station/src/processing/README.md) | Peer-reviewed medical literature backing for every alarm threshold |
| [Model Directory](../model/README.md) | Model training pipeline, feature extraction library, data sources |