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
7. [References](#7-references)

---

## 1. Purpose and Scope

This document provides a comprehensive academic justification for the smart alarm triggering logic implemented in the Neurowake Station firmware. Every decision threshold, guard condition, and stage-preference rule in the codebase is traced to peer-reviewed sleep medicine literature. Citations are drawn from polysomnography, chronobiology, and embedded systems literature, and are linked explicitly to the relevant source code constructs.

The document is structured to be accessible to readers without a medical or technical background while providing the implementation-level depth required for academic evaluation. Readers who want to understand the system architecture first should consult the [Station README](../neurowake%20station/README.md); readers who want the database schema context should consult the [Database Reference](../database/README.md).

---

## 2. The Problem: Sleep Inertia and Stage Physiology

Most people have experienced waking from deep, dreamless sleep to an alarm — feeling groggy, disoriented, and unable to think clearly for several minutes or longer. This phenomenon is called **sleep inertia**: the temporary impairment in cognitive and motor performance that follows awakening. It is not merely subjective — clinical research consistently demonstrates measurable deficits in reaction time, memory, and decision-making that depend directly on which stage of sleep a person is woken from (Jewett et al., 1999; Dinges et al., 1985).

Sleep is not a uniform state. During a typical night, the brain cycles through four distinct stages, each with different physiological characteristics classified by the American Academy of Sleep Medicine (AASM) using standardised criteria. Understanding these stages is the prerequisite for understanding every decision the Neurowake alarm engine makes.

### 2.1 The Four Sleep Stages

| Code | Stage Name | Neural Signature | Sleep Inertia | KSS on Wake | PREF Score |
|---|---|---|---|---|---|
| **1** | **Light Sleep (N1/N2)** | Low delta power; sleep spindles; low arousal threshold | 1–3 min | ~3–4 (fairly alert) | **9.5** |
| **0** | **Wake** | Fully conscious; no delta suppression | 0 min | ~2–3 (alert) | **8.0** |
| **3** | **REM Sleep** | Active cortex; motor inhibition; elevated arousal threshold | 5–15 min | ~4–5 (some grogginess) | **5.5** |
| **2** | **Deep Sleep (N3/SWS)** | Maximum delta waves; high arousal threshold; tissue repair | 20–60 min | ~6–8 (significant impairment) | **1.5** |

The **Karolinska Sleepiness Scale (KSS)** is a validated 1–9 clinical instrument for measuring subjective sleepiness. A score of 3–4 is described as *fairly alert*; a score of 6–8 represents *some signs of sleepiness, fighting sleep* (Åkerstedt & Gillberg, 1990). The **PREF Score** (0–10) was derived by synthesising peer-reviewed sources on inertia duration, arousal threshold, and cognitive recovery time, and quantifies how safe each stage is as an alarm trigger point.

### 2.2 Sleep Cycle Structure

Sleep progresses in recurring cycles of approximately 85–95 minutes rather than linearly through each stage. Each cycle includes a transition through light sleep, creating a periodic window where arousal is substantially easier than from deep sleep. Across the night, early cycles contain proportionally more deep sleep while later cycles shift toward lighter sleep and REM — a natural progression that makes window-based alarm triggering reliable.

This nightly architecture is directly reflected in the algorithm's Step 3, which relaxes its deep-sleep guard as the night progresses and deep sleep naturally decreases.

---

## 3. Signal Acquisition and Classification Foundation

Before any alarm decision can be made, the system must classify the user's current sleep stage. This section establishes the physiological validity of the EOG-based approach and traces the signal acquisition path to the alarm engine inputs.

### 3.1 Electrooculography (EOG) as a Sleep Stage Sensor

The [Neurowake Beacon](../neurowake%20beacon/README.md) captures a single bipolar **electrooculography (EOG)** channel at 50 Hz, collecting 1,500 samples every 30 seconds. EOG measures the electrical potential difference generated by ocular movement: the cornea carries a positive charge relative to the retina, so each movement of the eye produces a characteristic voltage waveform.

Traditional clinical sleep studies (polysomnography, PSG) use multiple simultaneous channels including EEG, EMG, and EOG. Single-channel EOG is a validated simplification for consumer-grade monitoring. Jain and Ramakrishnan (n.d.) demonstrate that a single EOG channel performs well for distinguishing sleep stages from wake in both healthy individuals and clinical populations.

### 3.2 The Classification Pipeline

Each 30-second epoch is processed by `feature_extraction.c`, which computes 31 features from the raw samples. These are passed directly to the on-device XGBoost model for classification. For implementation detail, see the [Station README](../neurowake%20station/README.md).

```mermaid
flowchart LR
    A["1500 raw samples\n(BLE stream)"] --> B["Feature extraction\n31 features"]
    B --> C["XGBoost inference\n800 trees · 4 classes"]
    C --> D["Stage output\nAwake / Light / Deep / REM"]
```

---

## 4. The Five-Step Decision Engine

Once a sleep stage is classified, `shouldTriggerAlarm()` in `awakening_manager.cpp` evaluates whether the alarm should fire. The function runs five sequential checks: each earlier step acts as a gate that must pass before the next is reached. If any gate fails, the function returns `false` and the system waits for the next 30-second epoch.

Step 0 — the hard deadline — is evaluated first and cannot be suppressed by any subsequent condition. Beyond that, the sequence moves from temporal context check, through sleep quantity and quality guards, to a final stage-preference evaluation.

```mermaid
flowchart TD
    S0{"STEP 0\nDeadline passed?"} -->|Yes — fire unconditionally| FIRE["Alarm fires"]
    S0 -->|No| S1{"STEP 1\nInside awakening window?"}
    S1 -->|No| WAIT["Wait for next epoch"]
    S1 -->|Yes| S2{"STEP 2\n4+ hours slept?"}
    S2 -->|No| WAIT
    S2 -->|Yes| S3{"STEP 3\nDeep sleep dominant\nand < 60 min deep?"}
    S3 -->|Yes| WAIT
    S3 -->|No| S4["STEP 4\nAge-adjusted minimum\nlight-sleep duration"]
    S4 --> S5{"STEP 5\nCurrent stage?"}
    S5 -->|Light Sleep| LS{"In stage ≥ min duration?"}
    S5 -->|Awake| WK{"In stage ≥ 2 min?"}
    S5 -->|REM| RM{"≤10 min to deadline\nand ≥5 min in REM?"}
    S5 -->|Deep Sleep| WAIT
    LS -->|Yes| FIRE
    LS -->|No| WAIT
    WK -->|Yes| FIRE
    WK -->|No| WAIT
    RM -->|Yes| FIRE
    RM -->|No| WAIT
```

### 4.1 Step 0 — The Hard Deadline Guarantee

The alarm must fire by `Max_wake_up` regardless of sleep stage. When the deadline is reached, `shouldTriggerAlarm()` returns `true` unconditionally — even from deep sleep. This check is evaluated first and cannot be overridden by any subsequent condition.

```cpp
int minsLeft = getMinsUntilDeadline();
if (minsLeft <= 0) {
    return true;  // Unconditional — evaluated before all other steps
}
```

`getMinsUntilDeadline()` computes the difference between the current NTP-synchronised wall time and the stored deadline, with midnight wraparound handling.

### 4.2 Step 1 — The Awakening Window Gate

The awakening window is the period before the deadline during which the alarm is permitted to fire. Outside this window, the function returns `false` immediately.

The window is derived by subtracting `Awakening_window` minutes from `Max_wake_up` when the night record is fetched. A default of 30 minutes is used, which is sufficient to capture at least one light-sleep transition on most nights. `isInAwakeningWindow()` handles windows that span midnight.

```cpp
if (!isInAwakeningWindow()) {
    return false;
}
```

### 4.3 Step 2 — The Minimum Total Sleep Guard

Even within the awakening window and in an optimal stage, the alarm will not fire if fewer than four hours of total sleep have been recorded. This prevents waking a user who fell asleep late and reached light sleep after only two to three hours — a situation where the stage may look suitable but the overall sleep quantity is insufficient.

```cpp
uint32_t totalSleepMin = (deepSleepSeconds + remSleepSeconds + lightSleepSeconds) / 60;
if (totalSleepMin < MIN_TOTAL_SLEEP_MIN) {  // 240 minutes
    return false;
}
```

### 4.4 Step 3 — The Deep Sleep Guard

In the first part of a night, deep sleep accounts for a large fraction of total sleep time. This is a normal and important phase: interrupting it before it is substantially complete leads to degraded sleep quality and next-day impairment.

This step prevents the alarm from firing while deep sleep is still clearly dominant — defined as exceeding 30% of total sleep time — and fewer than 60 minutes of deep sleep have accumulated. As the night progresses and deep sleep naturally decreases, this constraint relaxes automatically.

```cpp
uint32_t deepPercent = (deepSleepSeconds * 100UL) / (totalSleepMin * 60UL);
if (deepPercent > DEEP_DOMINANT_THRESHOLD && deepSleepSeconds < MIN_SWS_BEFORE_SMART_WAKE) {
    return false;
}
```

### 4.5 Step 4 — Age-Adjusted Threshold

The minimum time that must be spent in light sleep before the alarm fires varies with age. Younger adults tend to enter stable light sleep quickly; middle-aged adults require a slightly longer confirmation window; older adults have naturally shorter light-sleep episodes such that a longer threshold would frequently be missed.

This step looks up the user's age from the `user_info` table and selects the appropriate minimum:

| Age Group | Min Light Sleep Duration |
|---|---|
| Under 30 | 3 minutes |
| 30–60 | 5 minutes |
| Over 60 | 3 minutes |

If the user's age cannot be retrieved, the system defaults to 35, applying the more conservative 5-minute threshold.

```cpp
uint8_t getMinLightDuration(uint8_t age) {
    if (age < 30)  return 3;
    if (age <= 60) return 5;
    return 3;
}
```

### 4.6 Step 5 — Stage Preference Evaluation

The final step evaluates the classified stage against the research-backed preference hierarchy. Each case has its own trigger condition reflecting the unique physiology of that state.

#### 4.6.1 Light Sleep — Preferred Trigger (PREF Score: 9.5)

The optimal wakeup stage. Arousal threshold is at its lowest within the cycle and sleep inertia is minimal (1–3 minutes). The alarm fires once the user has been in light sleep for the age-adjusted minimum duration determined in Step 4.

```cpp
case STAGE_LIGHT_SLEEP:
    return (timeInStageMin >= minLightDur);
```

#### 4.6.2 Wake — Second-Best Trigger (PREF Score: 8.0)

Brief spontaneous wake episodes occur naturally during sleep and typically self-resolve within two minutes without the person reaching full consciousness. A 2-minute minimum ensures the detected wakefulness is genuine before the alarm fires.

```cpp
case STAGE_AWAKE:
    return (timeInStageMin >= MIN_WAKE_DURATION_MIN);
```

#### 4.6.3 REM Sleep — Last-Resort Fallback (PREF Score: 5.5)

REM sleep carries moderate sleep inertia (5–15 minutes). It is used as a trigger only when the deadline is within 10 minutes and the user has been in REM for at least 5 minutes — at which point a REM wakeup is preferable to a forced deep-sleep wakeup at the hard deadline.

```cpp
case STAGE_REM:
    return (minsLeft <= REM_FALLBACK_MARGIN_MIN && timeInStageMin >= MIN_REM_DURATION_MIN);
```

#### 4.6.4 Deep Sleep — Hard Avoidance (PREF Score: 1.5)

Deep sleep is never used as a trigger. Sleep inertia can last 20–60 minutes and arousal thresholds are at their highest. The only path to waking from deep sleep is the unconditional deadline in Step 0.

```cpp
case STAGE_DEEP_SLEEP:
    return false;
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

---

## 7. References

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