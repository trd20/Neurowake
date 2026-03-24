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

The Station is the bedside hub of Neurowake. It listens to the wearable through the night, interprets sleep patterns in real time, and decides when to wake you during the best possible moment inside your chosen wake-up window.

It also keeps a nightly record of your sleep stages and summary metrics so the app can show your hypnogram, trends, and overall sleep quality in the morning.

During setup, the app links the Station to your home network and account so everything runs automatically after that.

→ [Station Firmware Reference](neurowake%20station/README.md)

---

### Machine Learning Pipeline — `Model/`

The offline training pipeline produces the XGBoost classifier that runs on the Station.

**How it works:**
1. Raw overnight eye-movement recordings are collected from the Beacon and organized.
2. Ground-truth sleep stage labels from a reference device are aligned to each 30-second recording period.
3. Signal characteristics are extracted from the collected data, and multiple machine learning models are trained and tested to identify which one performs best.
4. The best-performing model is packaged and compiled into the Station firmware so it can run independently without needing an internet connection.

The **same `feature_extraction.c`** is used in both the training pipeline and the Station firmware, guaranteeing that features computed offline and at inference time are numerically identical.


→ [ML Training Pipeline Reference](Model/README.md)

---

### Cloud Database — `database/`

Supabase hosts a PostgreSQL database with three application tables:

| Table | Written by | Read by |
|---|---|---|
| `user_info` | App | Station (age for alarm thresholds) |
| `nights` | App (schedule) + Station (metrics) | App (dashboard) |
| `sleep_data` | Station (stage transitions) | App (hypnogram) |


→ [Database Reference](database/README.md)

---

## The Science: Smart Alarm Logic

### Sleep Stages

The system recognises four sleep stage classes:

| Code | Stage | Wake-up suitability |
|---|---|---|
| 1 | **Light Sleep (N1/N2)** | Optimal — 1–3 min inertia, low arousal threshold |
| 0 | **Wake** | Good — already aroused, negligible inertia |
| 3 | **REM** | Acceptable fallback — 5–15 min inertia |
| 2 | **Deep Sleep (N3/SWS)** | Hard avoid — 20–60 min inertia, high impairment risk |

### Five-Step Decision Engine 

The `shouldTriggerAlarm()` function runs on every stage transition in strict sequential order:

1. **Hard deadline** — if `Max_wake_up` has been reached, fire unconditionally regardless of stage.
2. **Awakening window gate** — take no action outside the user-defined window before the deadline (default 30 minutes).
3. **Minimum sleep guard** — do not trigger if total sleep time is below 4 hours, regardless of current stage.
4. **SWS rebound modifier** — if deep sleep exceeds 30% of TST and has not yet reached 60 minutes, defer to allow the homeostatic slow-wave rebound to complete.
5. **Stage preference** — trigger on Light Sleep (after age-adjusted minimum duration of 3–5 min), Wake (after 2 min), or REM as a last resort within the final 10 minutes.

Every threshold in the engine is traceable to a peer-reviewed citation. The full justification, including code-to-literature traceability, is in the research justification document below.

→ [Smart Alarm Research Justification](neurowake%20station/Smart%20Alarm%20Research.md)

---

## Documentation Index

| Document | Description |
|---|---|
| [Beacon Firmware Reference](neurowake%20beacon/README.md) | Hardware platform, acquisition pipeline, power management, BLE peripheral implementation |
| [Station Firmware Reference](neurowake%20station/README.md) | BLE central, classification pipeline, smart alarm engine, Supabase integration |
| [ML Training Pipeline Reference](Model/README.md) | Feature extraction, model training, evaluation, and firmware export |
| [Database Reference](database/README.md) | Schema, RLS policies, component access patterns, data flow |
| [Smart Alarm Research Justification](neurowake%20station/Smart%20Alarm%20Research.md) | Peer-reviewed medical literature backing for every alarm threshold and decision rule |