import { describe, expect, it } from 'vitest';
import {
  DAILY_GOAL_ROUNDS,
  EMPTY_DAILY_GOAL_STATE,
  applyCountedRound,
  previousDay,
  viewFor,
  type DailyGoalState,
} from './daily-goal';
import { rewardDay } from './rewards';

// ENH-0020: daily goal + days in a row. Pure rules; the SQL twin is tested in
// src/worker/db/daily-goal.test.ts against the same table of states.

const S = (day: string, rounds: number, streak: number, lastMetDay: string): DailyGoalState => ({
  day,
  rounds,
  streak,
  lastMetDay,
});

describe('previousDay', () => {
  it.each([
    ['2026-12-15', '2026-12-14'],
    ['2026-12-01', '2026-11-30'],
    ['2026-03-01', '2026-02-28'],
    ['2028-03-01', '2028-02-29'],
    ['2027-01-01', '2026-12-31'],
    ['2026-03-30', '2026-03-29'],
    ['2026-10-26', '2026-10-25'],
  ])('%s -> %s', (day, prev) => {
    expect(previousDay(day)).toBe(prev);
  });

  it('is empty for anything that is not a YYYY-MM-DD day', () => {
    expect(previousDay('')).toBe('');
    expect(previousDay('2026-12-1')).toBe('');
    expect(previousDay('nope')).toBe('');
  });
});

describe('applyCountedRound and viewFor', () => {
  const today = '2026-12-15';

  it('the goal is 3 rounds', () => {
    expect(DAILY_GOAL_ROUNDS).toBe(3);
  });

  it('first round ever: 1 of 3, no days in a row', () => {
    const { next, justMet } = applyCountedRound(EMPTY_DAILY_GOAL_STATE, today);
    expect(justMet).toBe(false);
    expect(next).toEqual(S(today, 1, 0, ''));
    expect(viewFor(next, today)).toEqual({ goal: 3, today: 1, metToday: false, daysInRow: 0 });
  });

  it('2nd and 3rd today: the 3rd meets the goal and starts the run at 1', () => {
    const second = applyCountedRound(S(today, 1, 0, ''), today);
    expect(second).toEqual({ next: S(today, 2, 0, ''), justMet: false });
    const third = applyCountedRound(second.next, today);
    expect(third).toEqual({ next: S(today, 3, 1, today), justMet: true });
    expect(viewFor(third.next, today)).toEqual({
      goal: 3,
      today: 3,
      metToday: true,
      daysInRow: 1,
    });
  });

  it('4th today: no new notice, the view still shows 3 of 3', () => {
    const { next, justMet } = applyCountedRound(S(today, 3, 1, today), today);
    expect(justMet).toBe(false);
    expect(next).toEqual(S(today, 4, 1, today));
    expect(viewFor(next, today).today).toBe(3);
  });

  it('new day after meeting the goal yesterday: count restarts, the run goes on', () => {
    const met = S('2026-12-14', 5, 4, '2026-12-14');
    expect(viewFor(met, today)).toEqual({ goal: 3, today: 0, metToday: false, daysInRow: 4 });
    let s = applyCountedRound(met, today).next;
    expect(s).toEqual(S(today, 1, 4, '2026-12-14'));
    s = applyCountedRound(s, today).next;
    const third = applyCountedRound(s, today);
    expect(third).toEqual({ next: S(today, 3, 5, today), justMet: true });
    expect(viewFor(third.next, today).daysInRow).toBe(5);
  });

  it("met yesterday, not yet today: yesterday's run still shows", () => {
    const s = S(today, 2, 4, '2026-12-14');
    expect(viewFor(s, today)).toEqual({ goal: 3, today: 2, metToday: false, daysInRow: 4 });
  });

  it('a gap of a whole day: the run is gone and the next goal met starts it at 1', () => {
    const old = S('2026-12-13', 3, 6, '2026-12-13');
    expect(viewFor(old, today)).toEqual({ goal: 3, today: 0, metToday: false, daysInRow: 0 });
    let s = old;
    for (let i = 0; i < 2; i++) s = applyCountedRound(s, today).next;
    expect(viewFor(s, today).daysInRow).toBe(0);
    const third = applyCountedRound(s, today);
    expect(third).toEqual({ next: S(today, 3, 1, today), justMet: true });
  });

  it('played on a day without meeting it, then nothing: no run is shown', () => {
    const s = S('2026-12-14', 2, 0, '');
    expect(viewFor(s, today)).toEqual({ goal: 3, today: 0, metToday: false, daysInRow: 0 });
  });
});

describe('the day switches at 00:00 Europe/Oslo (via rewardDay), including DST days', () => {
  /** Plays `n` counted rounds at `at`. */
  const playAt = (state: DailyGoalState, at: string, n = 1) => {
    let s = state;
    let met = false;
    for (let i = 0; i < n; i++) {
      const r = applyCountedRound(s, rewardDay(new Date(at)));
      s = r.next;
      met ||= r.justMet;
    }
    return { s, met };
  };

  it('winter: 22:59 UTC is still today, 23:00 UTC is tomorrow (not UTC midnight)', () => {
    let { s } = playAt(EMPTY_DAILY_GOAL_STATE, '2026-12-14T22:59:59.000Z', 2);
    expect(s.day).toBe('2026-12-14');
    // 00:00 Oslo: a new day, so this is the 1st round of 15 Dec, not the 3rd of 14 Dec.
    ({ s } = playAt(s, '2026-12-14T23:00:00.000Z'));
    expect(s).toEqual(S('2026-12-15', 1, 0, ''));
  });

  it('spring-forward day (29 Mar 2026, 23 h): starts 23:00 UTC on 28 Mar, ends 22:00 UTC', () => {
    let { s, met } = playAt(EMPTY_DAILY_GOAL_STATE, '2026-03-28T22:59:00.000Z', 3);
    expect(met).toBe(true);
    expect(s).toEqual(S('2026-03-28', 3, 1, '2026-03-28'));
    ({ s, met } = playAt(s, '2026-03-28T23:00:00.000Z', 3));
    expect(met).toBe(true);
    expect(s).toEqual(S('2026-03-29', 3, 2, '2026-03-29'));
    // 21:59 UTC on 29 Mar is 23:59 CEST: still 29 Mar. 22:00 UTC is 30 Mar.
    expect(rewardDay(new Date('2026-03-29T21:59:59.000Z'))).toBe('2026-03-29');
    ({ s, met } = playAt(s, '2026-03-29T22:00:00.000Z', 3));
    expect(met).toBe(true);
    expect(s).toEqual(S('2026-03-30', 3, 3, '2026-03-30'));
    expect(viewFor(s, '2026-03-30').daysInRow).toBe(3);
  });

  it('fall-back day (25 Oct 2026, 25 h): starts 22:00 UTC on 24 Oct, ends 23:00 UTC', () => {
    let { s } = playAt(EMPTY_DAILY_GOAL_STATE, '2026-10-24T21:59:00.000Z', 3);
    expect(s.lastMetDay).toBe('2026-10-24');
    ({ s } = playAt(s, '2026-10-24T22:00:00.000Z', 3));
    expect(s).toEqual(S('2026-10-25', 3, 2, '2026-10-25'));
    // 22:30 UTC on 25 Oct is 23:30 CET: still 25 Oct (it would be 26 Oct in CEST).
    expect(rewardDay(new Date('2026-10-25T22:30:00.000Z'))).toBe('2026-10-25');
    ({ s } = playAt(s, '2026-10-25T23:00:00.000Z', 3));
    expect(s).toEqual(S('2026-10-26', 3, 3, '2026-10-26'));
  });
});
