export function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

// Returns a positive duration in minutes. If end is before start, it is assumed to be on the next day.
export function diffMinutesAcrossMidnight(start: Date, end: Date) {
  const raw = (end.getTime() - start.getTime()) / 60000;
  if (raw >= 0) return Math.round(raw);
  return Math.round(raw + 24 * 60);
}

export function formatTime(date: Date) {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDuration(minutes: number) {
  const clamped = Math.max(0, Math.round(minutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
