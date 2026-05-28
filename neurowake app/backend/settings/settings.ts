import { supabase } from '@/lib/supabase';
import type { PersonalInfoResponse, UpdateResponse, UpdatePersonalInfoParams, UserInfoRow, UpdatePasswordParams } from './types';
import { formatPersonalInfo, validatePersonalInfo, calculateAge, validatePassword } from './helperFunctions';

// ============================================================================
// PERSONAL INFORMATION FUNCTIONS
// ============================================================================

export const getPersonalInfo = async (userId: string): Promise<PersonalInfoResponse> => {
  try {
    const { data, error } = await supabase
      .from('user_info')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error) return { data: null, error: error.code === 'PGRST116' ? 'User profile not found' : error.message };
    if (!data) return { data: null, error: 'User profile not found' };

    return { data: formatPersonalInfo(data as UserInfoRow), error: null };
  } catch (error) {
    return { data: null, error: error instanceof Error ? error.message : 'Failed to fetch personal information' };
  }
};

export const updatePersonalInfo = async (userId: string, params: UpdatePersonalInfoParams): Promise<UpdateResponse> => {
  try {
    const validation = validatePersonalInfo(params);
    if (!validation.valid) return { success: false, error: validation.error || 'Invalid input' };

    const age = params.dateOfBirth && !params.age ? calculateAge(params.dateOfBirth) : params.age;
    
    const updateData = Object.fromEntries(
      Object.entries({
        user_name: params.userName,
        age,
        height: params.height,
        weight: params.weight,
        date_of_birth: params.dateOfBirth,
        exercise_index: params.exerciseIndex,
      }).filter(([_, v]) => v !== undefined)
    );

    const { error } = await supabase.from('user_info').update(updateData).eq('user_id', userId);
    if (error) return { success: false, error: error.message };

    return { success: true, error: null };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Failed to update personal information' };
  }
};

// ============================================================================
// ACCOUNT MANAGEMENT FUNCTIONS
// ============================================================================

export const changePassword = async (params: UpdatePasswordParams): Promise<UpdateResponse> => {
  try {
    const validation = validatePassword(params.newPassword);
    if (!validation.valid) return { success: false, error: validation.error || 'Invalid password' };

    const { error } = await supabase.auth.updateUser({ password: params.newPassword });
    if (error) return { success: false, error: error.message };

    return { success: true, error: null };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Failed to change password' };
  }
};

// ============================================================================
