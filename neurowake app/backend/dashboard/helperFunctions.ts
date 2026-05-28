import type { LastNightData, LastNightResponse, SleepStage, SleepStageData } from '../types';

/**
 * Database row from nights table
 */
export interface NightRow {
  sleep_onset: number; // minutes
  awakenings: number;
  rem_latency: number; // minutes
  onset: string;
  night_id: number;
  user_id: string;
  Go_to_sleep: string; // timestamptz
  Max_wake_up: string; // timestamptz
  Awakening_window: number; // minutes
  sleep_efficiency: number | null;
  deep_sleep: number | null; // minutes
  rem_sleep: number | null; // minutes
  light_sleep: number | null; // minutes
  total_duration: number | null; // minutes
  Actual_wake_up: string | null; // timestamptz
}


/**
 * Formats timestamp to 12-hour time format
 * @param timestamp - ISO timestamp string
 * @returns Time in "HH:MM AM/PM" format
 */
export function formatTime12Hour(timestamp: string): string {
  try {
    const date = new Date(timestamp);
    let hours = date.getHours();
    const minutes = date.getMinutes();
    const period = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${hours}:${minutes.toString().padStart(2, '0')} ${period}`;
  } catch (error) {
    console.error('Error formatting time:', error);
    return 'N/A';
  }
}


/**
 * Formats hours to "Xh Ym" format
 * @param hours - Hours as decimal (e.g., 1.5 hours)
 * @returns Duration string
 */
export function formatHoursToDuration(hours: number): string {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return `${h}h ${m}m`;
}

/**
 * Formats minutes to "Xh Ym" format
 * @param minutes - Total minutes
 * @returns Duration string in "Xh Ym" format
 */
export function formatMinutesToDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

/**
 * Builds sleep stage data array for UI
 * Note: Database stores sleep stages as MINUTES
 * @param nightRow - Database row
 * @param totalDurationMinutes - Total time in bed (minutes)
 * @returns Array of sleep stage data with percentages and durations
 */
export function buildSleepStages(nightRow: NightRow, totalDurationMinutes: number): SleepStageData[] {
  const stages: SleepStageData[] = [];
  
  // Calculate total sleep minutes (sum of all sleep stages)
  const totalSleepMinutes = 
    (nightRow.light_sleep || 0) +
    (nightRow.rem_sleep || 0) +
    (nightRow.deep_sleep || 0);
  
  // Calculate awake time (total duration - total sleep)
  const awakeMinutes = Math.max(0, totalDurationMinutes - totalSleepMinutes);
  
  // Add awake stage if there was any awake time
  if (awakeMinutes > 0) {
    stages.push({
      stage: 'awake',
      percentage: Math.round((awakeMinutes / totalDurationMinutes) * 100),
      duration: formatMinutesToDuration(awakeMinutes),
    });
  }
  
  // Add light sleep stage
  if (nightRow.light_sleep) {
    stages.push({
      stage: 'light',
      percentage: Math.round((nightRow.light_sleep / totalDurationMinutes) * 100),
      duration: formatMinutesToDuration(nightRow.light_sleep),
    });
  }
  
  // Add REM sleep stage
  if (nightRow.rem_sleep) {
    stages.push({
      stage: 'rem',
      percentage: Math.round((nightRow.rem_sleep / totalDurationMinutes) * 100),
      duration: formatMinutesToDuration(nightRow.rem_sleep),
    });
  }
  
  // Add deep sleep stage
  if (nightRow.deep_sleep) {
    stages.push({
      stage: 'deep',
      percentage: Math.round((nightRow.deep_sleep / totalDurationMinutes) * 100),
      duration: formatMinutesToDuration(nightRow.deep_sleep),
    });
  }
  
  return stages;
}

/**
 * Calculates awakening window start and end times
 * @param maxWakeUp - Maximum wake up timestamp
 * @param windowMinutes - Awakening window duration in minutes
 * @returns Object with formatted start and end times
 */
export function calculateAwakeningWindow(
  maxWakeUp: string,
  windowMinutes: number
): { start: string; end: string } {
  try {
    const maxTime = new Date(maxWakeUp);
    const startTime = new Date(maxTime.getTime() - windowMinutes * 60 * 1000);
    return {
      start: formatTime12Hour(startTime.toISOString()),
      end: formatTime12Hour(maxWakeUp),
    };
  } catch (error) {
    console.error('Error calculating awakening window:', error);
    return {
      start: formatTime12Hour(maxWakeUp),
      end: formatTime12Hour(maxWakeUp),
    };
  }
}

/**
 * Determines if wake-up was optimal (within the awakening window)
 * @param actualWakeUp - Actual wake up timestamp
 * @param maxWakeUp - Maximum wake up timestamp
 * @param windowMinutes - Awakening window duration in minutes
 * @returns True if optimal (within window), false otherwise
 */
export function isWakeUpOptimal(
  actualWakeUp: string | null,
  maxWakeUp: string,
  windowMinutes: number
): boolean {
  if (!actualWakeUp) return false;
  
  try {
    const actual = new Date(actualWakeUp);
    const max = new Date(maxWakeUp);
    const windowStart = new Date(max.getTime() - windowMinutes * 60 * 1000);
    
    // Check if actual wake-up is within the awakening window
    return actual >= windowStart && actual <= max;
  } catch (error) {
    return false;
  }
}