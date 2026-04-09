/**
 * Helper Functions for Metrics Backend
 * 
 * Reusable utility functions for formatting and calculating metrics data.
 * Organized by the metrics function they support.
 */

import type { 
  WeeklyNightRow, 
  WeeklySummaryItem, 
  ComparisonItem, 
  ChartDataPoint,
  MonthlyNightRow,
  MonthlyComparisonData,
  SleepStageBreakdownItem,
  YearlyNightRow,
  YearlyDistributionItem,
  CumulativeStatItem,
} from '../types';

// ============================================================================
// GENERAL UTILITY FUNCTIONS
// ============================================================================

/**
 * Formats minutes to "Xh Ym" format
 * Safely handles NaN, Infinity, and negative values
 */
export function formatMinutesToDuration(minutes: number): string {
  // Handle invalid values
  if (!Number.isFinite(minutes) || minutes < 0) {
    return '0h 0m';
  }
  
  return `${Math.floor(minutes / 60)}h ${Math.round(minutes % 60)}m`;
}

/**
 * Formats date for display (e.g., "Dec 20, 2025")
 */
export function formatDateForDisplay(dateString: string): string {
  const date = new Date(dateString);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

/**
 * Determines trend direction and percentage difference
 * Safely handles invalid values and edge cases
 */
export function calculateTrend(current: number, previous: number): { direction: 'up' | 'down' | 'neutral'; percentage: number } {
  // Handle invalid values
  if (!Number.isFinite(current) || !Number.isFinite(previous)) {
    return { direction: 'neutral', percentage: 0 };
  }
  
  if (previous === 0 || Math.abs(current - previous) < 0.01) return { direction: 'neutral', percentage: 0 };

  const diff = current - previous;
  const percentage = Math.abs(Math.round((diff / previous) * 100));
  return { direction: diff > 0 ? 'up' : 'down', percentage };
}

/**
 * Formats percentage difference for display (e.g., "+5%" or "-3%")
 */
export function formatTrendValue(percentage: number, direction: 'up' | 'down' | 'neutral'): string {
  return direction === 'neutral' ? '' : `${direction === 'up' ? '+' : '-'}${percentage}%`;
}

/**
 * Calculates consistency score based on variance in sleep times (0-100)
 */
export function calculateConsistencyScore(timestamps: string[]): number {
  if (timestamps.length === 0) return 0;
  if (timestamps.length === 1) return 100;

  const minutesFromMidnight = timestamps.map(ts => new Date(ts).getHours() * 60 + new Date(ts).getMinutes());
  const avg = minutesFromMidnight.reduce((sum, val) => sum + val, 0) / minutesFromMidnight.length;
  const variance = minutesFromMidnight.reduce((sum, val) => sum + (val - avg) ** 2, 0) / minutesFromMidnight.length;
  const stdDev = Math.sqrt(variance);
  const score = Math.max(0, Math.min(100, 100 - (stdDev / 120) * 100));
  
  return Math.round(score);
}

// ============================================================================
// GET DAILY METRICS FUNCTION HELPERS
// ============================================================================

// (No specific helpers yet - daily metrics function is self-contained)

// ============================================================================
// GET WEEKLY METRICS FUNCTION HELPERS
// ============================================================================

/**
 * Calculates previous week date range from a given start date
 */
export function calculatePreviousWeekDates(startDate: string): { startStr: string; endStr: string } {
  const startDateObj = new Date(startDate);
  const prevWeekEnd = new Date(startDateObj.getTime() - 86400000); // -1 day
  const prevWeekStart = new Date(prevWeekEnd.getTime() - 518400000); // -6 days
  
  return {
    startStr: prevWeekStart.toISOString().split('T')[0],
    endStr: prevWeekEnd.toISOString().split('T')[0],
  };
}

/**
 * Calculates aggregated metrics for a week's worth of night data
 */
export function calculateWeekMetrics(nights: WeeklyNightRow[]): {
  avgDuration: number;
  avgEfficiency: number;
  totalDuration: number;
  consistencyScore: number;
} {
  const { totalDuration, durationCount, totalEfficiency, efficiencyCount, sleepTimes } = nights.reduce(
    (acc, { total_duration, sleep_efficiency, Go_to_sleep }) => ({
      totalDuration: acc.totalDuration + (total_duration ?? 0),
      durationCount: acc.durationCount + (total_duration != null ? 1 : 0),
      totalEfficiency: acc.totalEfficiency + (sleep_efficiency ?? 0),
      efficiencyCount: acc.efficiencyCount + (sleep_efficiency != null ? 1 : 0),
      sleepTimes: Go_to_sleep ? [...acc.sleepTimes, Go_to_sleep] : acc.sleepTimes,
    }),
    { totalDuration: 0, durationCount: 0, totalEfficiency: 0, efficiencyCount: 0, sleepTimes: [] as string[] }
  );

  return {
    avgDuration: durationCount > 0 ? totalDuration / durationCount : 0,
    avgEfficiency: efficiencyCount > 0 ? totalEfficiency / efficiencyCount : 0,
    totalDuration,
    consistencyScore: calculateConsistencyScore(sleepTimes),
  };
}

/**
 * Builds summary data for weekly metrics display
 */
export function buildWeeklySummaryData(
  currentMetrics: ReturnType<typeof calculateWeekMetrics>,
  prevMetrics: ReturnType<typeof calculateWeekMetrics>
): WeeklySummaryItem[] {
  const createTrendItem = (current: number, previous: number) => {
    const { direction, percentage } = calculateTrend(current, previous);
    return { trend: direction, trendValue: formatTrendValue(percentage, direction) };
  };

  return [
    {
      title: 'Weekly Avg Duration',
      value: formatMinutesToDuration(currentMetrics.avgDuration),
      ...createTrendItem(currentMetrics.avgDuration, prevMetrics.avgDuration),
    },
    {
      title: 'Weekly Avg Efficiency',
      value: `${Math.round(currentMetrics.avgEfficiency)}%`,
      ...createTrendItem(currentMetrics.avgEfficiency, prevMetrics.avgEfficiency),
    },
    {
      title: 'Total Hours Slept',
      value: formatMinutesToDuration(currentMetrics.totalDuration),
      trend: 'neutral' as const,
    },
    {
      title: 'Consistency Score',
      value: `${currentMetrics.consistencyScore}%`,
      ...createTrendItem(currentMetrics.consistencyScore, prevMetrics.consistencyScore),
    },
  ];
}

/**
 * Builds comparison data showing best and worst efficiency days
 */
export function buildWeeklyComparisonData(nights: WeeklyNightRow[]): ComparisonItem[] {
  const withEfficiency = nights.filter(({ sleep_efficiency }) => sleep_efficiency != null);
  if (withEfficiency.length === 0) return [];

  const { bestNight, worstNight } = withEfficiency.reduce(
    (acc, night) => ({
      bestNight: night.sleep_efficiency! > acc.bestNight.sleep_efficiency! ? night : acc.bestNight,
      worstNight: night.sleep_efficiency! < acc.worstNight.sleep_efficiency! ? night : acc.worstNight,
    }),
    { bestNight: withEfficiency[0], worstNight: withEfficiency[0] }
  );

  return [
    {
      label: 'Best session',
      value: `${bestNight.sleep_efficiency}%`,
      date: formatDateForDisplay(bestNight.date ?? bestNight.Go_to_sleep),
    },
    {
      label: 'Worst session',
      value: `${worstNight.sleep_efficiency}%`,
      date: formatDateForDisplay(worstNight.date ?? worstNight.Go_to_sleep),
    },
  ];
}

/**
 * Builds chart data for daily breakdown visualization
 * Always returns 7 days (Mon-Sun) with 0 values for missing nights
 */
export function buildWeeklyChartData(nights: WeeklyNightRow[], startDate: string): ChartDataPoint[] {
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  
  // Create a map of date -> duration for quick lookup
  const nightsMap = new Map<string, number>();
  nights.forEach(({ date, Go_to_sleep, total_duration }) => {
    const dateStr = date ?? Go_to_sleep.split('T')[0];
    nightsMap.set(dateStr, total_duration ?? 0);
  });

  // Generate all 7 days from startDate
  const chartData: ChartDataPoint[] = [];
  const startDateObj = new Date(startDate);
  
  for (let i = 0; i < 7; i++) {
    const currentDate = new Date(startDateObj);
    currentDate.setDate(startDateObj.getDate() + i);
    const dateStr = currentDate.toISOString().split('T')[0];
    const dayIndex = currentDate.getDay();
    // Convert Sunday (0) to index 6, Monday (1) to index 0, etc.
    const adjustedIndex = dayIndex === 0 ? 6 : dayIndex - 1;
    
    const duration = nightsMap.get(dateStr) ?? 0;
    chartData.push({
      label: dayNames[adjustedIndex],
      value: Math.round((duration / 60) * 10) / 10,
    });
  }
  
  return chartData;
}

// ============================================================================
// GET MONTHLY METRICS FUNCTION HELPERS
// ============================================================================

/**
 * Calculates previous month date range from a given start date
 */
export function calculatePreviousMonthDates(startDate: string): { startStr: string; endStr: string } {
  const startDateObj = new Date(startDate);
  const prevMonthEnd = new Date(startDateObj.getTime() - 86400000); // -1 day
  const prevMonthStart = new Date(prevMonthEnd.getFullYear(), prevMonthEnd.getMonth(), 1);
  
  return {
    startStr: prevMonthStart.toISOString().split('T')[0],
    endStr: prevMonthEnd.toISOString().split('T')[0],
  };
}

/**
 * Calculates aggregated metrics for a month's worth of night data
 */
export function calculateMonthMetrics(nights: MonthlyNightRow[]): {
  avgDuration: number;
  avgEfficiency: number;
  avgDeepSleep: number;
  totalDeepSleep: number;
  totalRemSleep: number;
  totalLightSleep: number;
  totalAwake: number;
  totalSleepTime: number;
  consistencyScore: number;
  nightsWithGoal: number;
} {
  const metrics = nights.reduce(
    (acc, { total_duration, sleep_efficiency, deep_sleep, rem_sleep, light_sleep, Go_to_sleep }) => ({
      totalDuration: acc.totalDuration + (total_duration ?? 0),
      durationCount: acc.durationCount + (total_duration != null ? 1 : 0),
      totalEfficiency: acc.totalEfficiency + (sleep_efficiency ?? 0),
      efficiencyCount: acc.efficiencyCount + (sleep_efficiency != null ? 1 : 0),
      totalDeepSleep: acc.totalDeepSleep + (deep_sleep ?? 0),
      deepSleepCount: acc.deepSleepCount + (deep_sleep != null ? 1 : 0),
      totalRemSleep: acc.totalRemSleep + (rem_sleep ?? 0),
      totalLightSleep: acc.totalLightSleep + (light_sleep ?? 0),
      sleepTimes: [...acc.sleepTimes, Go_to_sleep],
      nightsWithGoal: acc.nightsWithGoal + ((total_duration ?? 0) >= 480 ? 1 : 0),
    }),
    { 
      totalDuration: 0, 
      durationCount: 0, 
      totalEfficiency: 0, 
      efficiencyCount: 0, 
      totalDeepSleep: 0,
      deepSleepCount: 0,
      totalRemSleep: 0,
      totalLightSleep: 0,
      sleepTimes: [] as string[],
      nightsWithGoal: 0,
    }
  );

  const totalSleepTime = metrics.totalDeepSleep + metrics.totalRemSleep + metrics.totalLightSleep;

  return {
    avgDuration: metrics.durationCount > 0 ? metrics.totalDuration / metrics.durationCount : 0,
    avgEfficiency: metrics.efficiencyCount > 0 ? metrics.totalEfficiency / metrics.efficiencyCount : 0,
    avgDeepSleep: metrics.deepSleepCount > 0 ? metrics.totalDeepSleep / metrics.deepSleepCount : 0,
    totalDeepSleep: metrics.totalDeepSleep,
    totalRemSleep: metrics.totalRemSleep,
    totalLightSleep: metrics.totalLightSleep,
    totalAwake: Math.max(0, metrics.totalDuration - totalSleepTime),
    totalSleepTime,
    consistencyScore: calculateConsistencyScore(metrics.sleepTimes),
    nightsWithGoal: metrics.nightsWithGoal,
  };
}

/**
 * Builds comparison data for monthly metrics display
 */
export function buildMonthlyComparisonData(
  currentMetrics: ReturnType<typeof calculateMonthMetrics>,
  prevMetrics: ReturnType<typeof calculateMonthMetrics>,
  currentMonthLabel: string,
  prevMonthLabel: string
): MonthlyComparisonData {
  return {
    currentMonth: {
      label: currentMonthLabel,
      avgSleep: formatMinutesToDuration(currentMetrics.avgDuration),
      efficiency: `${Math.round(currentMetrics.avgEfficiency)}%`,
      deepSleep: formatMinutesToDuration(currentMetrics.avgDeepSleep),
    },
    lastMonth: {
      label: prevMonthLabel,
      avgSleep: formatMinutesToDuration(prevMetrics.avgDuration),
      efficiency: `${Math.round(prevMetrics.avgEfficiency)}%`,
      deepSleep: formatMinutesToDuration(prevMetrics.avgDeepSleep),
    },
  };
}

/**
 * Builds sleep stages breakdown data for monthly metrics
 */
export function buildMonthlySleepStagesData(
  metrics: ReturnType<typeof calculateMonthMetrics>
): SleepStageBreakdownItem[] {
  const total = metrics.totalSleepTime + metrics.totalAwake;
  if (total === 0) return [
    { stage: 'deep', percentage: 0, duration: '0h 0m' },
    { stage: 'rem', percentage: 0, duration: '0h 0m' },
    { stage: 'light', percentage: 0, duration: '0h 0m' },
    { stage: 'awake', percentage: 0, duration: '0h 0m' },
  ];

  const createStage = (stage: SleepStageBreakdownItem['stage'], minutes: number): SleepStageBreakdownItem => ({
    stage,
    percentage: Math.round((minutes / total) * 100),
    duration: formatMinutesToDuration(minutes),
  });

  return [
    createStage('deep', metrics.totalDeepSleep),
    createStage('rem', metrics.totalRemSleep),
    createStage('light', metrics.totalLightSleep),
    createStage('awake', metrics.totalAwake),
  ];
}

// ============================================================================
// GET YEARLY METRICS FUNCTION HELPERS
// ============================================================================

/**
 * Calculates aggregated metrics for a year's worth of night data
 */
export function calculateYearMetrics(nights: YearlyNightRow[]): {
  totalNights: number;
  totalHoursSlept: number;
  nightsWithGoal: number;
  excellentNights: number;
  moderateNights: number;
  poorNights: number;
} {
  return nights.reduce(
    (acc, { total_duration, sleep_efficiency }) => ({
      totalNights: acc.totalNights + 1,
      totalHoursSlept: acc.totalHoursSlept + (total_duration ?? 0),
      nightsWithGoal: acc.nightsWithGoal + ((total_duration ?? 0) >= 480 ? 1 : 0),
      excellentNights: acc.excellentNights + ((sleep_efficiency ?? 0) >= 80 ? 1 : 0),
      moderateNights: acc.moderateNights + ((sleep_efficiency ?? 0) >= 50 && (sleep_efficiency ?? 0) < 80 ? 1 : 0),
      poorNights: acc.poorNights + ((sleep_efficiency ?? 0) < 50 ? 1 : 0),
    }),
    { totalNights: 0, totalHoursSlept: 0, nightsWithGoal: 0, excellentNights: 0, moderateNights: 0, poorNights: 0 }
  );
}

/**
 * Builds quality distribution data for yearly metrics
 */
export function buildYearlyQualityDistribution(
  metrics: ReturnType<typeof calculateYearMetrics>
): YearlyDistributionItem[] {
  const total = metrics.totalNights || 1;
  
  return [
    {
      category: 'Excellent',
      range: '80–100%',
      percentage: Math.round((metrics.excellentNights / total) * 100),
      nightCount: metrics.excellentNights,
    },
    {
      category: 'Moderate',
      range: '50–79%',
      percentage: Math.round((metrics.moderateNights / total) * 100),
      nightCount: metrics.moderateNights,
    },
    {
      category: 'Poor',
      range: '0–49%',
      percentage: Math.round((metrics.poorNights / total) * 100),
      nightCount: metrics.poorNights,
    },
  ];
}

/**
 * Builds cumulative stats data for yearly metrics
 */
export function buildYearlyCumulativeStats(
  metrics: ReturnType<typeof calculateYearMetrics>
): CumulativeStatItem[] {
  const totalHours = Math.round(metrics.totalHoursSlept / 60);
  
  return [
    {
      label: 'Total Nights Tracked',
      value: metrics.totalNights.toString(),
      icon: 'Calendar',
    },
    {
      label: 'Total Hours Slept',
      value: `${totalHours.toLocaleString()}h`,
      icon: 'Clock',
    },
  ];
}

