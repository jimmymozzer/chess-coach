import { describe, expect, it } from 'vitest';
import { burnoutGuard, hoursSummary, londonDate, weekStart } from './week';
import type { Log } from './types';

const log = (minutes: number): Log => ({ id: 'x', at: '', taskId: null, minutes, feel: null, note: null, source: 'app' });

describe('londonDate', () => {
  it('uses the London date in winter', () => {
    expect(londonDate(new Date('2026-12-20T23:30:00Z'))).toBe('2026-12-20');
  });
  it('uses the London date across midnight UTC in summer (BST)', () => {
    expect(londonDate(new Date('2027-06-01T23:30:00Z'))).toBe('2027-06-02');
  });
});

describe('weekStart', () => {
  it('returns the Monday of a Sunday', () => {
    expect(weekStart(new Date('2026-12-20T12:00:00Z'))).toBe('2026-12-14');
  });
  it('returns the same day for a Monday', () => {
    expect(weekStart(new Date('2026-12-14T09:00:00Z'))).toBe('2026-12-14');
  });
  it('uses the London date for Sunday night in BST', () => {
    // 23:30 UTC Sunday 6 June 2027 is already Monday 7 June in London
    expect(weekStart(new Date('2027-06-06T23:30:00Z'))).toBe('2027-06-07');
  });
});

describe('hoursSummary', () => {
  it('shows bonus beyond the floor', () => {
    expect(hoursSummary([log(200), log(100)])).toEqual({ minutes: 300, floorMinutes: 240, bonusMinutes: 60, onTrack: true });
  });
  it('is not on track below the floor', () => {
    expect(hoursSummary([log(120)])).toEqual({ minutes: 120, floorMinutes: 240, bonusMinutes: 0, onTrack: false });
  });
});

describe('burnoutGuard', () => {
  it('trips on two weeks over 18 hours', () => {
    expect(burnoutGuard([{ hours: 19, hardOrMissingShare: 0 }, { hours: 20, hardOrMissingShare: 0 }])).toBe(true);
  });
  it('does not trip when only one week is over', () => {
    expect(burnoutGuard([{ hours: 19, hardOrMissingShare: 0 }, { hours: 10, hardOrMissingShare: 0 }])).toBe(false);
  });
  it('trips on two weeks of mostly hard or missing', () => {
    expect(burnoutGuard([{ hours: 5, hardOrMissingShare: 0.5 }, { hours: 6, hardOrMissingShare: 0.6 }])).toBe(true);
  });
  it('does not trip on two empty weeks (null share, no hours)', () => {
    expect(burnoutGuard([{ hours: 0, hardOrMissingShare: null }, { hours: 0, hardOrMissingShare: null }])).toBe(false);
  });
  it('does not trip when one week is empty and the other mostly hard', () => {
    expect(burnoutGuard([{ hours: 0, hardOrMissingShare: null }, { hours: 6, hardOrMissingShare: 1 }])).toBe(false);
  });
  it('still trips on two real hard weeks after an empty one', () => {
    expect(burnoutGuard([{ hours: 0, hardOrMissingShare: null }, { hours: 5, hardOrMissingShare: 0.8 }, { hours: 6, hardOrMissingShare: 0.7 }])).toBe(true);
  });
  it('needs two weeks of data', () => {
    expect(burnoutGuard([{ hours: 30, hardOrMissingShare: 1 }])).toBe(false);
  });
});
