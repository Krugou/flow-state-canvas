const HOUR = 3_600_000;

/** The most recent time the clock read `hour`:00, at or before `now`. */
export function lastReset(now: number, hour: number): number {
  const date = new Date(now);
  date.setHours(hour, 0, 0, 0);
  if (date.getTime() > now) date.setDate(date.getDate() - 1);
  return date.getTime();
}

/** The next time the clock will read `hour`:00, strictly after `now`. */
export function nextReset(now: number, hour: number): number {
  const date = new Date(lastReset(now, hour));
  date.setDate(date.getDate() + 1);
  date.setHours(hour, 0, 0, 0);
  return date.getTime();
}

/** 0 in the morning, easing to 1 by evening, measured from the daily reset. */
export function dayWarmth(now: number, hour: number): number {
  const t = Math.min(1, Math.max(0, ((now - lastReset(now, hour)) / HOUR - 3) / 13));
  return t * t * (3 - 2 * t);
}
