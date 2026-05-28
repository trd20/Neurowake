import type { UserInfoRow, PersonalInfoData, UpdatePersonalInfoParams } from '../types';

export const VALIDATION_RANGES = {
  age: { min: 0, max: 150 },
  height: { min: 50, max: 300 },
  weight: { min: 20, max: 500 },
  exerciseIndex: { min: 0, max: 2 },
} as const;

export const PASSWORD_REQUIREMENTS = {
  minLength: 8,
  requiresUppercase: true,
  requiresLowercase: true,
  requiresNumber: true,
  requiresSpecial: true,
} as const;

export const formatPersonalInfo = (row: UserInfoRow): PersonalInfoData => ({
  userName: row.user_name,
  age: row.age,
  height: row.height,
  weight: row.weight,
  dateOfBirth: row.date_of_birth,
  exerciseIndex: row.exercise_index,
});

export const calculateAge = (dob: string): number => {
  const birth = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) age--;
  return age;
};

export const validatePersonalInfo = (params: UpdatePersonalInfoParams): { valid: boolean; error?: string } => {
  if (!params.userName?.trim()) return { valid: false, error: 'User name is required' };
  
  const checks: [keyof typeof VALIDATION_RANGES, number | null | undefined, string][] = [
    ['age', params.age, 'Age'],
    ['height', params.height, 'Height'],
    ['weight', params.weight, 'Weight'],
    ['exerciseIndex', params.exerciseIndex, 'Exercise index'],
  ];
  
  for (const [key, value, label] of checks) {
    if (value != null) {
      const { min, max } = VALIDATION_RANGES[key];
      if (value < min || value > max) {
        return { valid: false, error: `${label} must be between ${min} and ${max}` };
      }
    }
  }
  
  return { valid: true };
};

export const validatePassword = (password: string): { valid: boolean; error?: string } => {
  if (password.length < PASSWORD_REQUIREMENTS.minLength) {
    return { valid: false, error: `Password must be at least ${PASSWORD_REQUIREMENTS.minLength} characters` };
  }
  if (PASSWORD_REQUIREMENTS.requiresUppercase && !/[A-Z]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one uppercase letter' };
  }
  if (PASSWORD_REQUIREMENTS.requiresLowercase && !/[a-z]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one lowercase letter' };
  }
  if (PASSWORD_REQUIREMENTS.requiresNumber && !/[0-9]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one number' };
  }
  if (PASSWORD_REQUIREMENTS.requiresSpecial && !/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one special character' };
  }
  return { valid: true };
};
