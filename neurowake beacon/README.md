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

The Neurowake Beacon is the wearable sensing node of the Neurowake sleep monitoring system. It sits inside the neurowake mask the user uses during sleep and operates a repeating cycle: record thirty seconds of eye-movement signal, stream the data to the Station over Bluetooth, then enter a power-saving state before repeating.

The Beacon's primary responsibility is acquisition and transmission only — it performs no local inference, applies no signal processing, and has no network connectivity. Its output is a raw stream of 1,500 samples per epoch, delivered reliably to the Station every thirty seconds throughout the night.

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

### Seeed Studio XIAO BLE (nRF52840)

The Beacon firmware targets the **Seeed Studio XIAO BLE**, built around the Nordic Semiconductor nRF52840 chip. Two properties made it the right choice for this application.

First, its physical size: at just 21 × 17.8 mm it is one of the smallest development boards available with a built-in Bluetooth antenna, which is essential for a device that must sit comfortably inside a sleep mask worn throughout the night. Second, its power profile: the board is rated for a standby current below 5 µA, and the nRF52840 chip inside supports a low-power sleep mode that keeps the Bluetooth radio alive while the processor is halted — a capability the Beacon relies on to maintain its connection to the Station between recordings without draining the battery. The onboard Bluetooth 5.0 radio provides the wireless link to the Station, and the six available analog input pins give the firmware access to the AD8232 sensor output.

> **Reference:** Seeed Studio, *Getting Started with Seeed Studio XIAO nRF52840 Series*, Seeed Wiki. Available at: [https://wiki.seeedstudio.com/XIAO_BLE/](https://wiki.seeedstudio.com/XIAO_BLE/)

### AD8232 EOG Front-End

The **AD8232** is a dedicated analog chip made by Analog Devices specifically for reading weak biological electrical signals from the body — the kind produced by eye movements and heart activity. Rather than building a measurement circuit from many separate components, the AD8232 integrates the amplifier, filters, and noise-rejection circuitry into a single package.

For Neurowake, the relevant properties are: its ability to amplify tiny eye-movement signals (gain of 100) while rejecting electrical interference from the environment (80 dB common-mode rejection ratio), its built-in filters that remove slow baseline drift and high-frequency noise before the signal ever reaches the microcontroller, and its very low operating current of 170 µA — important for a battery-powered wearable. It operates from a 2.0–3.5 V supply, compatible with the 3.3 V logic level of the XIAO board. The analog output voltage is read directly by the nRF52840's built-in 12-bit converter on pin 1.

> **Reference:** Analog Devices, *AD8232: Single-Lead, Heart Rate Monitor Front End — Data Sheet (Rev. D)*, 2012. Available at: [https://www.analog.com/media/en/technical-documentation/data-sheets/ad8232.pdf](https://www.analog.com/media/en/technical-documentation/data-sheets/ad8232.pdf)

### Pin Assignments

| Peripheral | Signal | GPIO |
|---|---|---|
| AD8232 EOG front-end | Analog output | 1 |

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

This function manages a single recording window. It turns the AD8232 sensor on, then reads the sensor's output voltage 1,500 times over 30 seconds — once every 20 milliseconds — and stores each reading as a number in a memory buffer. Once the last sample is collected, the sensor is turned off. The 20 ms gap between readings is maintained by a precise hardware timer instruction (`delayMicroseconds`) rather than an approximate software delay, so the 50-sample-per-second rate stays consistent throughout the recording.

### 5.2 BLE Peripheral — Service and Characteristic Setup

On startup, the Beacon sets up its Bluetooth identity. It creates a custom Bluetooth service — essentially a named slot that other devices can find and connect to — and exposes two communication channels within it: one that the Beacon uses to push recorded data to the Station, and one that the Station uses to send instructions back to the Beacon (such as how long to sleep). Connection speed is also negotiated at this stage so that data transfers happen as quickly as possible.

### 5.3 Epoch Transmission — `transmitEpoch()`

After each recording, this function sends the 1,500 buffered readings to the Station over Bluetooth. The data is split into small packets and sent one by one. A short pause (`delayMicroseconds(800)` + `delay(2)`) is inserted between each packet — not to slow things down, but because sending packets too fast without any gap can cause the Station's Bluetooth stack to drop data. This pause is the minimum needed to keep transmission reliable while still completing the transfer quickly.

### 5.4 Power Management — `enterSleep()`

Once transmission is complete and before the next recording begins, this function puts the Beacon into its lowest-power waiting state. The AD8232 sensor and the onboard flash memory chip are both switched off. The processor stops executing instructions and waits for an internal timer to wake it. The Bluetooth radio stays on throughout, so the connection to the Station is maintained and no re-pairing is needed at the start of the next epoch.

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

---

## 7. Power Management

The firmware applies aggressive power-gating techniques at every available level to minimise average current draw over a full night. The goal is to keep the Beacon functional for multiple sleep sessions on a CR2032 coin cell battery.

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

The Beacon uses a light sleep mode (called System-ON) rather than a full shutdown between recordings. A full shutdown would cut power to the Bluetooth radio, breaking the connection to the Station and requiring re-pairing every 30 seconds — impractical for overnight use. System-ON sleep halts the processor and stops all unnecessary activity while keeping the radio powered, so the connection is maintained throughout.

The sleep is triggered by three specific processor instructions that must be executed in order:

```c
// Proven double-WFI pattern — do not alter this sequence
__WFI();  // Arm the latch
__SEV();  // Clear any pending event
__WFI();  // True sleep; CPU wakes on next interrupt
```

The reason for calling the first instruction twice (with a clear instruction in between) is that if a pending event was already queued before sleep was requested, the processor would wake immediately without actually sleeping. The two-call sequence ensures any leftover event is cleared first, so the second call reliably enters sleep until the next timer interrupt fires. This technique was validated for the XIAO nRF52840 by community testing published on the Seeed Studio forum (msfujino, 2023), which measured System-ON sleep current at approximately 2.4 µA at 3.6 V — confirming that the radio overhead, not the processor, dominates power in this state.

> **Reference:** msfujino, *Sleep Current of XIAO nRF52840, Deep Sleep vs. Light Sleep*, Seeed Studio Forum, August 2023. Available at: [https://forum.seeedstudio.com/t/sleep-current-of-xiao-nrf52840-deep-sleep-vs-light-sleep/271841](https://forum.seeedstudio.com/t/sleep-current-of-xiao-nrf52840-deep-sleep-vs-light-sleep/271841)

With all power optimisations applied, the Beacon operates at the following measured current levels:

| State | Current Draw | Description |
|---|---|---|
| Advertising | ~3 mA | Bluetooth broadcasting, awaiting Station connection |
| Recording | ~5 mA | AD8232 active, ADC sampling at 50 Hz |
| Sleeping | ~2 mA | Processor halted, Bluetooth radio in low-power connected state |

### 7.3 Station-Dictated Power Policy

The Beacon has no autonomous power policy. The Station is the sole authority over how long the Beacon sleeps between epochs. Outside the awakening window — when continuous monitoring is not required — the Station sends an extended sleep duration via the command characteristic. This allows the CR2032 coin cell to last significantly longer by reducing how often the radio and sensor are active during low-priority periods.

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
        Station->>Station: ML model predicts sleep stage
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