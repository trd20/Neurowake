# Neurowake

**A wearable sleep monitoring and smart alarm system that wakes you at the right moment — not just the right time.**

Neurowake combines an EOG-based wearable, an ESP32-S3 edge hub running an embedded XGBoost model, and a React Native mobile app to classify sleep stages in real time and trigger the alarm only when physiological conditions make waking up easiest.

---

## The Problem

Most alarms fire at a fixed time, regardless of what the brain is doing. When the alarm catches you mid-deep-sleep, the result is **sleep inertia** — a clinically documented impairment in cognitive and motor performance that can last 20–60 minutes (Jewett et al., 1999). Waking from light sleep, by contrast, produces grogginess lasting just 1–3 minutes.

The stage you wake from matters far more than the minute on the clock.

---

## The Solution

Neurowake monitors eye movements continuously throughout the night. Every 30 seconds, a machine learning model classifies the current sleep stage directly on the device. If the stage is favourable and the alarm window is open, the alarm fires. If not, the system waits — up to a user-defined maximum deadline, which it always guarantees.

No cloud round-trip. No EEG headband. Just an EOG sensor worn near the eye and an inference pipeline running entirely on embedded hardware.

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         User Environment                            │
│                                                                     │
│   ┌──────────────┐   BLE stream    ┌──────────────────────────────┐ │
│   │   Beacon     │ ──────────────► │         Station              │ │
│   │  (nRF52840)  │  1500 samples   │       (ESP32-S3)             │ │
│   │  AD8232 EOG  │   every ~33 s   │  Feature extraction          │ │
│   └──────────────┘                 │  XGBoost inference           │ │
│                                    │  Smart alarm decision        │ │
│                                    └──────────────┬───────────────┘ │
└───────────────────────────────────────────────────┼─────────────────┘
                                                    │ HTTPS
                                    ┌───────────────▼───────────────┐
                                    │    Supabase (PostgreSQL)       │
                                    │  Sleep schedule, stage log,    │
                                    │  user profile, metrics         │
                                    └───────────────┬───────────────┘
                                                    │
                                    ┌───────────────▼───────────────┐
                                    │      Neurowake App             │
                                    │  (React Native / Expo)         │
                                    │  Set alarm · View hypnogram    │
                                    │  Dashboard · Sleep metrics     │
                                    └───────────────────────────────┘
```

**Data flow in brief:** The Beacon records a 30-second EOG epoch and streams it to the Station over BLE. The Station extracts 31 time-domain features in C, runs the embedded XGBoost model, evaluates the five-step alarm decision engine, and posts any stage transition to Supabase. The App reads the database to display the hypnogram and metrics, and writes the user's sleep schedule before bed.

---

## Repository Structure

### `/neurowake beacon` — Wearable Sensor
The Beacon is a **nRF52840** (Seeed XIAO BLE) paired with an **AD8232** analog front-end configured for EOG. It samples the eye-movement signal at 50 Hz, buffers 1,500 samples (30 seconds), then streams the buffer to the Station via BLE notifications at maximum throughput before entering a low-power sleep cycle.

Key design points:
- Fixed epoch length and sample rate — must match the training pipeline exactly
- Aggressive power management: DC-DC converter, WFI sleep pattern, sensor gating
- Pure BLE peripheral — no network access, no local inference

→ [Beacon Firmware Reference](neurowake%20beacon/README.md)

---

### `/neurowake station` — Edge Processing Hub
The Station is a **ESP32-S3** (Seeed XIAO ESP32S3) that acts as the intelligence layer of the system. On each received epoch it:

1. Converts the raw ADC buffer to double-precision floats
2. Extracts 31 features via the shared `feature_extraction.c` C library
3. Runs the embedded XGBoost model (exported as a C header)
4. Evaluates the five-step smart alarm decision engine
5. Posts stage transitions and final metrics to Supabase over HTTPS

The Station also handles BLE provisioning (WiFi credentials + Supabase JWT) via a GATT server, NTP time synchronisation, OLED status display, and I2S audio alarm output.

→ [Station Firmware Reference](neurowake%20station/README.md)

---

### `/Model` — Machine Learning Pipeline
An offline Python pipeline that produces the C-header model deployed on the Station.

**Workflow:**
1. Compiles `feature_extraction.c` as a shared library
2. Loads labeled CSV files (Neurowake Beacon data + Sleep2/NUKKUA ground-truth labels)
3. Extracts 31 features per 30-second epoch via ctypes
4. Trains Random Forest, Gradient Boosting, and XGBoost classifiers with `RandomizedSearchCV` scored by Cohen's Kappa
5. Exports the best model to a portable C header for on-device inference

**The 31 features** span statistical descriptors (mean, variance, kurtosis, skewness), complexity measures (Katz Fractal Dimension, Teager Energy Operator), and signal dynamics (Zero Crossing Rate, Waveform Length, Autocorrelation) — all computed identically in both Python (training) and C (production).

→ [ML Pipeline Reference](Model/README.md)

---

### `/database` — Cloud Data Layer
A **Supabase** (PostgreSQL) backend with Row Level Security. Three core tables:

| Table | Purpose |
|---|---|
| `user_info` | Profile data including age, used for age-adjusted alarm thresholds |
| `nights` | Sleep schedule set by the App; final metrics written by the Station at wake-up |
| `sleep_data` | High-frequency stage-transition log; reconstructed into the hypnogram by the App |

The Station authenticates via a Supabase JWT provisioned once through the App. All rows are scoped to the authenticated user.

→ [Database Reference](database/README.md)

---

## The Science: Smart Alarm Logic

### Sleep Stage Classes

| Code | Stage | Wake Difficulty | PREF Score |
|---|---|---|---|
| 0 | Awake | None | 8.0 |
| 1 | Light Sleep (N1/N2) | Very low — 1–3 min inertia | **9.5 ★** |
| 2 | Deep Sleep (N3/SWS) | High — 20–60 min inertia | 1.5 ✗ |
| 3 | REM | Moderate — 5–15 min inertia | 5.5 |

### The Five-Step Decision Engine

`shouldTriggerAlarm()` in `awakening_manager.cpp` runs once per classified epoch, in strict order:

| Step | Gate | Purpose |
|---|---|---|
| **0** | Hard deadline | Fire unconditionally at `Max_wake_up` — cannot be bypassed |
| **1** | Awakening window | Do nothing outside the user-defined smart window |
| **2** | Minimum sleep guard | Require ≥ 4 hours total sleep before any smart wake |
| **3** | SWS rebound modifier | Allow homeostatic deep sleep to complete if > 30% of TST |
| **4** | Age adjustment | Look up minimum light-sleep duration (3 min < 30 yrs; 5 min 30–60; 3 min > 60) |
| **5** | Stage preference | Trigger on Light Sleep; accept Wake; use REM only within 10 min of deadline; hard-avoid Deep Sleep |

Every threshold is traceable to peer-reviewed sleep medicine literature.

→ [Smart Alarm Research Justification](neurowake%20station/src/processing/README.md)  
→ [Smart Alarm Logic Report](neurowake_alarm_justification.docx)

---

## Documentation Index

| Document | Location |
|---|---|
| Beacon Firmware Reference | [`/neurowake beacon/README.md`](neurowake%20beacon/README.md) |
| Database Reference | [`/database/README.md`](database/README.md) |
| ML Training Pipeline Reference | [`/Model/README.md`](Model/README.md) |
| Smart Alarm Research Justification | [`/neurowake station/src/processing/README.md`](neurowake%20station/src/processing/README.md) |

---

*ECM3175 Final Year Engineering Project — Tobias Rovira — 2026*