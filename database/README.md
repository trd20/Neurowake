# Neurowake — Database Reference

The Neurowake database is the central data layer shared by all three system components — the **Station** (ESP32 edge device), the **App** (React Native), and the **Beacon** (BLE peripheral, indirectly).

It is hosted on **Supabase** and serves two primary roles:

1. **Sleep scheduling** — the App writes the user's intended bedtime, wake target, and awakening window before sleep; the Station reads this to know when to trigger the smart alarm.
2. **Sleep data storage** — the Station streams real-time sleep stage transitions and writes summarised metrics at wake-up; the App reads both to render the dashboard, hypnogram, and historical metrics.

All tables live in the `public` schema with **Row Level Security (RLS)** enforced — every row is scoped to the authenticated user via `auth.users`. The Station authenticates as the user via a Supabase JWT entered once at provisioning; the App uses the standard Supabase session.

---

## Schema Overview

```mermaid
graph TD
    AU["auth.users — Supabase Auth"]
    UI["public.user_info"]
    N["public.nights"]
    SD["public.sleep_data"]

    AU -->|"1 : 1 — profile data"| UI
    AU -->|"1 : N — sleep sessions"| N
    N  -->|"1 : N — time-series stage log"| SD
```

---

## Tables

### `auth.users` *(managed by Supabase Auth)*
Primary identity store. The `id` (UUID) is the foreign key anchor for every other table.

---

### `public.user_info`
One-to-one profile record created at registration.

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

### `public.nights`
One row per sleep session. Holds both the **schedule** (set by the app before sleep) and the **metrics** (written by the station after wake-up).

| Column | Type | Notes |
|---|---|---|
| `night_id` | `bigint` PK | Auto-generated identity |
| `user_id` | `uuid` FK | → `auth.users.id` |
| `date` | `date` | `YYYY-MM-DD` of the night; unique per user per day |
| `Go_to_sleep` | `timestamptz` | User's intended bedtime |
| `Max_wake_up` | `timestamptz` | Hard alarm deadline |
| `Awakening_window` | `bigint` | Minutes before `Max_wake_up` where smart wakeup begins |
| `Actual_wake_up` | `timestamptz` | Actual wakeup triggered by station |
| `sleep_efficiency` | `int` | % of time in bed asleep |
| `total_duration` | `int` | Total night length in minutes |
| `deep_sleep` | `int` | Deep sleep minutes |
| `rem_sleep` | `int` | REM sleep minutes |
| `light_sleep` | `int` | Light sleep minutes |
| `sleep_onset` | `int` | Minutes from bedtime to first sleep stage (> 0) |
| `rem_latency` | `int` | Minutes from sleep onset to first REM (> 0) |
| `awakenings` | `int` | Number of awakenings during the night |

---

### `public.sleep_data`
High-frequency time-series log. Each row records a **sleep stage transition** as classified by the station's on-device XGBoost model. The full hypnogram is reconstructed from this sparse log by the app.

| Column | Type | Notes |
|---|---|---|
| `id` | `bigint` PK | Auto-generated identity |
| `night_id` | `bigint` FK | → `public.nights.night_id` |
| `user_id` | `uuid` FK | → `auth.users.id` (denormalized for RLS) |
| `sleep_stage` | `smallint` | `0` Wake · `1` Light · `2` Deep · `3` REM |
| `created_at` | `timestamptz` | Timestamp of the stage transition |

---

## Component Interactions

```mermaid
graph LR
    subgraph Hardware
        Beacon["Beacon — ESP32 BLE"]
        Station["Station — ESP32 WiFi"]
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

### Neurowake Beacon *(ESP32)*
Purely a BLE peripheral — **no direct database access**.  
Broadcasts raw sensor data (IMU/accelerometer) over BLE advertisements, consumed by the Station.

---

### Neurowake Station *(ESP32 + WiFi)*
Authenticates via a Supabase JWT token entered once through a Wi-Fi captive portal. Communicates with the REST API over HTTPS.

| Operation | Table | Trigger |
|---|---|---|
| `GET` latest night | `nights` | On boot / session start — loads `Max_wake_up` + `Awakening_window` |
| `POST` stage entry | `sleep_data` | Every time the XGBoost model detects a stage **change** |
| `PATCH` metrics | `nights` | At smart wakeup — writes `deep_sleep`, `rem_sleep`, `light_sleep`, `total_duration`, `sleep_efficiency`, `sleep_onset`, `rem_latency`, `awakenings`, `Actual_wake_up` |

---

### Neurowake App *(React Native / Expo)*

| Backend module | Table(s) | Operations |
|---|---|---|
| `backend/awakening` | `nights` | `createNight`, `updateNight`, `deleteNight`, `getTodayNight` — user schedules sleep sessions |
| `backend/dashboard` | `nights` + `sleep_data` | Reads last night's metrics; reconstructs full hypnogram from stage-transition log |
| `backend/metrics` | `nights` | Daily / weekly / monthly / yearly aggregation queries |
| `backend/settings` | `user_info` | `getPersonalInfo`, `updatePersonalInfo`; password change via `supabase.auth.updateUser` |

---

## Data Flow — Typical Night

```mermaid
sequenceDiagram
    participant App
    participant Supabase
    participant Station
    participant Beacon

    App->>Supabase: INSERT nights (bedtime, max_wake_up, window)
    Note over App,Supabase: User sets alarm before sleep

    Station->>Supabase: GET nights (latest, awakening window)
    Note over Station: Loads wake target

    loop Every stage transition
        Beacon-->>Station: BLE sensor data
        Station->>Station: Feature extraction + XGBoost inference
        Station->>Supabase: POST sleep_data (stage, timestamp)
    end

    Station->>Supabase: PATCH nights (metrics + Actual_wake_up)
    Note over Station,Supabase: Written at smart wakeup moment

    App->>Supabase: GET nights + sleep_data
    Note over App: Dashboard renders hypnogram & metrics
```

---