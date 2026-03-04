# Neurowake — Database Reference

> **Hosting:** Supabase (PostgreSQL + Auth + PostgREST)
> **Schema:** `public` — Row Level Security enforced on all tables
> **Role:** Central data layer — sleep scheduling, real-time stage logging, session metrics, and user profiles

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Security Model](#2-security-model)
3. [Schema Reference](#3-schema-reference)
4. [Sleep Stage Encoding](#4-sleep-stage-encoding)
5. [Component Interactions](#5-component-interactions)
6. [Component Access Patterns](#6-component-access-patterns)
7. [Data Flow — Typical Night](#7-data-flow--typical-night)
8. [Related Documentation](#8-related-documentation)

---

## 1. System Overview

The Neurowake database is the central data layer shared by all three system components — the **Station** (ESP32 edge device), the **App** (React Native), and the **Beacon** (BLE peripheral, indirectly). It is hosted on Supabase and serves two primary roles throughout each sleep session.

The first role is **sleep scheduling**: before the user goes to sleep, the App writes their intended bedtime, hard wake-up deadline, and awakening window duration to the database. The Station reads this record on boot to know when the smart alarm window opens and when the hard deadline fires regardless of sleep stage.

The second role is **sleep data storage**: throughout the night the Station streams real-time sleep stage transitions as they are detected by the on-device XGBoost model, and writes a summarised metrics record the moment the alarm fires. The App reads both at morning review time to reconstruct the full hypnogram and render the dashboard.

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

    Beacon  -- "Raw EOG epoch every 30 seconds over BLE" --> Station
    Station -- "Uploads sleep stages and session metrics" --> DB
    AppUI   -- "Reads and writes sleep schedule & history" --> DB
    AppUI   -- "Initial setup - WiFi and account credentials" --> Station
```

---

## 2. Security Model

All tables reside in the `public` schema with **Row Level Security (RLS) enforced on every table**. Every row is scoped to the authenticated user via `auth.uid()` — no user can read or write rows belonging to another. RLS must never be disabled and must never be bypassed using the service role key from client-side code.

The Station authenticates as the user via a Supabase JWT (access + refresh token pair) provisioned once through the App's BLE setup flow. The App uses the standard Supabase session. Both are treated as the same authenticated principal, so all RLS policies apply identically to both clients.

---

## 3. Schema Reference

The database contains four tables. `auth.users` is managed entirely by Supabase Auth; the remaining three live in `public` and are owned by the application.

### 3.1 `auth.users` *(managed by Supabase Auth)*

The primary identity store, managed entirely by Supabase Auth. The `id` column is a UUID that serves as the foreign key anchor for every other table. The application never writes to this table directly — user creation and credential management go through the Supabase Auth API.

---

### 3.2 `public.user_info`

A one-to-one profile record created automatically when a new user registers. It holds personal attributes used by the App for display and by the smart alarm engine to adjust age-dependent thresholds.

| Column | Type | Notes |
|---|---|---|
| `user_id` | `uuid` PK/FK | → `auth.users.id` |
| `user_name` | `text` UNIQUE | Display name |
| `age` | `int` | Derived from `date_of_birth` or entered manually |
| `date_of_birth` | `date` | Used to auto-calculate `age` |
| `height` | `int` | cm |
| `weight` | `real` | kg |
| `exercise_index` | `real` | Weekly exercise frequency score |
| `created_at` | `timestamptz` | Auto-set on insert |

---

### 3.3 `public.nights`

One row per sleep session. This table is the coordination point between the App and the Station — the App writes the session schedule before the user goes to sleep, and the Station fills in the measured metrics after the alarm fires. Columns are therefore split between **schedule fields** (set by the App) and **metrics fields** (set by the Station).

| Column | Type | Notes |
|---|---|---|
| `night_id` | `bigint` PK | Auto-generated identity |
| `user_id` | `uuid` FK | → `auth.users.id` |
| `date` | `date` | `YYYY-MM-DD` of the night; unique per user per day |
| `Go_to_sleep` | `timestamptz` | User's intended bedtime |
| `Max_wake_up` | `timestamptz` | Hard alarm deadline |
| `Awakening_window` | `bigint` | Minutes before `Max_wake_up` where smart wakeup begins |
| `Actual_wake_up` | `timestamptz` | Actual wakeup triggered by the Station |
| `sleep_efficiency` | `int` | Percentage of time in bed spent asleep |
| `total_duration` | `int` | Total night length in minutes |
| `deep_sleep` | `int` | Deep sleep minutes |
| `rem_sleep` | `int` | REM sleep minutes |
| `light_sleep` | `int` | Light sleep minutes |
| `sleep_onset` | `int` | Minutes from bedtime to first sleep stage (> 0) |
| `rem_latency` | `int` | Minutes from sleep onset to first REM (> 0) |
| `awakenings` | `int` | Number of awakenings during the night |

---

### 3.4 `public.sleep_data`

A high-frequency time-series log where each row records a **sleep stage transition** as detected by the Station's on-device XGBoost model. Only stage changes are written — not every epoch — keeping the table compact while retaining full reconstruction fidelity. The App rebuilds the complete hypnogram by interpolating between transitions.

| Column | Type | Notes |
|---|---|---|
| `id` | `bigint` PK | Auto-generated identity |
| `night_id` | `bigint` FK | → `public.nights.night_id` |
| `user_id` | `uuid` FK | → `auth.users.id` (denormalised for RLS) |
| `sleep_stage` | `smallint` | `0` Wake · `1` Light · `2` Deep · `3` REM |
| `created_at` | `timestamptz` | Timestamp of the stage transition |

---

## 4. Sleep Stage Encoding

The `sleep_stage` integer values in `public.sleep_data` are a shared constant across the entire system. The same four values are hardcoded in the Station firmware, the XGBoost label map, the App hypnogram renderer, and enforced in the database. Any change to this encoding is a cross-cutting concern requiring simultaneous updates in all four places.

| Value | Stage | Description |
|---|---|---|
| `0` | Awake | User is awake or experiencing a night-time awakening |
| `1` | Light Sleep | NREM N1/N2 — optimal target stage for the smart alarm |
| `2` | Deep Sleep | NREM N3 (slow-wave sleep) — alarm avoids this stage where possible |
| `3` | REM | Rapid Eye Movement sleep — alarm avoids this stage where possible |

---

## 5. Component Interactions

The diagram below shows how each system component interacts with the database. The Beacon has no direct database access — it is a pure BLE peripheral and its data reaches the database only after the Station classifies it.

```mermaid
graph LR
    subgraph Hardware
        Beacon["Beacon — nRF52840 BLE"]
        Station["Station — ESP32-S3 WiFi"]
    end

    subgraph Supabase["Supabase — PostgreSQL + Auth"]
        AU[auth.users]
        UI[user_info]
        N[nights]
        SD[sleep_data]
    end

    App["App — React Native"]

    Beacon  -- "BLE sensor data" -->       Station
    Station -- "R: fetch window" -->        N
    Station -- "W: stage transitions" -->   SD
    Station -- "W: metrics patch" -->       N
    App     -- "R/W: schedule night" -->    N
    App     -- "R: dashboard & metrics" --> N
    App     -- "R: hypnogram" -->           SD
    App     -- "R/W: profile" -->           UI
    App     -- "auth" -->                   AU
    Station -- "auth" -->                   AU
```

---

## 6. Component Access Patterns

### 6.1 Neurowake Beacon *(nRF52840)*

The Beacon is a pure BLE peripheral with no network connectivity. It has no direct database access whatsoever. All data it produces — raw EOG samples — is transmitted over BLE to the Station, which is the sole component responsible for classifying and persisting it.

---

### 6.2 Neurowake Station *(ESP32-S3)*

The Station authenticates using the user's Supabase JWT provisioned once through the App's BLE setup flow. It communicates with the PostgREST REST API over HTTPS. All requests are authenticated using this token; `ensureValidToken()` is called before every HTTPS operation to silently refresh the session if it has expired.

| Operation | Table | Trigger |
|---|---|---|
| `GET` latest night | `nights` | On boot / new session — loads `Max_wake_up` and `Awakening_window` |
| `GET` user profile | `user_info` | After night fetch — loads `age` for alarm threshold adjustment |
| `POST` stage transition | `sleep_data` | Every time the XGBoost model detects a stage change |
| `PATCH` metrics | `nights` | At alarm trigger — writes all metrics and `Actual_wake_up` |

---

### 6.3 Neurowake App *(React Native / Expo)*

The App uses the standard Supabase JS client with the authenticated user session. Database access is divided across four backend modules, each responsible for a distinct area of functionality. Business logic remains in these modules; UI components act as thin presentational wrappers.

| Backend module | Table(s) | Operations |
|---|---|---|
| `backend/awakening` | `nights` | `createNight`, `updateNight`, `deleteNight`, `getTodayNight` — user schedules sleep sessions |
| `backend/dashboard` | `nights` + `sleep_data` | Reads last night's metrics; reconstructs full hypnogram from the sparse transition log |
| `backend/metrics` | `nights` | Daily, weekly, monthly, and yearly aggregation queries |
| `backend/settings` | `user_info` | `getPersonalInfo`, `updatePersonalInfo`; password change via `supabase.auth.updateUser` |

---

## 7. Data Flow — Typical Night

The sequence below shows the complete lifecycle of a single sleep session — from the user setting their alarm in the App, through continuous stage monitoring by the Station, to the morning dashboard read.

```mermaid
sequenceDiagram
    participant App
    participant Supabase
    participant Station
    participant Beacon

    App->>Supabase: INSERT nights (Go_to_sleep, Max_wake_up, Awakening_window)
    Note over App,Supabase: User sets tonight's alarm before sleep

    Station->>Supabase: GET nights (load Max_wake_up + Awakening_window)
    Station->>Supabase: GET user_info (load age for threshold adjustment)
    Note over Station: Session parameters loaded — monitoring begins

    loop Every sleep stage transition throughout the night
        Beacon-->>Station: Raw EOG epoch over BLE (1,500 samples)
        Station->>Station: Feature extraction + XGBoost inference
        Station->>Supabase: POST sleep_data (sleep_stage, created_at)
    end

    Station->>Supabase: PATCH nights (metrics + Actual_wake_up)
    Note over Station,Supabase: Written the moment the smart alarm fires

    App->>Supabase: GET nights + sleep_data
    Note over App: Dashboard reconstructs hypnogram and renders metrics
```

### Why Only Stage Transitions Are Written

Sleep is monitored continuously, producing one classification every 30 seconds — up to 960 classifications over an eight-hour night. Writing every classification would generate an impractical volume of rows, increase network activity, and make historical queries unnecessarily expensive. Because sleep stages are naturally stable — a person typically remains in the same stage for several consecutive minutes — the Station writes a row to `public.sleep_data` only when the predicted stage differs from the previous one. The App reconstructs the full hypnogram by interpolating between recorded transitions, accurately representing the entire night from a small number of events.

---

## 8. Related Documentation

| Document | Description |
|---|---|
| [Station Firmware Reference](../neurowake%20station/README.md) | BLE central implementation, sleep classification pipeline, smart alarm engine |
| [Beacon Firmware Reference](../neurowake%20beacon/README.md) | EOG acquisition, BLE peripheral implementation, power management |
| [Smart Alarm Research Justification](../neurowake%20station/src/processing/README.md) | Peer-reviewed medical literature backing for every alarm threshold |
| [Model Directory](../model/README.md) | Model training pipeline, feature extraction library, data sources |

---