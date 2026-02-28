# Neurowake — Beacon Firmware Reference

The Neurowake Beacon is a **highly optimized BLE peripheral node** responsible for continuous physiological data acquisition. It reads raw **EOG (Electrooculography)** signals via an **AD8232** analog front-end and streams the collected samples to the **Neurowake Station** over Bluetooth Low Energy with aggressive throughput and power optimizations applied at every layer of the stack.

---

## 1. Purpose

The Beacon operates as a **pure BLE peripheral** — it has no network connectivity, no local inference, and no direct database access. Its sole responsibility is to:

1. **Sense** — sample the analog output of an AD8232 ECG/EOG front-end at a fixed rate.
2. **Buffer** — accumulate a full 30-second epoch of 1,500 samples in SRAM.
3. **Stream** — transmit the buffer to the paired Station via BLE notifications at maximum throughput.
4. **Sleep** — aggressively gate power between recording cycles to minimise average current draw.

```
┌──────────────────────────────────────────────────────────────┐
│                      NEUROWAKE BEACON                        │
│                                                              │
│   AD8232 ──► analogRead(pin 1) ──► uint16_t[1500] ──► BLE  │
│   Sensor       @ ~20 ms/sample      SRAM buffer    NOTIFY   │
└──────────────────────────────────────────────────────────────┘
                                              │
                                              ▼ BLE GATT Notify
                                   ┌──────────────────────┐
                                   │   NEUROWAKE STATION  │
                                   │  Feature Extraction  │
                                   │   XGBoost Inference  │
                                   └──────────────────────┘
```

---

## 2. Hardware & Sensor Configuration

### 2.1 Sensing Front-End

The **AD8232** is a dedicated single-lead heart-rate / biopotential measurement IC used here in an EOG configuration. Its analog output is sampled by the nRF52840's 12-bit ADC.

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

> **Effective sample rate: 50 Hz** — sufficient to capture EOG slow-roll eye movements and saccades in the 0.1–10 Hz band relevant to sleep staging.

### 2.3 SRAM Buffer Layout

```
eogData[1500]  →  3 000 bytes (uint16_t × 1500)
                   ↑
           allocated statically in global scope;
           overwritten each epoch before transmission
```

---

## 3. BLE Architecture & Optimizations

### 3.1 GATT Profile

A custom **EOG GATT Service** exposes two characteristics:

```
Custom EOG Service
└── UUID: 4fafc201-1fb5-459e-8fcc-c5c9c331914b
    │
    ├── EOG Data Characteristic  (NOTIFY, read-only from Central)
    │   └── UUID: beb5483e-36e1-4688-b7f5-ea07361b26a8
    │       Properties : NOTIFY
    │       Permissions: SECMODE_OPEN / SECMODE_NO_ACCESS
    │       Fixed length: 244 bytes
    │
    └── Command Characteristic  (WRITE, Central → Peripheral)
        └── UUID: d8f3c8a1-1fb5-459e-8fcc-c5c9c331914b
            Properties : WRITE
            Permissions: SECMODE_OPEN / SECMODE_OPEN
            Max length : 20 bytes
```

### 3.2 Throughput Optimizations

A layered set of BLE LL and L2CAP optimizations is applied on every new connection to maximise data throughput:

| Layer | Optimization | Default → Negotiated | API Call |
|---|---|---|---|
| **PHY** | 2M PHY request | 1 Mbps → **2 Mbps** | `connection->requestPHY()` |
| **LL Data Length** | Data Length Extension (DLE) | 27 B → **251 B** | `connection->requestDataLengthUpdate()` |
| **L2CAP / ATT** | MTU Exchange | 23 B → **247 B** | `connection->requestMtuExchange(247)` |
| **Connection Interval** | Throughput-optimized interval | default → **7.5 ms** | `connection->requestConnectionParameter(6)` |
| **Characteristic payload** | Fixed packet size | variable → **244 B** | `eogDataChar.setFixedLen(244)` |
| **Bandwidth profile** | Max peripheral bandwidth | default → `BANDWIDTH_MAX` | `Bluefruit.configPrphBandwidth(BANDWIDTH_MAX)` |

> **Packet packing:** Each 244-byte notification carries **122 × uint16_t** samples. A full 1,500-sample buffer is transmitted in ⌈1500 / 122⌉ = **13 packets**, with an 800 µs + 2 ms inter-packet gap to prevent stack overflow.

### 3.3 Advertising Configuration

| Parameter | Value |
|---|---|
| Advertising mode | General discoverable, LE-only |
| Fast interval | 20 ms – 152.5 ms (32 – 244 × 0.625 ms units) |
| Fast mode timeout | 30 seconds |
| Restart on disconnect | `true` |
| Advertised service | EOG Custom Service UUID |
| TX power | **0 dBm** (close-proximity, power-saving) |
| Connection interval (preferred) | 7.5 ms – 15 ms |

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

```
│← 30 s Recording →│← ~2 s TX →│← 1.5 s Sleep →│← 30 s Recording →│
│                   │            │                │                   │
│  AD8232 ON        │ AD8232 OFF │ Flash DPD      │  AD8232 ON        │
│  ADC sampling     │ BLE notify │ WFI sleep      │  ADC sampling     │
│  HIGH current     │ PEAK radio │ < 5 µA CPU     │  HIGH current     │
```

---

## 5. Operation Lifecycle

### 5.1 Firmware State Diagram

```mermaid
stateDiagram-v2
    [*] --> Boot

    Boot --> ConfigurePower : NRF DCDC on\nDisable LEDs\nDeactivate GPIO
    ConfigurePower --> SetupBluetooth : Init GATT service\nSet PHY / MTU / DLE\nSet conn callbacks
    SetupBluetooth --> Advertising : startAdvertising()

    Advertising --> Advertising : No connection\n(delay 100 ms)
    Advertising --> Connected : Station connects\nPHY / DLE / MTU\nnegotiated

    Connected --> RecordEOG : activateAD8232()\nstabilise 100 ms

    RecordEOG --> RecordEOG : sampleIndex < 1500\nanalogRead every 20 ms

    RecordEOG --> TransmitBLE : 1500 samples buffered\n(30 s epoch complete)

    TransmitBLE --> TransmitBLE : 13 packets × 244 B\n800 µs + 2 ms inter-gap

    TransmitBLE --> Sleep : deactivateAD8232()\nFlash deep power-down

    Sleep --> Sleep : __WFI loop\n1500 ms target

    Sleep --> RecordEOG : Sleep timer elapsed\n(next epoch begins)

    Connected --> Advertising : Disconnected\nrestart advertising
```

### 5.2 BLE Connection Sequence

```mermaid
sequenceDiagram
    participant Beacon
    participant Station

    Beacon->>Beacon: Advertising (GAP)
    Station->>Beacon: Connect request
    Beacon-->>Station: Connection established

    Beacon->>Station: requestPHY() → 2M PHY
    Beacon->>Station: requestDataLengthUpdate() → 251 B LL PDU
    Beacon->>Station: requestMtuExchange(247) → 247 B ATT MTU
    Beacon->>Station: requestConnectionParameter(6) → 7.5 ms interval

    loop Every ~33.5 s epoch
        Beacon->>Beacon: Record 1500 × uint16_t samples (30 s)
        loop 13 packets
            Beacon->>Station: NOTIFY eogDataChar [244 bytes]
            Note right of Station: 122 samples per packet
        end
        Beacon->>Beacon: Flash DPD + WFI sleep (1.5 s)
    end

    Station--xBeacon: Disconnect
    Beacon->>Beacon: Restart advertising
```

---

## 6. File Structure

```
neurowake beacon/
├── platformio.ini          # PlatformIO build config (board, framework, libs)
├── src/
│   └── main.cpp            # Full firmware — sensing, BLE, power management
├── include/                # Project-local headers (currently empty)
├── lib/                    # Project-local libraries (currently empty)
└── test/                   # Unit test placeholder
```

## 7. Dependencies

| Library | Role |
|---|---|
| `Adafruit Bluefruit nRF52` | BLE stack, GATT service/characteristic API |
| `Adafruit SPIFlash` | SPI Flash control — required for deep power-down |
| `nRF52840 SDK (via Arduino core)` | `NRF_POWER`, `__WFI`, ADC HAL |

---

## 8. Integration with the Neurowake System

The Beacon is the **upstream data source** in the full Neurowake pipeline. No direct network or database interaction occurs on the Beacon itself.

```mermaid
graph LR
    subgraph Beacon["Neurowake Beacon (nRF52840)"]
        AD["AD8232\nEOG Sensor"] --> ADC["12-bit ADC\n50 Hz"]
        ADC --> BUF["uint16_t[1500]\nSRAM Buffer"]
        BUF --> BLEP["BLE GATT\nNOTIFY"]
    end

    subgraph Station["Neurowake Station (ESP32)"]
        BLEC["BLE GATT\nClient"] --> FE["Feature\nExtraction (.c)"]
        FE --> XGB["XGBoost\nInference"]
        XGB --> DB["Supabase\nREST API"]
    end

    BLEP -- "244 B packets\n2M PHY / 247 MTU" --> BLEC
```

> See the [Station README](../neurowake%20station/) and [Database README](../database/README.md) for downstream processing and storage details.