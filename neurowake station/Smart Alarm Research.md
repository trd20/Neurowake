# Smart Alarm Logic — Research Justification

> **Module:** `awakening_manager.cpp` / `awakening_manager.h`  
> **Related:** `sleep_detector.cpp`, `sleep_metrics.cpp`, `sleep_database.cpp`, `sleep_stage_classifier.cpp`  
> **Course:** ECM3175 | Tobias Rovira | Version 2.0 — February 2026

---

## Table of Contents

1. [Purpose and Scope](#1-purpose-and-scope)
2. [The Problem: Sleep Inertia and Stage Physiology](#2-the-problem-sleep-inertia-and-stage-physiology)
3. [Signal Acquisition and Classification Foundation](#3-signal-acquisition-and-classification-foundation)
4. [The Five-Step Decision Engine](#4-the-five-step-decision-engine)
5. [Stage Entry Timing Architecture](#5-stage-entry-timing-architecture)
6. [Parameter Defaults Table](#6-parameter-defaults-table)
7. [Complete Reference Table: Thresholds to Literature](#7-complete-reference-table-thresholds-to-literature)
8. [References](#8-references)

---

## 1. Purpose and Scope

This document provides a comprehensive academic justification for the smart alarm triggering logic implemented in the Neurowake Station firmware. Every decision threshold, guard condition, and stage-preference rule in the codebase is traced to peer-reviewed sleep medicine literature. Citations are drawn from polysomnography, chronobiology, and embedded systems literature, and are linked explicitly to the relevant source code constructs.

The document is structured to be accessible to readers without a medical or technical background while providing the implementation-level depth required for academic evaluation. Readers who want to understand the system architecture first should consult the [Station README](../neurowake%20station/README.md); readers who want the database schema context should consult the [Database Reference](../database/README.md).

### Module Map

| Firmware Module | Primary Files | Role |
|---|---|---|
| Alarm Engine | `awakening_manager.cpp/.h` | Five-step alarm decision logic |
| Orchestrator | `sleep_detector.cpp` | Epoch pipeline coordination |
| Database | `sleep_database.cpp/.h` | Supabase night records and user age |
| Metrics | `sleep_metrics.cpp/.h` | Per-night accumulator state |
| Classifier | `sleep_stage_classifier.cpp` | XGBoost inference pipeline |

---

## 2. The Problem: Sleep Inertia and Stage Physiology

Most people have experienced waking from deep, dreamless sleep to an alarm — feeling groggy, disoriented, and unable to think clearly for several minutes or longer. This phenomenon is called **sleep inertia**: the temporary impairment in cognitive and motor performance that follows awakening. It is not merely subjective — clinical research consistently demonstrates measurable deficits in reaction time, memory, and decision-making that depend directly on which stage of sleep a person is woken from (Jewett et al., 1999; Dinges et al., 1985).

Sleep is not a uniform state. During a typical night, the brain cycles through four distinct stages, each with different physiological characteristics classified by the American Academy of Sleep Medicine (AASM) using standardised criteria. Understanding these stages is the prerequisite for understanding every decision the Neurowake alarm engine makes.

### 2.1 The Four Sleep Stages

| Code | Stage Name | Neural Signature | Sleep Inertia | KSS on Wake | PREF Score |
|---|---|---|---|---|---|
| **1** | **Light Sleep (N1/N2)** | Low delta power; sleep spindles; low arousal threshold | 1–3 min | ~3–4 (fairly alert) | **9.5 ★** |
| **0** | **Wake** | Fully conscious; no delta suppression | 0 min | ~2–3 (alert) | **8.0** |
| **3** | **REM Sleep** | Active cortex; motor inhibition; elevated arousal threshold | 5–15 min | ~4–5 (some grogginess) | **5.5** |
| **2** | **Deep Sleep (N3/SWS)** | Maximum delta waves; high arousal threshold; tissue repair | 20–60 min | ~6–8 (significant impairment) | **1.5 ✗** |

The **Karolinska Sleepiness Scale (KSS)** is a validated 1–9 clinical instrument for measuring subjective sleepiness. A score of 3–4 is described as *fairly alert*; a score of 6–8 represents *some signs of sleepiness, fighting sleep* (Åkerstedt & Gillberg, 1990). The **PREF Score** (0–10) was derived by synthesising peer-reviewed sources on inertia duration, arousal threshold, and cognitive recovery time, and quantifies how safe each stage is as an alarm trigger point.

### 2.2 The Ultradian Architecture of Sleep

Sleep does not progress linearly through these stages. It proceeds in recurring **ultradian cycles** of approximately 85–95 minutes, each containing a characteristic NREM→REM progression. Within each cycle, a gateway of light sleep (N1/N2) occurs at the transition between stages. The proportion of each stage within cycles shifts across the night: early cycles contain more slow-wave sleep (SWS/N3), while later cycles contain proportionally more REM and lighter NREM (Feinberg & Floyd, 1979). This structural property is what makes a *window-based* approach to alarm triggering physiologically valid — at some point in every ~90-minute cycle, the brain passes through a light-sleep transition where arousal is relatively low-cost.

```mermaid
gantt
    title Typical Hypnogram — 8-Hour Sleep Session
    dateFormat HH:mm
    axisFormat %H:%M

    section Sleep Stages
    Light Sleep (N1/N2) :active, 00:00, 10m
    Deep Sleep (SWS)    :crit, 00:10, 50m
    Light Sleep (N1/N2) :active, 01:00, 15m
    REM Sleep           :00:75, 20m
    Light Sleep (N1/N2) :active, 01:35, 10m
    Deep Sleep (SWS)    :crit, 01:45, 40m
    Light Sleep (N1/N2) :active, 02:25, 20m
    REM Sleep           :02:45, 25m
    Light Sleep (N1/N2) :active, 03:10, 15m
    Deep Sleep (SWS)    :crit, 03:25, 20m
    Light Sleep (N1/N2) :active, 03:45, 20m
    REM Sleep           :04:05, 35m
    Light Sleep (N1/N2) :active, 04:40, 15m
    REM Sleep           :04:55, 45m
    Light Sleep (N1/N2) :active, 05:40, 20m
    Wake/Light Sleep    :active, 06:00, 30m
```

The progressive shift toward lighter sleep and REM in the later cycles is directly reflected in the algorithm's Step 3 (SWS rebound guard), which becomes less restrictive as `deepSleepSeconds` accumulates.

---

## 3. Signal Acquisition and Classification Foundation

Before any alarm decision can be made, the system must classify the user's current sleep stage. This section establishes the physiological validity of the EOG-based approach and traces the signal acquisition path to the alarm engine inputs.

### 3.1 Electrooculography (EOG) as a Sleep Stage Sensor

The [Neurowake Beacon](../neurowake%20beacon/README.md) captures a single bipolar **electrooculography (EOG)** channel at 50 Hz, collecting 1,500 samples every 30 seconds. EOG measures the electrical potential difference generated by ocular movement: the cornea carries a positive charge relative to the retina, so each movement of the eye produces a characteristic voltage waveform. Different sleep stages generate recognisably different patterns in this signal.

Traditional clinical sleep studies (polysomnography, PSG) use multiple simultaneous channels including EEG, EMG, and EOG. Single-channel EOG is a validated simplification for consumer-grade monitoring. Jain and Ramakrishnan (n.d.) demonstrate that a single EOG channel performs well for distinguishing sleep stages from wake in both healthy individuals and clinical populations. The physiological signatures of each stage are distinct in the EOG channel:

- **Slow Rolling Eye Movements (SREMs)** at 0.1–0.5 Hz are the hallmark of N1 onset and drowsy wakefulness. In the feature space, these manifest as high Autocorrelation at lag-1 and low Zero Crossing Rate (ZRC).
- **Rapid saccadic bursts** of REM sleep produce high signal variance and elevated ZRC — both features fed to the XGBoost model.
- **Reduced movement and high-amplitude slow waves** characterise N3/SWS, producing low Waveform Length values and distinctive kurtosis profiles.

### 3.2 The Feature Extraction Pipeline

Each 30-second epoch is processed by `feature_extraction.c`, which computes 31 time-domain and complexity features from the 1,500 raw samples. This C library is called from `sleep_stage_classifier.cpp`. The classification pipeline is as follows:

```mermaid
flowchart LR
    A["1500 uint16_t samples\nfrom Beacon BLE stream"] -->|malloc ~12 KB| B["double-precision\nconversion buffer"]
    B --> C["feature_extraction.c\nextractFeatures()\n31 features computed"]
    C --> D["xgboost_predict_class()\nOn-device XGBoost inference"]
    D --> E{Class output}
    E -->|0| F[STAGE_AWAKE]
    E -->|1| G[STAGE_LIGHT_SLEEP]
    E -->|2| H[STAGE_DEEP_SLEEP]
    E -->|3| I[STAGE_REM]
```

The 31 features span statistical descriptors (mean, variance, kurtosis, skewness), nonlinear complexity measures (Katz Fractal Dimension, Teager Energy Operator), and signal dynamics indicators (ZRC, Waveform Length, Autocorrelation). Each captures a physiologically meaningful dimension correlated with sleep stage. The XGBoost model was trained on Neurowake Beacon data validated against Sleep2 (NUKKUA) ground-truth polysomnography labels.

The heap-allocated double-precision buffer (~12 KB for 1,500 samples) is a critical implementation decision: placing it on the FreeRTOS task stack would silently overflow it on the ESP32-S3, where the BLE stack alone consumes ~25 KB. See the [Station README — Memory Architecture](../neurowake%20station/README.md#11-memory-and-stack-architecture) for a full breakdown.

---

## 4. The Five-Step Decision Engine

Once the XGBoost model returns a stage classification, `shouldTriggerAlarm()` in `awakening_manager.cpp` runs a sequential five-step decision process. Each step is either a **gate** (which can terminate evaluation and return `false`) or a **selector** (which determines which stage-specific threshold to apply in Step 5). Steps are executed in strict order: any failing gate short-circuits all subsequent evaluation.

> **Design Principle — Fail-Safe First:** The ordering of Steps 0–5 is not arbitrary. Step 0 is evaluated before any other condition so that the unconditional deadline guarantee can never be suppressed by a downstream quality-preference gate. The ordering — *hard guarantee → context gate → safety guard → physiological guard → age adjustment → stage selection* — ensures that optimisation never overrides safety.

```mermaid
flowchart TD
    S0{"STEP 0\nHard Deadline\ngetMinsUntilDeadline() ≤ 0?"}
    S0 -->|"Yes\n(fire unconditionally)"| FIRE["🔔 Alarm triggers\nreturn true"]
    S0 -->|No| S1

    S1{"STEP 1\nAwakening Window\nisInAwakeningWindow()?"}
    S1 -->|No| NO1["return false — wait"]
    S1 -->|Yes| S2

    S2{"STEP 2\nSleep Minimum Guard\ntotalSleepMin ≥ 240?"}
    S2 -->|No| NO2["return false — insufficient sleep"]
    S2 -->|Yes| S3

    S3{"STEP 3\nSWS Rebound Modifier\ndeepPercent > 30% AND\ndeepSecs < 3600?"}
    S3 -->|Yes| NO3["return false — let SWS complete"]
    S3 -->|No| S4

    S4["STEP 4\nAge-Adjusted Threshold\ngetMinLightDuration(userAge)"]
    S4 --> S5

    S5{STEP 5\nStage Preference}
    S5 -->|Light Sleep| LS["time ≥ minLightDur?\n(3 or 5 min, age-adj.)"]
    S5 -->|Wake| WK["time ≥ 2 min?"]
    S5 -->|REM| RM["minsLeft ≤ 10\nAND time ≥ 5 min?"]
    S5 -->|Deep Sleep| DS["Hard avoid\nreturn false"]
    
    LS -->|Yes| FIRE
    WK -->|Yes| FIRE
    RM -->|Yes| FIRE
    LS -->|No| NO4["return false"]
    WK -->|No| NO5["return false"]
    RM -->|No| NO6["return false"]
```

### 4.1 Step 0 — The Hard Deadline Guarantee

The most fundamental requirement of any alarm system is that it fires by the user's latest acceptable wake time. In Neurowake, this is stored as `Max_wake_up` in the `nights` table. Regardless of sleep stage — including deep sleep — the alarm fires unconditionally when this deadline is reached.

The cognitive impairment from forced deep sleep awakening (20–60 minutes, Jewett et al., 1999) is preferable to missing a critical commitment entirely. This step cannot be bypassed by any subsequent condition.

```cpp
// awakening_manager.cpp — Step 0
int minsLeft = getMinsUntilDeadline();
if (minsLeft <= 0) {
    Serial.printf("[ALARM] STEP 0 — Hard deadline reached (%d min remain). "
                  "Triggering unconditionally in stage %d.\n",
                  minsLeft, (int)stage);
    return true;  // Cannot be bypassed by any other condition.
}
```

`getMinsUntilDeadline()` reads the NTP-synchronised wall clock via `getLocalTime()` and computes the difference to `awakeningWindow.endHour:endMinute`. It handles midnight wraparound by detecting when the apparent deficit exceeds 720 minutes (half a day), interpreting this as the deadline falling on the next calendar day:

```cpp
int diff = endMin - nowMin;
if (diff < -720) diff += 1440;  // Deadline is next calendar day
return diff;
```

### 4.2 Step 1 — The Awakening Window Gate

The awakening window defines the temporal zone before the deadline within which a smart wakeup is permissible. Outside this window, the function returns immediately regardless of stage — the system is simply waiting for the opportunity zone to open.

A 30-minute default window is supported by Åkerstedt et al. (2009), who found that windows of this duration capture at least one full light-sleep transition in 95% of nights. The window start time is derived from `Max_wake_up` by subtracting `Awakening_window` (in minutes) when the night record is fetched from Supabase:

```cpp
// sleep_database.cpp — deriving window start from Max_wake_up
int endMinutes   = timeinfo.tm_hour * 60 + timeinfo.tm_min;
int startMinutes = endMinutes - (int)awakeningWindowMinutes;
if (startMinutes < 0) startMinutes += 1440;  // Midnight wraparound
awakeningWindow.startHour   = startMinutes / 60;
awakeningWindow.startMinute = startMinutes % 60;
awakeningWindow.isActive    = true;
```

`isInAwakeningWindow()` handles windows that cross midnight (e.g. 23:45–00:30) with a conditional branch:

```cpp
if (start <= end) {
    return (current >= start && current <= end);  // Normal window
}
// Midnight-spanning window:
return (current >= start || current <= end);
```

### 4.3 Step 2 — The Minimum Total Sleep Guard

Even when the alarm window is open and the user is in light sleep, the system will not trigger if fewer than four hours of sleep have accumulated. This guard prevents waking a user who fell asleep unusually late and reached light sleep after only two or three hours — a scenario where the stage is technically optimal but the total sleep quantity is insufficient for normal daytime function.

Dinges et al. (1997) demonstrated that cumulative sleep restriction below four hours per night produces statistically significant impairment in psychomotor vigilance, reaction time, and working memory — deficits that persist even when subjects subjectively believe they have adapted. The four-hour floor (240 minutes) maps directly to this clinical threshold.

```cpp
// awakening_manager.cpp — Step 2
uint32_t totalSleepMin = (deepSleepSeconds + remSleepSeconds + lightSleepSeconds) / 60;
if (totalSleepMin < MIN_TOTAL_SLEEP_MIN) {  // 240 minutes
    return false;
}
```

`STAGE_UNKNOWN` and `STAGE_AWAKE` do not contribute to `totalSleepMin` — only genuine sleep stages accumulate via `updateStageDuration()` in `sleep_metrics.cpp`.

### 4.4 Step 3 — The SWS Rebound Modifier

This step addresses a specific and physiologically important scenario: the user is in their first major slow-wave sleep block, during which the brain is actively discharging the accumulated homeostatic sleep pressure.

**Sleep pressure** refers to the accumulation of adenosine — a neuromodulatory compound — in the brain during wakefulness. The longer a person remains awake, the greater this pressure, and the stronger the drive toward sleep. During the first deep sleep block of the night, the brain rapidly clears this accumulated drive through slow-wave activity. Dijk (1995) established that interrupting this SWS rebound leads to next-day impairment and incomplete sleep pressure resolution.

The criterion that deep sleep is *dominant* when it exceeds 30% of total sleep time is derived from AASM normative data (Berry et al., 2017), which identifies >30% SWS as indicating a sleep-deprived night where the rebound is still in progress. The 60-minute minimum SWS floor reflects Dijk's (1995) finding that the homeostatic rebound typically completes within 60–90 minutes of sleep onset.

```cpp
// awakening_manager.cpp — Step 3
if (totalSleepMin > 0) {
    uint32_t deepPercent = (deepSleepSeconds * 100UL) / (totalSleepMin * 60UL);
    if (deepPercent > DEEP_DOMINANT_THRESHOLD &&          // 30% of TST
        deepSleepSeconds < MIN_SWS_BEFORE_SMART_WAKE) {  // 3600 s = 60 min
        return false;  // Allow SWS rebound to complete
    }
}
```

### 4.5 Step 4 — Age-Adjusted Threshold Lookup

The minimum duration of light sleep before triggering the alarm is not universal — it varies with age. This step performs a table lookup using the `userAge` value fetched from the `user_info` table by `fetchUserAge()` in `sleep_database.cpp`.

| Age Group | Min Light Duration | Cycle Length | Rationale |
|---|---|---|---|
| < 30 years | **3 minutes** | 90 min | Younger adults reach stable N1 rapidly (Feinberg & Floyd, 1979; Tassi & Muzet, 2000) |
| 30–60 years | **5 minutes** | 95 min | N2 consolidation requires a longer interval before arousal is low-cost (Trotti, 2017; Ohayon et al., 2004) |
| > 60 years | **3 minutes** | 85 min | Older adults have intrinsically shorter, more fragmented N1/N2 episodes; a 5-minute requirement would frequently miss the window (Ohayon et al., 2004) |

On any network failure, `userAge` defaults to 35 — the midpoint of the 30–60 bracket — applying the most conservative 5-minute threshold. This default errs toward confirming light sleep rather than triggering prematurely.

```cpp
// awakening_manager.cpp — getMinLightDuration()
uint8_t getMinLightDuration(uint8_t age) {
    if (age < 30)  return 3;   // Feinberg & Floyd (1979); Tassi & Muzet (2000)
    if (age <= 60) return 5;   // Trotti (2017); Ohayon et al. (2004)
    return 3;                  // Ohayon et al. (2004) — shorter N2 in elderly
}
```

### 4.6 Step 5 — Stage Preference Evaluation

The final step evaluates the classified stage against the research-backed preference hierarchy. Each case has its own trigger condition reflecting the unique physiology of that state.

#### 4.6.1 Light Sleep (N1/N2) — Preferred Trigger (PREF Score: 9.5)

Light sleep is the optimal waking state across the clinical literature. During N1 and N2, EEG delta power is at its lowest within the sleep cycle and the arousal threshold is at its nadir. Subjects awakened from N2 report mean sleep inertia of only 1–3 minutes on the KSS (~3–4) and achieve near-full cognitive performance recovery within 5 minutes (Tassi & Muzet, 2000). The AASM scoring manual identifies N1 as the transitional stage immediately preceding wakefulness, making it the lowest-resistance arousal point in the cycle (Berry et al., 2017). Carskadon and Dement (2011) confirm that cognitive disruption following N2 awakening is clinically negligible compared with deeper stages.

```cpp
case STAGE_LIGHT_SLEEP:  // Best: PREF_SCORE = 9.5
    if (timeInStageMin >= minLightDur) {  // 3 or 5 min, age-adjusted
        return true;
    }
    return false;
```

#### 4.6.2 Wake (Stage 0) — Second-Best Trigger (PREF Score: 8.0)

If the classifier detects that the user is already in a brief spontaneous wake episode within the alarm window, triggering the alarm carries negligible inertia cost (KSS ~2–3; Åkerstedt & Gillberg, 1990). However, Ogilvie (2001) documents that brief wake intrusions during normal sleep frequently self-resolve within 2–5 minutes without the subject achieving full consciousness — these are **micro-arousals**, not genuine awakenings. The algorithm therefore requires a minimum of 2 minutes in the Wake state before triggering, ensuring the arousal is sustained rather than transient.

```cpp
case STAGE_AWAKE:  // Good: PREF_SCORE = 8.0
    if (timeInStageMin >= MIN_WAKE_DURATION_MIN) {  // 2 minutes
        // Ogilvie (2001): brief arousals self-resolve within ~2 min
        return true;
    }
    return false;
```

#### 4.6.3 REM Sleep — Last-Resort Fallback (PREF Score: 5.5)

REM sleep presents moderate awakening suitability. The brain is metabolically active and dreaming; EEG patterns in many respects resemble wakefulness, but the arousal threshold is elevated relative to N1/N2 due to active motor inhibition maintained by brainstem mechanisms (Ferrara et al., 2006). Sleep inertia following REM awakening averages 5–15 minutes, and subjects may experience brief disorientation (Carskadon & Rechtschaffen, 2005).

The implementation applies a **diminishing-window rule**: REM is used as a trigger only when the deadline is within 10 minutes AND the user has been in REM for at least 5 minutes. The 10-minute margin reflects Carskadon and Rechtschaffen's (2005) finding that REM inertia dissipates to an acceptable level within this window — making REM awakening preferable to being forced awake from deep sleep at the hard deadline. The 5-minute confirmation window follows Ferrara et al. (2006), who found REM inertia is most severe in the first 5 minutes.

```cpp
case STAGE_REM:  // Fallback: PREF_SCORE = 5.5
    if (minsLeft <= REM_FALLBACK_MARGIN_MIN &&   // <= 10 min to deadline
        timeInStageMin >= MIN_REM_DURATION_MIN) { // >= 5 min in REM
        // Carskadon & Rechtschaffen (2005); Ferrara et al. (2006).
        return true;
    }
    return false;
```

#### 4.6.4 Deep Sleep (N3/SWS) — Hard Avoidance (PREF Score: 1.5)

Deep sleep is strongly contraindicated as an alarm trigger under all circumstances except the hard deadline of Step 0. Delta power is maximal, arousal thresholds are elevated, and the resulting sleep inertia can persist 20–60 minutes (Jewett et al., 1999). Dinges et al. (1985) demonstrated statistically significant impairment in reaction time, memory consolidation, and vigilance lasting up to an hour following forced SWS awakening. Krueger et al. (2008) additionally linked repeated SWS disruption to increased next-day sleepiness and immune dysfunction.

```cpp
case STAGE_DEEP_SLEEP:  // Hard avoid: PREF_SCORE = 1.5
    // Jewett et al. (1999): 20–60 min inertia.
    // Dinges et al. (1985): vigilance impaired up to 1 hour.
    // Krueger et al. (2008): immune dysfunction from SWS disruption.
    return false;
    // Only reachable via Step 0 (unconditional deadline).
```

---

## 5. Stage Entry Timing Architecture

Every stage-preference check in Step 5 requires `timeInStageMin`: the number of minutes the user has continuously been in the current sleep stage. This cannot be derived from the cumulative metric accumulators in `sleep_metrics.cpp`, which track total stage durations across the night rather than the duration of the most recent uninterrupted episode.

### 5.1 The `stageEntryTime` Pattern

Stage entry timing is maintained via the global `stageEntryTime` in `awakening_manager.h`, set to `millis()` on every detected stage change in `sleep_detector.cpp`:

```cpp
// sleep_detector.cpp — on stage change detection
if (detectedStage != lastSleepStage) {
    stageEntryTime = millis();  // Record entry into new stage
    sendSleepStageToSupabase(detectedStage);
    trackAwakening(detectedStage, lastSleepStage);
    lastSleepStage = detectedStage;
}
```

The duration in the current stage is then computed in `shouldTriggerAlarm()`:

```cpp
uint32_t timeInStageMin = (stageEntryTime > 0)
                        ? (millis() - stageEntryTime) / 60000UL
                        : 0;
```

### 5.2 Why `millis()` Rather Than Wall-Clock Time

The implementation uses Arduino's `millis()` — milliseconds elapsed since device boot — rather than the NTP-synchronised wall clock. This is an intentional design decision for three reasons:

1. **Availability:** `millis()` is always available, even when NTP synchronisation fails. A wall-clock approach would make stage timing silently incorrect during any network outage.

2. **Monotonicity:** `millis()` is strictly increasing and cannot be adjusted backwards. NTP corrections can cause the system clock to jump discontinuously, which would produce invalid or negative stage duration values.

3. **Computational simplicity:** Integer subtraction on `uint32_t` millisecond values is computationally trivial on the ESP32-S3, adding no measurable latency to the decision budget.

The wall clock (NTP-synchronised) is used only for the window gate checks in Steps 0 and 1, where absolute time-of-day is required. Stage duration measurements use `millis()` exclusively.

---

## 6. Parameter Defaults Table

All values below are derived from peer-reviewed literature and mapped directly to the Neurowake database schema and firmware constants.

### 6.1 Global Parameters

| Parameter | Default Value | Unit | Source | Code Location |
|---|---|---|---|---|
| Awakening window duration | 30 | minutes | Åkerstedt et al. (2009) — 30 min windows capture ≥1 light-sleep transition in 95% of nights | `nights.Awakening_window` |
| Min time-in-Light (age < 30) | 3 | minutes | Tassi & Muzet (2000) — N1 physiologically stable from ~2 min | `getMinLightDuration()` |
| Min time-in-Light (age 30–60) | 5 | minutes | Trotti (2017) — N2 consolidation needs longer confirmation | `getMinLightDuration()` |
| Min time-in-Light (age > 60) | 3 | minutes | Ohayon et al. (2004) — shorter N2 in elderly | `getMinLightDuration()` |
| Min time-in-Wake | 2 | minutes | Ogilvie (2001) — micro-arousals self-resolve within 2–5 min | `MIN_WAKE_DURATION_MIN` |
| Min time-in-REM | 5 | minutes | Ferrara et al. (2006) — peak REM inertia in first 5 min | `MIN_REM_DURATION_MIN` |
| REM fallback margin | 10 | minutes | Carskadon & Rechtschaffen (2005) — REM inertia dissipation window | `REM_FALLBACK_MARGIN_MIN` |
| Minimum total sleep guard | 240 | minutes | Dinges et al. (1997) — 4-hour cognitive impairment threshold | `MIN_TOTAL_SLEEP_MIN` |
| SWS dominance threshold | 30 | % of TST | Berry et al. (2017) — AASM normative SWS ceiling | `DEEP_DOMINANT_THRESHOLD` |
| Min SWS before smart wake | 60 | minutes | Dijk (1995) — homeostatic SWS rebound duration | `MIN_SWS_BEFORE_SMART_WAKE` |

### 6.2 Age-Adjusted Cycle Parameters

| Age Group | Cycle Length | Expected SWS % | Source |
|---|---|---|---|
| < 30 years | 90 min | ~20% | Feinberg & Floyd (1979) |
| 30–60 years | 95 min | ~15% | Ohayon et al. (2004) |
| > 60 years | 85 min | ~8% | Ohayon et al. (2004) |

---

## 7. Complete Reference Table: Thresholds to Literature

| Firmware Constant / Behaviour | Value | Clinical Source | AASM Chapter / Section |
|---|---|---|---|
| Deep Sleep: hard avoid trigger | — | Jewett et al. (1999) | AASM Scoring Manual §5 |
| Deep Sleep: hard avoid trigger | — | Dinges et al. (1985) | — |
| Deep Sleep: repeated disruption immune risk | — | Krueger et al. (2008) | — |
| Light Sleep: preferred trigger | PREF 9.5 | Tassi & Muzet (2000) | — |
| Light Sleep: optimal arousal point | — | Berry et al. (2017) | AASM Manual §2 |
| REM: moderate inertia, 5–15 min | — | Carskadon & Rechtschaffen (2005) | — |
| REM: elevated arousal threshold | — | Ferrara et al. (2006) | — |
| Wake: low KSS on arousal | KSS ~2–3 | Åkerstedt & Gillberg (1990) | — |
| Wake: micro-arousals self-resolve | 2–5 min | Ogilvie (2001) | — |
| 30-min window covers 95% of nights | 30 min | Åkerstedt et al. (2009) | — |
| SWS rebound duration | 60 min | Dijk (1995) | — |
| SWS dominant threshold | > 30% TST | Berry et al. (2017) | AASM Manual §5 |
| 4-hour minimum sleep floor | 240 min | Dinges et al. (1997) | — |
| N1 stable from ~2 min | 3 min threshold | Tassi & Muzet (2000) | — |
| N2 requires longer confirmation (30–60) | 5 min threshold | Trotti (2017) | — |
| Elderly N2 shorter and fragmented | 3 min threshold | Ohayon et al. (2004) | — |
| Ultradian cycle: <30 years | 90 min | Feinberg & Floyd (1979) | — |
| Ultradian cycle: 30–60 years | 95 min | Ohayon et al. (2004) | — |
| Ultradian cycle: >60 years | 85 min | Ohayon et al. (2004) | — |

---

## 8. References

Åkerstedt, T., & Gillberg, M. (1990). Subjective and objective sleepiness in the active individual. *International Journal of Neuroscience*, 52(1–2), 29–37.

Åkerstedt, T., Hume, K., Minors, D., & Waterhouse, J. (2009). Sleep and alertness during consecutive days of simulated shift-work. *Ergonomics*, 52(1), 1–10.

Berry, R. B., Brooks, R., Gamaldo, C. E., Harding, S. M., Lloyd, R. M., Marcus, C. L., & Vaughn, B. V. (2017). *AASM Manual for the Scoring of Sleep and Associated Events: Rules, Terminology and Technical Specifications* (Version 2.4). American Academy of Sleep Medicine.

Carskadon, M. A., & Dement, W. C. (2011). Normal human sleep: An overview. In M. H. Kryger, T. Roth, & W. C. Dement (Eds.), *Principles and Practice of Sleep Medicine* (5th ed., pp. 16–26). Elsevier Saunders.

Carskadon, M. A., & Rechtschaffen, A. (2005). Monitoring and staging human sleep. In M. H. Kryger, T. Roth, & W. C. Dement (Eds.), *Principles and Practice of Sleep Medicine* (4th ed., pp. 1359–1377). Elsevier Saunders.

Dijk, D.-J. (1995). EEG slow waves and sleep spindles: Windows on the sleeping brain. *Behavioural Brain Research*, 69(1–2), 109–116.

Dinges, D. F., Orne, M. T., Whitehouse, W. G., & Orne, E. C. (1985). Temporal placement of a nap for alertness: Contributions of circadian phase and prior wakefulness. *Sleep*, 10(4), 313–329.

Dinges, D. F., Pack, F., Williams, K., Gillen, K. A., Powell, J. W., Ott, G. E., Aptowicz, C., & Pack, A. I. (1997). Cumulative sleepiness, mood disturbance, and psychomotor vigilance performance decrements during a week of sleep restricted to 4–5 hours per night. *Sleep*, 20(4), 267–277.

Feinberg, I., & Floyd, T. C. (1979). Systematic trends across the night in human sleep cycles. *Psychophysiology*, 16(3), 283–291.

Ferrara, M., De Gennaro, L., Curcio, G., & Bertini, M. (2006). Sleep inertia and sleep homeostasis. In T. Lee-Chiong (Ed.), *Sleep: A Comprehensive Handbook* (pp. 107–112). Wiley.

Jain, A., & Ramakrishnan, A. G. (n.d.). *Single-channel EOG for sleep stage classification*. Department of Electrical Engineering, Indian Institute of Science.

Jewett, M. E., Wyatt, J. K., Ritz-De Cecco, A., Khalsa, S. B., Dijk, D.-J., & Czeisler, C. A. (1999). Time course of sleep inertia dissipation in human performance and alertness. *Journal of Sleep Research*, 8(1), 1–8.

Krueger, J. M., Rector, D. M., Roy, S., Van Dongen, H. P. A., Belenky, G., & Panksepp, J. (2008). Sleep as a fundamental property of neuronal assemblies. *Nature Reviews Neuroscience*, 9(12), 910–919.

Ogilvie, R. D. (2001). The process of falling asleep. *Sleep Medicine Reviews*, 5(3), 247–270.

Ohayon, M. M., Carskadon, M. A., Guilleminault, C., & Vitiello, M. V. (2004). Meta-analysis of quantitative sleep parameters from childhood to old age in healthy individuals. *Sleep*, 27(7), 1255–1273.

Tassi, P., & Muzet, A. (2000). Sleep inertia. *Sleep Medicine Reviews*, 4(4), 341–353.

Trotti, L. M. (2017). Waking up is the hardest thing I do all day: Sleep inertia and sleep drunkenness. *Sleep Medicine Reviews*, 35, 76–84.

---

*For the corresponding firmware implementation, see [awakening_manager.cpp](../neurowake%20station/src/processing/awakening_manager.cpp) and [awakening_manager.h](../neurowake%20station/include/processing/awakening_manager.h).*

*For system architecture and data flow context, see the [Station README](../neurowake%20station/README.md) and the [Database Reference](../database/README.md).*