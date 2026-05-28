import { supabase } from '@/lib/supabase';
import type { 
  CreateNightParams,
  CreateNightResponse,
  UpdateNightParams,
  UpdateNightResponse,
  DeleteNightResponse,
  GetTodayNightResponse,
  AwakeningNightRow } from '../types';

import {
  validateNightParams,
  getDateFromBedtime,
  formatNightData,
  ensureWakeTimeNextDay } from './helperFunctions';

export const createNight = async (userId: string, params: CreateNightParams): Promise<CreateNightResponse> => {
  try {
    const validation = validateNightParams(params);
    if (!validation.valid) return { success: false, error: validation.error || 'Invalid input' };

    const date = getDateFromBedtime(params.bedtime);
    const wakeTime = ensureWakeTimeNextDay(params.bedtime, params.wakeTime);

    const { data: existing } = await supabase
      .from('nights')
      .select('night_id')
      .eq('user_id', userId)
      .eq('date', date)
      .maybeSingle();

    if (existing) return { success: false, error: 'A night already exists for this date' };

    const { data, error } = await supabase
      .from('nights')
      .insert({
        user_id: userId,
        Go_to_sleep: params.bedtime.toISOString(),
        Max_wake_up: wakeTime.toISOString(),
        Awakening_window: params.windowMinutes,
        date,
      })
      .select('night_id')
      .single();

    if (error) return { success: false, error: error.message };
    return { success: true, nightId: data.night_id, error: null };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Failed to create night' };
  }
};

export const updateNight = async (userId: string, nightId: number, params: UpdateNightParams): Promise<UpdateNightResponse> => {
  try {
    const validation = validateNightParams(params);
    if (!validation.valid) return { success: false, error: validation.error || 'Invalid input' };

    const updateData: Record<string, any> = {};
    
    if (params.bedtime) {
      updateData.Go_to_sleep = params.bedtime.toISOString();
      if (params.bedtime) updateData.date = getDateFromBedtime(params.bedtime);
    }
    
    if (params.wakeTime) {
      const wakeTime = params.bedtime ? ensureWakeTimeNextDay(params.bedtime, params.wakeTime) : params.wakeTime;
      updateData.Max_wake_up = wakeTime.toISOString();
    }
    
    if (params.windowMinutes !== undefined) {
      updateData.Awakening_window = params.windowMinutes;
    }

    if (Object.keys(updateData).length === 0) {
      return { success: false, error: 'No fields to update' };
    }

    const { error } = await supabase
      .from('nights')
      .update(updateData)
      .eq('night_id', nightId)
      .eq('user_id', userId);

    if (error) return { success: false, error: error.message };
    return { success: true, error: null };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Failed to update night' };
  }
};

export const deleteNight = async (userId: string, nightId: number): Promise<DeleteNightResponse> => {
  try {
    const { error } = await supabase
      .from('nights')
      .delete()
      .eq('night_id', nightId)
      .eq('user_id', userId);

    if (error) return { success: false, error: error.message };
    return { success: true, error: null };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Failed to delete night' };
  }
};

export const getTodayNight = async (userId: string): Promise<GetTodayNightResponse> => {
  try {
    const today = new Date().toISOString().split('T')[0];
    
    const { data, error } = await supabase
      .from('nights')
      .select('*')
      .eq('user_id', userId)
      .eq('date', today)
      .maybeSingle();

    if (error) return { data: null, error: error.message };
    if (!data) return { data: null, error: null };

    return { data: formatNightData(data as AwakeningNightRow), error: null };
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Failed to fetch tonight\'s schedule' };
  }
};

