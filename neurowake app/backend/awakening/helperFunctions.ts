import type { CreateNightParams, AwakeningNightRow, NightData, UpdateNightParams } from '../types';

export const SLEEP_DURATION = {
  MIN_HOURS: 4,
  MAX_HOURS: 12,
  MIN_MINUTES: 4 * 60,
  MAX_MINUTES: 12 * 60,
} as const;

export const AWAKENING_WINDOW = {
  MIN: 0,
  MAX: 60,
} as const;

export const diffMinutesAcrossMidnight = (start: Date, end: Date): number => {
  let diff = (end.getTime() - start.getTime()) / 60000;
  if (diff < 0) diff += 24 * 60;
  return Math.round(diff);
};

export const addMinutes = (date: Date, minutes: number): Date => {
  return new Date(date.getTime() + minutes * 60000);
};

export const validateNightParams = (params: CreateNightParams | UpdateNightParams): { valid: boolean; error?: string } => {
  if ('bedtime' in params && 'wakeTime' in params && params.bedtime && params.wakeTime) {
    const duration = diffMinutesAcrossMidnight(params.bedtime, params.wakeTime);
    if (duration < SLEEP_DURATION.MIN_MINUTES || duration > SLEEP_DURATION.MAX_MINUTES) {
      return { valid: false, error: `Sleep duration must be between ${SLEEP_DURATION.MIN_HOURS}h and ${SLEEP_DURATION.MAX_HOURS}h` };
    }
  }
  
  if ('windowMinutes' in params && params.windowMinutes !== undefined) {
    if (params.windowMinutes < AWAKENING_WINDOW.MIN || params.windowMinutes > AWAKENING_WINDOW.MAX) {
      return { valid: false, error: `Awakening window must be between ${AWAKENING_WINDOW.MIN} and ${AWAKENING_WINDOW.MAX} minutes` };
    }
  }
  
  return { valid: true };
};

export const getDateFromBedtime = (bedtime: Date): string => {
  const date = new Date(bedtime);
  if (date.getHours() < 12) date.setDate(date.getDate() - 1);
  return date.toISOString().split('T')[0];
};

export const ensureWakeTimeNextDay = (bedtime: Date, wakeTime: Date): Date => {
  const wake = new Date(wakeTime);
  if (wake <= bedtime) {
    wake.setDate(wake.getDate() + 1);
  }
  return wake;
};

export const formatNightData = (row: AwakeningNightRow): NightData => ({
  bedtime: new Date(row.Go_to_sleep),
  wakeTime: new Date(row.Max_wake_up),
  windowMinutes: row.Awakening_window,
  date: row.date || getDateFromBedtime(new Date(row.Go_to_sleep)),
  nightId: row.night_id,
});

export const buildDefaultTimes = () => {
  const now = new Date();
  const bedtime = new Date(now);
  bedtime.setHours(23, 0, 0, 0);
  const wake = new Date(bedtime);
  wake.setDate(wake.getDate() + 1);
  wake.setHours(7, 0, 0, 0);
  return { bedtime, wake, windowMinutes: 25 };
};