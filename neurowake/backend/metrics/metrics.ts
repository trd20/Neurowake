/**
 * Metrics Backend Functions
 * 
 * Functions to fetch and process metrics data for the backend.
 */

import { supabase } from '@/lib/supabase';
import type { 
  DailyMetricsData, 
  DailyMetricsResponse, 
  SleepStageMetric, 
  NightRow, 
  WeeklyMetricsData, 
  WeeklyMetricsResponse, 
  WeeklyNightRow,
  MonthlyMetricsData,
  MonthlyMetricsResponse,
  MonthlyNightRow,
  YearlyMetricsData,
  YearlyMetricsResponse,
  YearlyNightRow,
} from '../types';
import { 
  formatMinutesToDuration,
  calculatePreviousWeekDates,
  calculateWeekMetrics,
  buildWeeklySummaryData,
  buildWeeklyComparisonData,
  buildWeeklyChartData,
  calculatePreviousMonthDates,
  calculateMonthMetrics,
  buildMonthlyComparisonData,
  buildMonthlySleepStagesData,
  calculateYearMetrics,
  buildYearlyQualityDistribution,
  buildYearlyCumulativeStats,
} from './helperFunctions';


// ============================================================================
// DAILY METRICS FUNCTION
// ============================================================================

/**
 * Fetches daily metrics for a specific date
 * @param userId - The authenticated user's ID
 * @param date - Date in "yyyy-MM-dd" format
 * @returns Promise with formatted daily metrics data or null if no data found
 */
export async function getDailyMetrics(
  userId: string, 
  date: string
): Promise<DailyMetricsResponse> {
  try {
    const { data: nightData, error: nightError } = await supabase
      .from('nights')
      .select('*')
      .eq('user_id', userId)
      .eq('date', date)
      .single();

    if (nightError) {
      if (nightError.code === 'PGRST116') return { data: null, error: null };
      return { data: null, error: nightError.message };
    }

    if (!nightData) return { data: null, error: null };

    const night = nightData as unknown as NightRow;
    const { deep_sleep, rem_sleep, light_sleep, total_duration, sleep_efficiency, Go_to_sleep } = night;
    
    const deepMin = deep_sleep ?? 0;
    const remMin = rem_sleep ?? 0;
    const lightMin = light_sleep ?? 0;
    const totalMin = total_duration ?? 0;
    const efficiency = sleep_efficiency ?? 0;
    
    const totalSleep = deepMin + remMin + lightMin;
    const awakeMin = totalMin - totalSleep;

    const stages: Array<{ stage: SleepStageMetric['stage']; duration: number; label: string }> = [
      { stage: 'deep', duration: deepMin, label: 'Deep Sleep' },
      { stage: 'light', duration: lightMin, label: 'Light Sleep' },
      { stage: 'rem', duration: remMin, label: 'REM Sleep' },
      { stage: 'awake', duration: awakeMin, label: 'Awake' },
    ];

    return { 
      data: {
        date: Go_to_sleep,
        fullDate: date,
        totalDuration: formatMinutesToDuration(totalMin),
        sleepEfficiency: efficiency,
        sleepStages: stages,
        deepSleepDuration: formatMinutesToDuration(deepMin),
        lightSleepDuration: formatMinutesToDuration(lightMin),
        remSleepDuration: formatMinutesToDuration(remMin),
        awakeDuration: formatMinutesToDuration(awakeMin),
      }, 
      error: null 
    };

  } catch (error) {
    console.error('[getDailyMetrics] Error:', error);
    return { 
      data: null, 
      error: error instanceof Error ? error.message : 'Unknown error occurred' 
    };
  }
}

// ============================================================================
// WEEKLY METRICS FUNCTION
// ============================================================================

/**
 * Fetches and calculates weekly metrics for a specific week
 * @param userId - The authenticated user's ID
 * @param startDate - Week start date in "yyyy-MM-dd" format
 * @param endDate - Week end date in "yyyy-MM-dd" format
 * @returns Promise with formatted weekly metrics data
 */
export async function getWeeklyMetrics(
  userId: string, 
  startDate: string,
  endDate: string
): Promise<WeeklyMetricsResponse> {
  try {
    const { startStr: prevWeekStartStr, endStr: prevWeekEndStr } = calculatePreviousWeekDates(startDate);

    const { data: currentWeekData, error: currentWeekError } = await supabase
      .from('nights')
      .select('date, total_duration, sleep_efficiency, Go_to_sleep')
      .eq('user_id', userId)
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: true });

    if (currentWeekError) return { data: null, error: currentWeekError.message };

    // Return null if no data exists for the current week
    if (!currentWeekData || currentWeekData.length === 0) {
      return { data: null, error: null };
    }

    const { data: prevWeekData } = await supabase
      .from('nights')
      .select('date, total_duration, sleep_efficiency, Go_to_sleep')
      .eq('user_id', userId)
      .gte('date', prevWeekStartStr)
      .lte('date', prevWeekEndStr)
      .order('date', { ascending: true });

    const currentNights = currentWeekData as unknown as WeeklyNightRow[];
    const prevNights = (prevWeekData ?? []) as unknown as WeeklyNightRow[];

    const currentMetrics = calculateWeekMetrics(currentNights);
    const prevMetrics = calculateWeekMetrics(prevNights);

    return { 
      data: {
        summaryData: buildWeeklySummaryData(currentMetrics, prevMetrics),
        comparisonData: buildWeeklyComparisonData(currentNights),
        chartData: buildWeeklyChartData(currentNights, startDate),
      }, 
      error: null 
    };

  } catch (error) {
    console.error('[getWeeklyMetrics] Error:', error);
    return { 
      data: null, 
      error: error instanceof Error ? error.message : 'Unknown error occurred' 
    };
  }
}


// ============================================================================
// MONTHLY METRICS FUNCTIONS
// ============================================================================

/**
 * Fetches and calculates monthly metrics for a specific month
 * @param userId - The authenticated user's ID
 * @param startDate - Month start date in "yyyy-MM-dd" format
 * @param endDate - Month end date in "yyyy-MM-dd" format
 * @returns Promise with formatted monthly metrics data
 */
export async function getMonthlyMetrics(
  userId: string,
  startDate: string,
  endDate: string
): Promise<MonthlyMetricsResponse> {
  try {
    const { startStr: prevMonthStartStr, endStr: prevMonthEndStr } = calculatePreviousMonthDates(startDate);

    const { data: currentMonthData, error: currentMonthError } = await supabase
      .from('nights')
      .select('date, total_duration, sleep_efficiency, Go_to_sleep, deep_sleep, rem_sleep, light_sleep')
      .eq('user_id', userId)
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: true });

    if (currentMonthError) return { data: null, error: currentMonthError.message };

    if (!currentMonthData?.length) {
      return { data: null, error: null };
    }

    const { data: prevMonthData } = await supabase
      .from('nights')
      .select('date, total_duration, sleep_efficiency, Go_to_sleep, deep_sleep, rem_sleep, light_sleep')
      .eq('user_id', userId)
      .gte('date', prevMonthStartStr)
      .lte('date', prevMonthEndStr)
      .order('date', { ascending: true });

    const currentNights = currentMonthData as unknown as MonthlyNightRow[];
    const prevNights = (prevMonthData ?? []) as unknown as MonthlyNightRow[];

    const currentMetrics = calculateMonthMetrics(currentNights);
    const prevMetrics = calculateMonthMetrics(prevNights);

    // Generate month labels
    const currentMonthDate = new Date(startDate);
    const prevMonthDate = new Date(prevMonthStartStr);
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const currentMonthLabel = monthNames[currentMonthDate.getMonth()];
    const prevMonthLabel = monthNames[prevMonthDate.getMonth()];

    // Calculate total days in month for goal calculation
    const totalDaysInMonth = new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth() + 1, 0).getDate();

    return {
      data: {
        goalProgress: {
          currentValue: currentMetrics.nightsWithGoal,
          goalValue: totalDaysInMonth,
          description: 'nights with 8+ hours',
        },
        comparisonData: buildMonthlyComparisonData(
          currentMetrics,
          prevMetrics,
          currentMonthLabel,
          prevMonthLabel
        ),
        sleepStagesData: buildMonthlySleepStagesData(currentMetrics),
      },
      error: null,
    };

  } catch (error) {
    console.error('[getMonthlyMetrics] Error:', error);
    return {
      data: null,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    };
  }
}

// ============================================================================

// ============================================================================
// YEARLY METRICS FUNCTIONS
// ============================================================================

/**
 * Fetches and calculates yearly metrics for a specific year
 * @param userId - The authenticated user's ID
 * @param startDate - Year start date in "yyyy-MM-dd" format
 * @param endDate - Year end date in "yyyy-MM-dd" format
 * @returns Promise with formatted yearly metrics data
 */
export async function getYearlyMetrics(
  userId: string,
  startDate: string,
  endDate: string
): Promise<YearlyMetricsResponse> {
  try {
    const { data: yearData, error: yearError } = await supabase
      .from('nights')
      .select('date, total_duration, sleep_efficiency')
      .eq('user_id', userId)
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: true });

    if (yearError) return { data: null, error: yearError.message };
    if (!yearData?.length) return { data: null, error: null };

    const nights = yearData as unknown as YearlyNightRow[];
    const metrics = calculateYearMetrics(nights);

    const totalDaysInYear = Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000) + 1;

    return {
      data: {
        goalProgress: {
          currentValue: metrics.nightsWithGoal,
          goalValue: totalDaysInYear,
          description: 'nights with 8+ hours of sleep',
        },
        qualityDistribution: buildYearlyQualityDistribution(metrics),
        cumulativeStats: buildYearlyCumulativeStats(metrics),
      },
      error: null,
    };
  } catch (error) {
    console.error('[getYearlyMetrics] Error:', error);
    return {
      data: null,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    };
  }
}

// ============================================================================