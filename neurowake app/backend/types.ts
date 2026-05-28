// Centralized backend types to avoid duplication across dashboard, metrics, awakening, and settings.

//======================================================================================
// Combined
//======================================================================================    
// Shared enums/unions used across dashboard, metrics, and awakening helpers.
export type SleepStage = 'awake' | 'light' | 'rem' | 'deep';
// Used by aggregation helpers that compare trends in metrics.
export type TrendDirection = 'up' | 'down' | 'neutral';

// Core sleep record shape used by metrics and awakening modules.
interface BaseNightRow {
  night_id: number;
  user_id: string;
  Go_to_sleep: string;
  Max_wake_up: string;
  Awakening_window: number;
  Actual_wake_up: string | null;
  sleep_efficiency: number | null;
  deep_sleep: number | null;
  rem_sleep: number | null;
  light_sleep: number | null;
  sleep_onset: number | null;
  rem_latency: number | null;
  awakenings: number | null;
  total_duration: number | null;
}

// Metrics endpoint night row shape, used by metrics reports.
export interface MetricsNightRow extends BaseNightRow {
  date?: string | null; // yyyy-MM-dd or omitted
}

// Awakening endpoint night row shape returned to awakening screens.
export interface AwakeningNightRow extends BaseNightRow {
  date: string | null; // yyyy-MM-dd
}

//======================================================================================
// Metrics
//======================================================================================
// Weekly snapshot used by metrics grid and summary cards.
export type WeeklyNightRow = Pick<MetricsNightRow, 'date' | 'total_duration' | 'sleep_efficiency' | 'Go_to_sleep'>;

// Stage breakdown used across daily metrics visuals.
export interface SleepStageMetric {
  stage: SleepStage;
  duration: number; // hours as decimal
  label: string;
}

// Aggregated data returned when metrics screens request a single day.
export interface DailyMetricsData {
  date: string; // ISO timestamp from Go_to_sleep
  fullDate: string; // yyyy-MM-dd
  totalDuration: string; // Xh Ym
  sleepEfficiency: number; // percentage 0-100
  sleepStages: SleepStageMetric[]; // concentric rings chart
  deepSleepDuration: string; // Xh Ym
  lightSleepDuration: string; // Xh Ym
  remSleepDuration: string; // Xh Ym
  awakeDuration: string; // Xh Ym
}

// API response wrapper for daily metrics fetches.
export interface DailyMetricsResponse {
  data: DailyMetricsData | null;
  error: string | null;
}

// Metadata for weekly summary cards across the metrics screen.
export interface WeeklySummaryItem {
  title: string;
  value: string;
  trend: TrendDirection;
  trendValue?: string;
}

// Comparison rows used for best/worst performance panels.
export interface ComparisonItem {
  label: string;
  value: string;
  date: string;
}

// Chart points shaping the weekly bar chart.
export interface ChartDataPoint {
  label: string;
  value: number;
}

// Payload returned by the weekly metrics endpoint.
export interface WeeklyMetricsData {
  summaryData: WeeklySummaryItem[];
  comparisonData: ComparisonItem[];
  chartData: ChartDataPoint[];
}

// API response wrapper for weekly metrics fetches.
export interface WeeklyMetricsResponse {
  data: WeeklyMetricsData | null;
  error: string | null;
}

// Monthly summary snapshots used in monthly cards.
export type MonthlyNightRow = Pick<MetricsNightRow, 'date' | 'total_duration' | 'sleep_efficiency' | 'Go_to_sleep' | 'deep_sleep' | 'rem_sleep' | 'light_sleep'>;

// Structure used by the MonthlyComparisonCard component.
export interface MonthlyComparisonData {
  currentMonth: {
    label: string;
    avgSleep: string;
    efficiency: string;
    deepSleep: string;
  };
  lastMonth: {
    label: string;
    avgSleep: string;
    efficiency: string;
    deepSleep: string;
  };
}

// Sleep stage breakdown entries for monthly views.
export interface SleepStageBreakdownItem {
  stage: SleepStage;
  percentage: number;
  duration: string;
}

// Monthly metrics payload returned to the UI.
export interface MonthlyMetricsData {
  goalProgress: {
    currentValue: number;
    goalValue: number;
    description: string;
  };
  comparisonData: MonthlyComparisonData;
  sleepStagesData: SleepStageBreakdownItem[];
}

// API response wrapper for monthly metrics fetches.
export interface MonthlyMetricsResponse {
  data: MonthlyMetricsData | null;
  error: string | null;
}

// Yearly snapshots shown in yearly metrics cards.
export type YearlyNightRow = Pick<MetricsNightRow, 'date' | 'total_duration' | 'sleep_efficiency'>;

// Distribution rows used in yearly quality charts.
export interface YearlyDistributionItem {
  category: 'Excellent' | 'Moderate' | 'Poor';
  range: string;
  percentage: number;
  nightCount: number;
}

// Cumulative stats used by the yearly summary grid.
export interface CumulativeStatItem {
  label: string;
  value: string;
  icon: string;
  subtitle?: string;
}

// Payload returned by the yearly metrics endpoint.
export interface YearlyMetricsData {
  goalProgress: {
    currentValue: number;
    goalValue: number;
    description: string;
  };
  qualityDistribution: YearlyDistributionItem[];
  cumulativeStats: CumulativeStatItem[];
}

// API response wrapper for yearly metrics fetches.
export interface YearlyMetricsResponse {
  data: YearlyMetricsData | null;
  error: string | null;
}

//======================================================================================
// Dashboard
//======================================================================================
// Sleep stage info shared across dashboard cards and charts.
export interface SleepStageData {
  stage: SleepStage;
  percentage: number;
  duration: string; // Xh Ym
}

// Raw plot points used by the hypnogram component.
export interface SleepStagePoint {
  time: string; // HH:MM
  stage: number; // 0=awake,1=light,2=rem,3=deep
}

// Awakening timeline data shown on the dashboard.
export interface AwakeningInfo {
  targetWindowStart: string; // HH:MM AM/PM
  targetWindowEnd: string; // HH:MM AM/PM
  actualWakeUp: string; // HH:MM AM/PM or N/A
  isOptimal: boolean;
}

// Aggregated last night payload powering the dashboard header and cards.
export interface LastNightData {
  lastNightDate: string; // ISO timestamp from Go_to_sleep
  bedTime: string; // HH:MM AM/PM
  wakeTime: string; // HH:MM AM/PM
  efficiency: number;
  totalDuration: string; // Xh Ym
  stages: SleepStageData[];
  awakenings: number;
  remLatency: string;
  sleep_onset: string;
  awakening: AwakeningInfo;
  hypnogram: SleepStagePoint[];
}

// API response wrapper returned when dashboard requests last-night data.
export interface LastNightResponse {
  data: LastNightData | null;
  error: string | null;
}

//======================================================================================
// Awakening
//======================================================================================
// Parameters required to create a new awakening night.
export interface CreateNightParams {
  bedtime: Date;
  wakeTime: Date;
  windowMinutes: number;
}

// Partial updates allowed for awakening adjustments.
export type UpdateNightParams = Partial<CreateNightParams>;

// Structure returned when querying the current night.
export interface NightData {
  bedtime: Date;
  wakeTime: Date;
  windowMinutes: number;
  date: string;
  nightId: number;
}

// Standard API responses for awakening mutations.
export type CreateNightResponse = { success: boolean; nightId?: number; error: string | null };
export type UpdateNightResponse = { success: boolean; error: string | null };
export type DeleteNightResponse = { success: boolean; error: string | null };
export type GetTodayNightResponse = { data: NightData | null; error: string | null };

//======================================================================================
// Settings
//======================================================================================
// Row returned by the user info query.
export interface UserInfoRow {
  Index: number;
  created_at: string;
  user_name: string;
  age: number | null;
  height: number | null;
  weight: number | null;
  exercise_index: number | null;
  user_id: string;
  date_of_birth: string | null;
}

// Normalized payload used by settings forms.
export interface PersonalInfoData {
  userName: string;
  age: number | null;
  height: number | null;
  weight: number | null;
  dateOfBirth: string | null;
  exerciseIndex: number | null;
}

// Input required to update the password.
export interface UpdatePasswordParams {
  newPassword: string;
}

// Settings mutation responses.
export type UpdatePersonalInfoParams = Partial<PersonalInfoData> & { userName: string };
export type PersonalInfoResponse = { data: PersonalInfoData | null; error: string | null };
export type UpdateResponse = { success: boolean; error: string | null };