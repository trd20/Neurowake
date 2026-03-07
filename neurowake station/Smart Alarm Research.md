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
5. [Parameter Defaults Table](#6-parameter-defaults-table)
6. [References](#7-references)

---

## 1. Purpose and Scope

This document provides a comprehensive academic justification for the smart alarm triggering logic implemented in the Neurowake Station firmware. Every decision threshold, guard condition, and stage-preference rule in the codebase is traced to peer-reviewed sleep medicine literature. Citations are drawn from polysomnography, chronobiology, and embedded systems literature, and are linked explicitly to the relevant source code constructs.

---

## 2. Sleep Inertia and the Four Sleep Stages

**Sleep inertia** is the temporary impairment in cognitive and motor performance that follows awakening (Jewett et al., 1999; Dinges et al., 1985). The severity of sleep inertia depends directly on which sleep stage a person is woken from.

During a night, the brain cycles through four distinct stages. The table below summarises their characteristics and relative wakeup suitability:

| Code | Stage Name | Neural Signature | Sleep Inertia | KSS on Wake | PREF Score |
|---|---|---|---|---|---|
| **1** | **Light Sleep (N1/N2)** | Low delta power; sleep spindles; low arousal threshold | 1–3 min | ~3–4 (fairly alert) | **9.5** |
| **0** | **Wake** | Fully conscious; no delta suppression | 0 min | ~2–3 (alert) | **8.0** |
| **3** | **REM Sleep** | Active cortex; motor inhibition; elevated arousal threshold | 5–15 min | ~4–5 (some grogginess) | **5.5** |
| **2** | **Deep Sleep (N3/SWS)** | Maximum delta waves; high arousal threshold; tissue repair | 20–60 min | ~6–8 (significant impairment) | **1.5** |

The **Karolinska Sleepiness Scale (KSS)** is a validated 1–9 clinical instrument for measuring subjective sleepiness. A score of 3–4 is described as *fairly alert*; a score of 6–8 represents *some signs of sleepiness, fighting sleep* (Åkerstedt & Gillberg, 1990). The **PREF Score** (0–10) was derived by synthesising peer-reviewed sources on inertia duration, arousal threshold, and cognitive recovery time, and quantifies how safe each stage is as an alarm trigger point.

---

## 3. Signal Acquisition and Classification Foundation

Before any alarm decision can be made, the system must classify the user's current sleep stage. This section establishes the physiological validity of the EOG-based approach and traces the signal acquisition path to the alarm engine inputs.

### 3.1 Electrooculography (EOG) as a Sleep Stage Sensor

The [Neurowake Beacon](../neurowake%20beacon/README.md) captures a single bipolar **electrooculography (EOG)** channel at 50 Hz, collecting 1,500 samples every 30 seconds. EOG measures ocular movement via electrical potential difference.

Single-channel EOG is a validated simplification for consumer-grade sleep monitoring (Jain & Ramakrishnan, n.d.), performing well for distinguishing sleep stages from wake.

### 3.2 The Classification Pipeline

```mermaid
flowchart LR
    A["1500 raw samples\n(BLE stream)"] --> B["Feature extraction\n31 features"]
    B --> C["XGBoost inference\n800 trees · 4 classes"]
    C --> D["Stage output\nAwake / Light / Deep / REM"]
```
For implementation detail, see the [Station README](../neurowake%20station/README.md).

---

## 4. The Five-Step Decision Engine

Once a sleep stage is classified, `shouldTriggerAlarm()` in `awakening_manager.cpp` evaluates whether the alarm should fire. The function runs five sequential checks: each earlier step acts as a gate that must pass before the next is reached. If any gate fails, the function returns `false` and the system waits for the next 30-second epoch.

Step 0 — the hard deadline — is evaluated first and cannot be suppressed by any subsequent condition. Beyond that, the sequence moves from temporal context check, through sleep quantity and quality guards, to a final stage-preference evaluation.

### 4.1 Step 0 — The Hard Deadline Guarantee

The alarm must fire by `Max_wake_up` regardless of sleep stage. When the deadline is reached, `shouldTriggerAlarm()` returns `true` unconditionally — even from deep sleep (Jewett et al., 1999). This check is evaluated first and cannot be overridden by any subsequent condition.

```cpp
int minsLeft = getMinsUntilDeadline();
if (minsLeft <= 0) {
    return true;  // Unconditional — evaluated before all other steps
}
```

### 4.2 Step 1 — The Awakening Window Gate

The awakening window is the period before the deadline during which the alarm is permitted to fire. A default of 30 minutes is sufficient to capture at least one light-sleep transition on most nights (Åkerstedt et al., 2009). Outside this window, the function returns `false` immediately.

```cpp
if (!isInAwakeningWindow()) {
    return false;
}
```

### 4.3 Step 2 — The Minimum Total Sleep Guard

The alarm will not fire if fewer than four hours of total sleep have been recorded (Dinges et al., 1997). This prevents waking a user who fell asleep late and reached light sleep after only a few hours.

```cpp
uint32_t totalSleepMin = (deepSleepSeconds + remSleepSeconds + lightSleepSeconds) / 60;
if (totalSleepMin < MIN_TOTAL_SLEEP_MIN) {  // 240 minutes
    return false;
}
```

### 4.4 Step 3 — The Deep Sleep Guard

Early in the night, deep sleep represents a large fraction of total sleep time and must complete substantially before interruption (Dijk, 1995). This step prevents the alarm from firing while deep sleep exceeds 30% of total sleep time (Berry et al., 2017) and fewer than 60 minutes have accumulated. As the night progresses and deep sleep naturally decreases, this constraint relaxes automatically.

```cpp
uint32_t deepPercent = (deepSleepSeconds * 100UL) / (totalSleepMin * 60UL);
if (deepPercent > DEEP_DOMINANT_THRESHOLD && deepSleepSeconds < MIN_SWS_BEFORE_SMART_WAKE) {
    return false;
}
```

### 4.5 Step 4 — Age-Adjusted Threshold

The minimum time required in light sleep before the alarm fires varies by age. Younger adults reach stable light sleep quickly (Feinberg & Floyd, 1979; Tassi & Muzet, 2000); older adults have naturally shorter light-sleep episodes (Ohayon et al., 2004).

| Age Group | Min Light Sleep Duration |
|---|---|
| Under 30 | 3 minutes (Tassi & Muzet, 2000) |
| 30–60 | 5 minutes (Trotti, 2017) |
| Over 60 | 3 minutes (Ohayon et al., 2004) |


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

Optimal wakeup stage with minimal sleep inertia (Tassi & Muzet, 2000; Carskadon & Dement, 2011). The alarm fires once the user has been in light sleep for the age-adjusted minimum duration determined in Step 4.

```cpp
case STAGE_LIGHT_SLEEP:
    return (timeInStageMin >= minLightDur);
```

#### 4.6.2 Wake — Second-Best Trigger (PREF Score: 8.0)

Brief spontaneous wake episodes occur naturally and typically self-resolve within two minutes (Ogilvie, 2001; Åkerstedt & Gillberg, 1990). A 2-minute minimum ensures the detected wakefulness is genuine before the alarm fires.

```cpp
case STAGE_AWAKE:
    return (timeInStageMin >= MIN_WAKE_DURATION_MIN);
```

#### 4.6.3 REM Sleep — Last-Resort Fallback (PREF Score: 5.5)

REM sleep carries moderate sleep inertia (Ferrara et al., 2006; Carskadon & Rechtschaffen, 2005). It is used as a trigger only when the deadline is within 10 minutes and the user has been in REM for at least 5 minutes — at which point a REM wakeup is preferable to a forced deep-sleep wakeup at the hard deadline.

```cpp
case STAGE_REM:
    return (minsLeft <= REM_FALLBACK_MARGIN_MIN && timeInStageMin >= MIN_REM_DURATION_MIN);
```

#### 4.6.4 Deep Sleep — Hard Avoidance (PREF Score: 1.5)

Deep sleep is never used as a trigger. Sleep inertia can last 20–60 minutes with measurable impairment lasting up to one hour (Jewett et al., 1999; Dinges et al., 1985; Krueger et al., 2008). The only path to waking from deep sleep is the unconditional deadline in Step 0.

```cpp
case STAGE_DEEP_SLEEP:
    return false;
```

---

## 5. Parameter Defaults Table

All values below are derived from peer-reviewed literature and mapped directly to the Neurowake database schema and firmware constants.

### 5.1 Global Parameters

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

## 6. References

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