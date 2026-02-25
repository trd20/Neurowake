# Neurowake — Database Reference

**Supabase project:** `Neurowake` · Region: `eu-west-2` · Engine: PostgreSQL 15  
All tables are in the `public` schema with **Row Level Security (RLS) enabled**. Authentication is handled by `auth.users` (Supabase Auth).

---

## Schema Overview

```
auth.users  (Supabase Auth)
    │
    ├──▶  public.user_info     (1 : 1)   — profile data
    ├──▶  public.nights        (1 : N)   — one row per sleep session
              │
              └──▶  public.sleep_data   (1 : N)   — time-series stage log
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

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│                         Supabase (PostgreSQL + Auth)                             │
│                                                                                  │
│   auth.users ◀──── auth.users ──────────────────────────────────────────────┐  │
│   user_info  ◀──── R/W ─────────────── App (Settings)                       │  │
│   nights     ◀──── R/W ─────────────── App (Awakening screen)               │  │
│   nights     ◀──── R   ─────────────── App (Dashboard, Metrics)             │  │
│   sleep_data ◀──── R   ─────────────── App (Dashboard hypnogram)            │  │
│                                                                               │  │
│   nights     ◀──── R   ─────────────── Station (fetch awakening window)      │  │
│   sleep_data ◀──── W   ─────────────── Station (POST stage transitions)      │  │
│   nights     ◀──── W   ─────────────── Station (PATCH metrics at wake-up)    │  │
└──────────────────────────────────────────────────────────────────────────────────┘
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

## Security

- All tables use **RLS**; users can only access rows where `user_id = auth.uid()`.
- `sleep_data` duplicates `user_id` (denormalized) to allow efficient RLS filtering without a join.
- The Station authenticates as the user via a Bearer JWT; it cannot access other users' records.
- The App uses the Supabase JS client with the authenticated session.
