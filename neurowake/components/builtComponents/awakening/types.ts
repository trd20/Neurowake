export type AwakeningRouteKey = 'create' | 'tonight';

export interface AwakeningRoute {
  key: AwakeningRouteKey;
  title: string;
}

export interface AwakeningSchedule {
  bedtime: Date;
  wakeTime: Date;
  windowMinutes: number;
}
