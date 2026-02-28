# Neurowake — Beacon Firmware Reference

The Neurowake Beacon is a **highly optimized BLE peripheral node** responsible for continuous physiological data acquisition. It reads raw **EOG (Electrooculography)** signals via an **AD8232** analog front-end and streams the collected samples to the **Neurowake Station** over Bluetooth Low Energy with aggressive throughput and power optimizations applied at every layer of the stack.

---

## 1. Purpose

The Beacon operates as a **pure BLE peripheral** — it has no network connectivity, no local inference, and no direct database access. Its sole responsibility is to:

1. **Sense** — sample the analog output of an AD8232 EOG front-end at a fixed rate.
2. **Buffer** — accumulate a full 30-second epoch of 1,500 samples in SRAM.
3. **Stream** — transmit the buffer to the paired Station via BLE notifications at maximum throughput.
4. **Sleep** — aggressively gate power between recording cycles to minimise average current draw.

```mermaid
sequenceDiagram
    participant User as User
    participant App as App
    participant Beacon as Beacon
    participant Station as Station
    participant DB as Supabase

    User->>App: Set bedtime & wake window
    App->>DB: Save sleep schedule

    Note over Beacon,Station: User goes to sleep — Beacon begins advertising

    Station->>Beacon: Scan, detect & connect

    loop Every ~33 s throughout the night
        Beacon->>Beacon: Record 30 s of EOG data
        Beacon->>Station: Stream buffered EOG data over BLE
        Station->>Station: Classify sleep stage
        Station->>DB: Log stage transition
        Beacon->>Beacon: Power-saving sleep (1.5 s)
    end

    Station->>DB: Write final sleep metrics
    App->>DB: Fetch night summary
    User->>App: View hypnogram & sleep report
```

---

## 2. Hardware & Sensor Configuration

### 2.1 Sensing Front-End

The **AD8232** is a dedicated single-lead biopotential measurement IC used here in an EOG configuration. Its analog output is sampled by the nRF52840's 12-bit ADC.

| Parameter | Value | Source |
|---|---|---|
| Sensor IC | AD8232 | `AD8232_OUTPUT_PIN = 1` |
| ADC input pin | Digital pin **1** (analog capable) | `analogRead(AD8232_OUTPUT_PIN)` |
| ADC resolution | 12-bit (0 – 4095) | nRF52840 SAADC default |
| Sample type | `uint16_t` | `eogData[SAMPLE_COUNT]` |

### 2.2 Recording Cycle Configuration

Each recording epoch is a **fixed-length burst** governed by compile-time constants:

| Constant | Value | Meaning |
|---|---|---|
| `RECORDING_DURATION_MS` | `30 000` ms | Duration of one acquisition window |
| `SAMPLE_COUNT` | `1 500` | Total samples collected per epoch |
| `SAMPLE_INTERVAL_MS` | `20` ms | Inter-sample period (`30 000 / 1 500`) |
| `SLEEP_DURATION_MS` | `1 500` ms | System-ON sleep gap between cycles |



## 3. BLE Communication

The Beacon communicates exclusively via **Bluetooth Low Energy**, acting as a peripheral that the Station (the central device) connects to and reads data from.

The BLE setup exposes a **custom EOG service** with two channels:

| Channel | Direction | Purpose |
|---|---|---|
| **Data stream** | Beacon → Station | Continuously pushes buffered EOG samples to the Station after each recording epoch |
| **Command channel** | Station → Beacon | Allows the Station to send control instructions to the Beacon |

Once the Station connects, the Beacon automatically negotiates a **high-throughput BLE link** — upgrading the radio speed, packet size, and connection timing to transfer a full 30-second epoch as fast as possible before entering sleep. 

The Beacon continuously **broadcasts its presence** (advertising) until the Station connects. If the connection drops for any reason, it immediately resumes advertising and waits for the Station to reconnect.

---

## 4. Power Management

The firmware applies aggressive power-gating techniques at every available level:

### 4.1 Techniques Summary

| Technique | Implementation | Estimated Impact |
|---|---|---|
| **DC-DC Converter** | `NRF_POWER->DCDCEN = 1` | ~30% reduction in radio current |
| **Auto-connect LED disabled** | `Bluefruit.autoConnLed(false)` | Eliminates LED switching current |
| **Connection LED disabled** | `Bluefruit.setConnLedInterval(0)` | Eliminates periodic LED pulses |
| **Unused GPIO floating prevention** | All pins except pin 1 set `INPUT` + `LOW` | Prevents leakage via floating inputs |
| **AD8232 active-only window** | `activateAD8232()` / `deactivateAD8232()` wraps recording only | Sensor off during sleep & TX phases |
| **SPI Flash deep power-down** | `flashTransport.runCommand(0xB9)` | Flash quiescent current < 1 µA |
| **System-ON Sleep (WFI pattern)** | `__WFI()` + `__SEV()` + `__WFI()` | CPU halted; only RTC/BLE radio active |

### 4.2 Sleep Implementation

The 1.5-second inter-epoch sleep uses the **ARM Cortex-M4 Wait-For-Interrupt (WFI)** pattern, avoiding a full OS sleep that would drop the BLE connection:

```c
// Correct double-WFI pattern (msfujino method, < 5 µA measured)
__WFI();   // Arm the sleep latch
__SEV();   // Set Event — clears any pending wakeup event
__WFI();   // CPU enters low-power sleep here; wakes on next interrupt
```

> The first `__WFI` + `__SEV` ensures any already-pending event is consumed before the true sleep `__WFI`, preventing an immediate spurious wake. This technique is documented in ARM Cortex-M architecture reference and validated on the Seeed XIAO BLE (nRF52840).

### 4.3 Power Timeline per Epoch

```mermaid
gantt
    title Beacon Power States — Single Epoch (~33.5 s)
    dateFormat  s
    axisFormat  %Ss
    section Sensor
        AD8232 active (EOG sampling)  : active,  0, 30s
        AD8232 off                    : done,    30s, 33s
        AD8232 off (sleep)            : done,    33s, 35s
    section BLE Radio
        Radio idle                    : done,    0, 30s
        Transmitting (peak current)   : crit,    30s, 33s
        Radio idle                    : done,    33s, 35s
    section CPU
        Active (ADC sampling loop)    : active,  0, 30s
        Active (BLE TX)               : active,  30s, 33s
        WFI sleep (< 5 uA)            : done,    33s, 35s
```

---

## 5. File Structure

```
neurowake beacon/
├── platformio.ini          # PlatformIO build config (board, framework, libs)
├── src/
│   └── main.cpp            # Full firmware — sensing, BLE, power management
├── include/                # Project-local headers (currently empty)
├── lib/                    # Project-local libraries (currently empty)
└── test/                   # Unit test placeholder
```

> See the [Station README](../neurowake%20station/) and [Database README](../database/README.md) for downstream processing and storage details.