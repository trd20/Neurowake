# Neurowake Mobile App

## 📖 Project Overview

**Neurowake App** is a mobile application designed to provide users with comprehensive insights into their sleep patterns, bio-information, and trends. The app serves as the user-facing interface of the **Neurowake Ecosystem**, a three-component system for intelligent sleep monitoring and optimization.

### 🌟 Key Feature: Smart Alarm

The cornerstone feature of Neurowake is the **Smart Alarm**. By leveraging real-time sleep stage detection using a medical-grade protocol (EOG - Electrooculography), the system can identify the user's current sleep phase and trigger wake-up at the **most optimal moment** during light sleep, maximizing morning alertness and reducing sleep inertia.

---

## 🔗 The Neurowake Ecosystem

The Neurowake system comprises three integrated components that work together to deliver intelligent sleep optimization:

```
┌─────────────────────────────────────────────────────────────────────┐
│                      NEUROWAKE ECOSYSTEM                            │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌─────────────┐    BLE     ┌─────────────┐    BLE    ┌──────────┐ │
│  │   BEACON    │ ────────▶  │   STATION   │ ◀──────── │   APP    │ │
│  │  (Sensor)   │   Data     │  (Central)  │  Config   │ (Mobile) │ │
│  └─────────────┘            └──────┬──────┘           └────┬─────┘ │
│        │                           │                       │       │
│        │                           │ WiFi                  │       │
│        │                           ▼                       │       │
│        │                    ┌─────────────┐                │       │
│        │                    │  SUPABASE   │ ◀──────────────┘       │
│        │                    │  (Cloud)    │       API              │
│        │                    └─────────────┘                        │
│        │                           │                               │
│        └───── Sleep Data ──────────┴─────── Dashboard Data ────────┘
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### Component Roles

| Component | Platform | Role | Communication |
|-----------|----------|------|---------------|
| **Neurowake Beacon** | nRF52840 | BLE Peripheral - Captures biosignals (ECG via AD8232) and transmits batches to Station | BLE (Transmitter) |
| **Neurowake Station** | ESP32-S3 | BLE Central - Processes signals, runs ML model, determines sleep stages, triggers alarm | BLE + WiFi |
| **Neurowake App** | React Native/Expo | User Interface - Configuration, visualization, scheduling | BLE + REST API |

### Data Flow

1. **Beacon** captures 1500 ECG samples (30 seconds @ 50Hz) and transmits via BLE to Station
2. **Station** processes data, extracts features, and runs ML inference for sleep stage classification
3. **Station** uploads sleep data to **Supabase** and evaluates Smart Alarm conditions
4. **App** retrieves data from Supabase for visualization and allows users to configure nights

---

## 🛠 Technical Architecture

### Framework & Technology Stack

| Category | Technology | Version |
|----------|------------|---------|
| **Framework** | Expo (React Native) | SDK 54 |
| **Language** | TypeScript | 5.9.x |
| **Navigation** | React Navigation | v7 |
| **State Management** | React Context API | - |
| **Backend/Database** | Supabase | v2.86 |
| **BLE Communication** | react-native-ble-plx | v3.5 |
| **UI Components** | Custom Components + Lucide Icons | - |

### Project Structure

```
neurowake/
├── App.tsx                    # Root component with providers
├── Index.ts                   # Entry point
├── contexts/
│   └── AuthContext.tsx        # Authentication state management
├── hooks/
│   ├── useBLE.ts              # BLE device setup workflow
│   ├── useColor.ts            # Theme color utilities
│   └── ...
├── lib/
│   ├── bleService.ts          # BLE communication singleton
│   ├── supabase.ts            # Supabase client configuration
│   └── storage.ts             # Async storage utilities
├── navigation/
│   ├── RootNavigator.tsx      # Auth-aware root navigation
│   ├── AppNavigator.tsx       # Main tab navigation
│   └── AuthNavigator.tsx      # Authentication flow
├── screens/
│   ├── MainTabs/
│   │   ├── Dashboard.tsx      # Sleep summary & metrics
│   │   ├── Awakening.tsx      # Sleep scheduling
│   │   ├── Metrics.tsx        # Historical analysis
│   │   ├── Device.tsx         # Station setup & management
│   │   └── Settings.tsx       # User preferences
│   ├── SecondaryTabs/
│   │   └── ...                # Sub-screens
│   └── authentication/
│       └── ...                # Login, signup screens
├── components/
│   ├── ui/                    # Reusable UI primitives
│   └── builtComponents/       # Feature-specific components
└── theme/
    └── theme-provider.tsx     # Theme context
```

### Key Libraries & Dependencies

- **`@supabase/supabase-js`**: Cloud database client for authentication and data storage
- **`react-native-ble-plx`**: Bluetooth Low Energy communication with Neurowake Station
- **`react-native-reanimated`**: High-performance animations
- **`react-native-svg`**: SVG rendering for charts and visualizations
- **`lucide-react-native`**: Icon library

---

## 📱 Main Application Screens

### 1. Dashboard (`Dashboard.tsx`)

**Purpose**: Central hub displaying the user's most recent sleep session summary.

**Key Features**:
- **Sleep Metrics Card**: Visual breakdown of deep sleep, REM sleep, and light sleep durations
- **Sleep Efficiency Card**: Percentage-based quality indicator (Excellent/Good/Fair/Poor)
- **Hypnogram Card**: Timeline visualization of sleep stages throughout the night
- **Wake-Up Card**: Shows target vs. actual wake-up time and the sleep stage at awakening
- **Quick Insights Card**: AI-generated observations about sleep patterns

**Data Source**: Fetches from Supabase `nights` and `sleep_data` tables using the authenticated user's ID.

**Technical Implementation**:
```typescript
// Fetches most recent night data
const { data: nightsData } = await supabase
  .from('nights')
  .select('*')
  .eq('user_id', user.id)
  .order('night_id', { ascending: false })
  .limit(1);

// Fetches sleep stage data for hypnogram
const { data: sleepData } = await supabase
  .from('sleep_data')
  .select('created_at, sleep_stage, awake')
  .eq('night_id', latestNight.night_id)
  .order('created_at', { ascending: true });
```

**State Management**:
- Loading states with skeleton placeholder
- Empty state for users with no recorded nights
- Pull-to-refresh functionality
- Error handling with retry capability

---

### 2. Awakening (`Awakening.tsx`)

**Purpose**: Sleep schedule management and Smart Alarm configuration.

**Key Features**:
- **Create Night**: Configure a new sleep session with:
  - Target bedtime (`Go_to_sleep`)
  - Maximum wake-up time (`Max_wake_up`)
  - Awakening window duration (minutes before max wake-up where the alarm can trigger)
- **Tonight View**: Monitor the currently active sleep schedule
- **Smart Wake-Up Calculation**: The system calculates optimal wake-up windows based on typical 90-minute sleep cycles

**User Flow**:
1. User sets desired sleep and wake times
2. User defines awakening window (e.g., 30 minutes)
3. System creates a `night` record in Supabase
4. Station reads this configuration and monitors for optimal wake-up moment within the window

**Integration with Station**:
The Station queries the `nights` table to retrieve the user's sleep schedule and uses it to determine when the Smart Alarm can be triggered.

---

### 3. Metrics (`Metrics.tsx`)

**Purpose**: Historical sleep data analysis and trend visualization.

**Key Features**:
- **Calendar View**: Browse historical sleep sessions by date
- **Time Horizon Selection**: View trends over:
  - Weekly
  - Monthly
  - Custom date ranges
- **Aggregated Statistics**:
  - Average sleep efficiency over time
  - Sleep stage distribution trends
  - Total sleep time patterns
- **Detailed Breakdowns**: Tap on any date to see full session details

**Data Aggregation**:
- Pulls multiple nights from Supabase
- Calculates running averages and percentages
- Identifies patterns (e.g., weekday vs. weekend sleep differences)

---

### 4. Device (`Device.tsx`)

**Purpose**: Neurowake Station setup and connection management.

**Key Features**:
- **Onboarding Flow**: Guided 4-step introduction explaining the setup process
- **BLE Scanning**: Discovers nearby "Neurowake-Station" devices
- **WiFi Configuration**: Scans available networks and sends credentials to Station
- **Account Linking**: Transfers Supabase authentication tokens to the Station for cloud access
- **Connection Status**: Real-time monitoring of device state

**Setup Workflow**:

```
┌─────────────┐   ┌─────────────┐   ┌─────────────┐   ┌─────────────┐
│  Welcome    │ → │  Bluetooth  │ → │   WiFi      │ → │  Account    │
│  Onboarding │   │  Scan       │   │   Setup     │   │  Sync       │
└─────────────┘   └─────────────┘   └─────────────┘   └─────────────┘
                         │                 │                 │
                         ▼                 ▼                 ▼
                  ┌─────────────┐   ┌─────────────┐   ┌─────────────┐
                  │ Find Device │   │ Select SSID │   │ Send Auth   │
                  │ Connect BLE │   │ Send Pass   │   │ Tokens      │
                  └─────────────┘   └─────────────┘   └─────────────┘
```

**BLE Protocol**:
The app communicates with the Station using custom BLE characteristics:

| Characteristic | UUID | Direction | Purpose |
|---------------|------|-----------|---------|
| Command | `beb5483e-...-26a8` | Write | Send commands (SCAN_WIFI, CONNECT) |
| WiFi List | `beb5483e-...-26a9` | Read/Notify | Receive scanned networks |
| Credentials | `beb5483e-...-26aa` | Write | Send WiFi SSID/password |
| Session | `beb5483e-...-26ab` | Write | Send Supabase auth tokens |
| Status | `beb5483e-...-26ac` | Read/Notify | Receive device status updates |

**Setup Steps (SetupStep type)**:
1. `idle` → `permissions` → `scanning` → `connecting`
2. `wifi_scan` → `wifi_select` → `wifi_password` → `sending_wifi`
3. `sending_auth` → `verifying` → `complete`

---

### 5. Settings (`Settings.tsx`)

**Purpose**: User account management and application preferences.

**Key Features**:
- **User Profile Display**: Shows authenticated user's name and email
- **Sign Out**: Securely terminates the Supabase session
- **Theme Toggle**: Light/dark mode switching
- **Sub-Screens Navigation**:
  - Personal Information
  - Password Update
  - Privacy & Security
  - Help & Support
  - Goals Configuration

**Authentication Integration**:
Uses `AuthContext` to access:
- `user`: Current authenticated user object
- `signOut()`: Logout function
- `session`: Active Supabase session

---

## 🔐 Authentication System

### AuthContext

The app uses a React Context-based authentication system wrapping Supabase Auth:

```typescript
interface AuthContextType {
  isAuthenticated: boolean;
  user: User | null;
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
}
```

### Navigation Flow

```
┌─────────────────────────────────────────┐
│            RootNavigator                │
│                                         │
│   ┌───────────────────────────────┐     │
│   │        isAuthenticated?       │     │
│   └───────────────┬───────────────┘     │
│                   │                     │
│         ┌────────┴────────┐             │
│         ▼                 ▼             │
│   ┌───────────┐     ┌───────────┐       │
│   │   Auth    │     │    App    │       │
│   │ Navigator │     │ Navigator │       │
│   │           │     │           │       │
│   │ - Login   │     │ - Tabs    │       │
│   │ - Signup  │     │ - Screens │       │
│   └───────────┘     └───────────┘       │
│                                         │
└─────────────────────────────────────────┘
```

---

## 📊 Database Schema (Supabase)

### Key Tables

#### `nights`
Stores sleep session configurations and computed metrics.

| Column | Type | Description |
|--------|------|-------------|
| `night_id` | integer | Primary key |
| `user_id` | uuid | Foreign key to auth.users |
| `Go_to_sleep` | timestamp | Planned bedtime |
| `Max_wake_up` | timestamp | Latest acceptable wake time |
| `Actual_wake_up` | timestamp | Actual wake time (filled by Station) |
| `Awakening_window` | integer | Minutes before max wake-up |
| `sleep_efficiency` | float | Calculated efficiency % |
| `deep_sleep` | float | Minutes of deep sleep |
| `rem_sleep` | float | Minutes of REM sleep |
| `light_sleep` | float | Minutes of light sleep |

#### `sleep_data`
Stores individual sleep stage measurements.

| Column | Type | Description |
|--------|------|-------------|
| `id` | integer | Primary key |
| `night_id` | integer | Foreign key to nights |
| `created_at` | timestamp | Measurement timestamp |
| `sleep_stage` | integer | 0=Awake, 1=Light, 2=Deep, 3=REM |
| `awake` | boolean | True if user was awakened |

---

## 🔄 Integration Points

### App → Station (via BLE)

1. **WiFi Credentials**: SSID and password for network connection
2. **Auth Tokens**: `access_token`, `refresh_token`, `user_id` for Supabase authentication

### Station → App (via Supabase)

1. **Sleep Data**: Real-time sleep stage classifications
2. **Night Metrics**: Aggregated sleep statistics after each session
3. **Wake-up Events**: Timestamp and conditions of actual wake-up

### Station → Beacon (via BLE)

1. **Sleep Duration Command**: Tells Beacon how long to sleep before next measurement
2. **Shutdown Command**: Instructs Beacon to enter deep sleep when alarm triggers

---

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- Expo CLI (`npm install -g expo-cli`)
- iOS Simulator or Android Emulator (or physical device)

### Installation

```bash
cd neurowake
npm install
npx expo start
```

### Environment Configuration

The Supabase configuration is defined in `lib/supabase.ts`:

```typescript
const supabaseUrl = 'https://your-project.supabase.co';
const supabaseAnonKey = 'your-anon-key';
```

---

## 📚 Related Documentation

- **[NeurowakeStation.md](../../../PlatformIO/Projects/Neurowake%20Station/NeurowakeStation.md)**: Station firmware documentation
- **[NeurowakeBeacon.md](../../../PlatformIO/Projects/Neurowake%20Beacon/NeurowakeBeacon.md)**: Beacon firmware documentation
