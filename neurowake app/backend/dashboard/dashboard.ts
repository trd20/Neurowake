/**
 * Dashboard Backend Functions
 */

import { supabase } from '@/lib/supabase';
import type { LastNightData, LastNightResponse, SleepStagePoint } from '../types';
import {
  type NightRow,
  formatTime12Hour,
  buildSleepStages,
  calculateAwakeningWindow,
  isWakeUpOptimal,
  formatMinutesToDuration,
} from './helperFunctions';


/**
 * Fetches and formats dashboard data for the current user
 * 
 * 1. Queries the nights table for the most recent night
 * 2. Queries the sleep_data table hypnogram data points ( ths are coming from the microcontroller which is only loggin the changes in sleep stages so that we can reconstruct the full hypnogram)
 * 3. Formats all timestamps to 12-hour format
 * 4. Calculates sleep stage percentages from hours
 * 5. Calculates awakening window times
 * 6. Calculates the metrics 
 * 7. Organizes hypnogram data points
 * 8. Returns all data formatted and ready for UI consumption
 * 
 * @param userId - The authenticated user's ID
 * @returns Promise with formatted dashboard data or null if no data found
 */
export async function getLastNight(userId: string): Promise<LastNightResponse> {
  try {
    // Query the nights table for the most recent night
    // RLS ensures user only sees their own data
    const { data: Night_data, error: Night_error } = await supabase
      .from('nights')
      .select('*')
      .eq('user_id', userId)
      .order('Go_to_sleep', { ascending: false })
      .limit(1)
      .single();

    // Handle query errors
    if (Night_error) {
      // PGRST116 means no rows found - not an error, just no data
      if (Night_error.code === 'PGRST116') {
        return { data: null, error: null };
      }
      
      console.error('Error fetching dashboard data:', Night_error);
      return { data: null, error: Night_error.message };
    }

    if (!Night_data) {
      return { data: null, error: null };
    }

    // Query the sleep_data table for hypnogram points for this night   
    

    const {data: Sleep_data, error: Sleep_error } = await supabase
      .from('sleep_data')
      .select('*')
      .eq('night_id', Night_data.night_id)
      .order('id', { ascending: true });

    // Handle query errors
    if (Sleep_error) {
      // PGRST116 means no rows found - not an error, just no data
      if (Sleep_error.code === 'PGRST116') {
        return { data: null, error: null };
      }
      
      console.error('Error fetching sleep data:', Sleep_error);
      return { data: null, error: Sleep_error.message };
    }

    

    // ---------------------------------------------------------------------------------------------------------
    // Format and calculate dashboard data


    const nightRow = Night_data as NightRow;
    
    // Use total_duration from database (in minutes), or calculate if not available
    const totalDurationMinutes = nightRow.total_duration || (
      nightRow.deep_sleep || 0) + (nightRow.rem_sleep || 0) + (nightRow.light_sleep || 0
    );
    const totalDurationStr = formatMinutesToDuration(totalDurationMinutes);
    
    // Calculate awakening window
    const awakeningWindow = calculateAwakeningWindow(
      nightRow.Max_wake_up,
      nightRow.Awakening_window
    );

    // ---------------------------------------------------------------------------------------------------------
    // Organize the data for the hypnogram

    const hypnogramPoints: SleepStagePoint[] = Sleep_data.map((point) => ({
      time: formatTime12Hour(point.created_at),
      stage: point.sleep_stage,
    }));
    



    // -----------------------------------------------------------------------------------------





    // Build formatted dashboard data object
    const dashboardData: LastNightData = {
      // For DashboardHeader
      lastNightDate: nightRow.Go_to_sleep,
      
      // For SleepTimesDisplay
      bedTime: formatTime12Hour(nightRow.Go_to_sleep),
      wakeTime: formatTime12Hour(nightRow.Max_wake_up),
      
      // For QuickMetricsCarousel
      efficiency: nightRow.sleep_efficiency || 0,
      totalDuration: totalDurationStr,
      stages: buildSleepStages(nightRow, totalDurationMinutes), // deep sleep, light sleep, rem sleep, awake
      awakenings: nightRow.awakenings || 0,
      remLatency: nightRow.rem_latency ? formatMinutesToDuration(nightRow.rem_latency) : '--',
      sleep_onset: nightRow.sleep_onset ? formatMinutesToDuration(nightRow.sleep_onset) : '--',

      
      // For AwakeningTimeline
      awakening: {
        targetWindowStart: awakeningWindow.start,
        targetWindowEnd: awakeningWindow.end,
        actualWakeUp: nightRow.Actual_wake_up 
          ? formatTime12Hour(nightRow.Actual_wake_up) 
          : 'N/A',
        isOptimal: isWakeUpOptimal(
          nightRow.Actual_wake_up,
          nightRow.Max_wake_up,
          nightRow.Awakening_window
        ),
      },

      // Hypnogram data points
      hypnogram: hypnogramPoints

    };


    return { data: dashboardData, error: null };

  } catch (error) {
    console.error('Unexpected error in getLastNight:', error);
    return {
      data: null,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    };
  }
}
