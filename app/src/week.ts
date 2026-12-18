import type { Log, PrevWeek } from './types';

const LONDON = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit',
});

/** YYYY-MM-DD in Europe/London. */
export function londonDate(d: Date): string {
  return LONDON.format(d);
}

/** Monday (YYYY-MM-DD, London) of the week containing d. */
export function weekStart(d: Date): string {
  const [y, m, day] = londonDate(d).split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, day));
  const sinceMonday = (utc.getUTCDay() + 6) % 7;
  utc.setUTCDate(utc.getUTCDate() - sinceMonday);
  return utc.toISOString().slice(0, 10);
}

const FLOOR_MINUTES = 240 as const;

export function hoursSummary(logs: Log[]): { minutes: number; floorMinutes: 240; bonusMinutes: number; onTrack: boolean } {
  const minutes = logs.reduce((n, l) => n + l.minutes, 0);
  return {
    minutes,
    floorMinutes: FLOOR_MINUTES,
    bonusMinutes: Math.max(0, minutes - FLOOR_MINUTES),
    onTrack: minutes >= FLOOR_MINUTES,
  };
}

/**
 * True if both of the last two weeks are over 18 hours, or both mostly hard or missing.
 * A week with no logs has a null share and never counts as hard, so a quiet fortnight does not trip it.
 */
export function burnoutGuard(prev: { hours: number; hardOrMissingShare: number | null }[]): boolean {
  if (prev.length < 2) return false;
  const last = prev.slice(-2);
  return last.every((w) => w.hours > 18) || last.every((w) => w.hardOrMissingShare !== null && w.hardOrMissingShare >= 0.5);
}

export type { PrevWeek };
