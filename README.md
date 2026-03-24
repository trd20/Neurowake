# Neurowake

**A wearable sleep monitoring and smart alarm system that wakes you at the right moment, not just the right time.**

---

## The Problem

Most alarm clocks fire at a fixed time, regardless of what stage of sleep you are in. Waking from deep sleep causes **sleep inertia** which is a measurable impairment in reaction time, memory, and decision-making that can last 20–60 minutes. Clinical research consistently demonstrates these deficits are stage-dependent: the same person woken from light sleep recovers cognitive function within 1–3 minutes; woken from deep sleep, they may remain significantly impaired for up to an hour (Jewett et al., 1999; Dinges et al., 1985).

## The Solution

Neurowake monitors your eye movements continuously throughout the night using an electrooculography (EOG) sensor. Every 30 seconds, a machine learning model running directly on the wearable hub classifies your current sleep stage. Within a user-defined window before your desired wake time, a five-step decision engine identifies the ideal moment to trigger the alarm — prioritising light sleep and avoiding deep sleep entirely.

No raw biometric data leaves the device for inference. The ML model is compiled into the firmware.

---

## System Architecture


```mermaid
flowchart TD
    subgraph UserEnvironment ["User Environment"]
        direction LR
        B["<b>Beacon</b><br/>nRF52840<br/>AD8232 EOG"]
        S["<b>Station</b><br/>ESP32-S3<br/><br/>Feature extraction<br/>XGBoost inference<br/>Smart alarm decision"]
        
        B -->|"BLE stream<br/>(1500 samples / ~33 s)"| S
    end

    DB["<b>Supabase</b><br/>PostgreSQL<br/><br/>Sleep schedule, stage log,<br/>user profile, metrics"]
    
    App["<b>Neurowake App</b><br/>React Native / Expo<br/><br/>Set alarm · View hypnogram<br/>Dashboard · Sleep metrics"]

    S -->|HTTPS| DB
    DB <-->|REST API| App
```

**Data flow in brief:**
1. The **Beacon** streams 1,500-sample EOG epochs over BLE every ~33 seconds.
2. The **Station** extracts 31 signal features in C, runs XGBoost inference, evaluates alarm conditions, and posts stage transitions to Supabase.
3. The **App** writes the user's sleep schedule before bed and reads stage transitions and metrics in the morning to render the hypnogram and dashboard.

---

## Repository Structure

```
neurowake/
├── neurowake beacon/     # nRF52840 wearable firmware (EOG acquisition + BLE)
├── neurowake station/    # ESP32-S3 hub firmware (ML inference + smart alarm)
├── Model/                # Offline ML training pipeline (Python + C)
├── database/             # Supabase schema and access patterns
```

### Neurowake Beacon — `neurowake beacon/`

The Beacon is a compact wearable node built on the **Seeed Studio XIAO nRF52840** with an **AD8232** analog front-end. It sits inside a sleep mask worn during the night and has one job: record and transmit eye-movement data.

Each cycle it activates the AD8232, samples the EOG signal at **50 Hz for 30 seconds** (1,500 samples), streams the epoch to the Station over BLE notifications, then enters System-ON sleep — keeping the BLE link alive while halting the CPU to ~2 mA average draw. A CR2032 coin cell lasts approximately 40–45 hours.

→ [Beacon Firmware Reference](neurowake%20beacon/README.md)

---

### Neurowake Station — `neurowake station/`

The Station is a **Seeed Studio XIAO ESP32-S3** running FreeRTOS. It acts as the intelligence layer of the system, orchestrating five sub-modules:

| Module | File | Responsibility |
|---|---|---|
| Classifier | `sleep_stage_classifier.cpp` | Feature extraction → XGBoost inference → `SleepStage` enum |
| Alarm engine | `awakening_manager.cpp` | Five-step smart alarm decision logic |
| Metrics | `sleep_metrics.cpp` | Per-night accumulator (deep, REM, light, efficiency) |
| Database | `sleep_database.cpp` | Supabase HTTPS — fetch schedule, post stages, patch metrics |
| Orchestrator | `sleep_detector.cpp` | Epoch pipeline coordinator |

The Station also handles two-phase startup: a BLE GATT server for first-boot provisioning (WiFi credentials + Supabase JWT from the App), then a BLE central role to connect and receive data from the Beacon.

→ [Station Firmware Reference](neurowake%20station/README.md)

---

### Machine Learning Pipeline — `Model/`

The offline training pipeline produces the XGBoost classifier that runs on the Station.

**How it works:**
1. Raw overnight EOG epochs are collected from the Beacon via `collection/ble_data_logger.py` and stored as CSV files.
2. Ground-truth sleep stage labels are sourced from a concurrently worn **NUKKUA (Sleep2)** device and aligned to each 30-second epoch by `data/add_labels_to_data.py`.
3. `scripts/main.py` compiles `feature_extraction.c` as a shared library, extracts **31 time-domain and complexity features** per epoch via `ctypes`, and trains Random Forest, Gradient Boosting, and XGBoost classifiers using stratified 80/20 splits with Cohen's Kappa as the selection metric.
4. The winning model is exported as `xgboost_model.json` and converted to a C header (`convert_model_to_h.py`) that is compiled directly into the Station firmware.

The **same `feature_extraction.c`** is used in both the training pipeline and the Station firmware, guaranteeing that features computed offline and at inference time are numerically identical.

The 31 features span five categories: statistical descriptors, shape and distribution measures, signal dynamics (ZRC, WAMP, Waveform Length), complexity and fractal measures (Katz FD, TEO, Log Energy Entropy), and specialised biosignal features (Mobility, Hjorth Complexity, Autocorrelation).

→ [ML Training Pipeline Reference](Model/README.md)

---

### Cloud Database — `database/`

Supabase hosts a PostgreSQL database with three application tables, all enforcing **Row Level Security** scoped to `auth.uid()`:

| Table | Written by | Read by |
|---|---|---|
| `user_info` | App | Station (age for alarm thresholds) |
| `nights` | App (schedule) + Station (metrics) | App (dashboard) |
| `sleep_data` | Station (stage transitions) | App (hypnogram) |

Only stage *transitions* are written to `sleep_data` — not every epoch — keeping the table compact while preserving full hypnogram fidelity.

→ [Database Reference](database/README.md)

---

## The Science: Smart Alarm Logic

### Sleep Stages

The system recognises four classes, consistent with AASM scoring:

| Code | Stage | Wake-up suitability |
|---|---|---|
| 1 | **Light Sleep (N1/N2)** | ★ Optimal — 1–3 min inertia, low arousal threshold |
| 0 | **Wake** | Good — already aroused, negligible inertia |
| 3 | **REM** | Acceptable fallback — 5–15 min inertia |
| 2 | **Deep Sleep (N3/SWS)** | Hard avoid — 20–60 min inertia, high impairment risk |

### Five-Step Decision Engine (`awakening_manager.cpp`)

The `shouldTriggerAlarm()` function runs on every stage transition in strict sequential order — if any step fails, evaluation stops immediately:

1. **Hard deadline** — if `Max_wake_up` has been reached, fire unconditionally regardless of stage.
2. **Awakening window gate** — take no action outside the user-defined window before the deadline (default 30 minutes).
3. **Minimum sleep guard** — do not trigger if total sleep time is below 4 hours, regardless of current stage.
4. **SWS rebound modifier** — if deep sleep exceeds 30% of TST and has not yet reached 60 minutes, defer to allow the homeostatic slow-wave rebound to complete.
5. **Stage preference** — trigger on Light Sleep (after age-adjusted minimum duration of 3–5 min), Wake (after 2 min), or REM as a last resort within the final 10 minutes.

Every threshold in the engine is traceable to a peer-reviewed citation. The full justification, including code-to-literature traceability, is in the research justification document below.

→ [Smart Alarm Research Justification](neurowake%20station/src/processing/README.md)

---

## Documentation Index

| Document | Description |
|---|---|
| [Beacon Firmware Reference](neurowake%20beacon/README.md) | Hardware platform, acquisition pipeline, power management, BLE peripheral implementation |
| [Station Firmware Reference](neurowake%20station/README.md) | BLE central, classification pipeline, smart alarm engine, Supabase integration |
| [ML Training Pipeline Reference](Model/README.md) | Feature extraction, model training, evaluation, and firmware export |
| [Database Reference](database/README.md) | Schema, RLS policies, component access patterns, data flow |
| [Smart Alarm Research Justification](neurowake%20station/src/processing/README.md) | Peer-reviewed medical literature backing for every alarm threshold and decision rule |