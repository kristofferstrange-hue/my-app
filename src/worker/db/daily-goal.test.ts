import { beforeEach, describe, expect, it } from 'vitest';
import {
  EMPTY_DAILY_GOAL_STATE,
  applyCountedRound,
  viewFor,
  type DailyGoalState,
} from '../../shared/daily-goal';
import { dailyGoalStatement, getDailyGoalState, roundDailyGoalFrom } from './daily-goal';
import { db, makeUser, resetDb } from './test-helpers';

// ENH-0020: the upsert in SQL does exactly what applyCountedRound does (same pattern as the
// reward track). Each case stores a state, runs the statement in a batch, and compares.

const TODAY = '2026-12-15';
const TS = '2026-12-15T10:00:00.000Z';

const S = (day: string, rounds: number, streak: number, lastMetDay: string): DailyGoalState => ({
  day,
  rounds,
  streak,
  lastMetDay,
});

const CASES: [string, DailyGoalState | null][] = [
  ['no row yet (first round ever)', null],
  ['1st today done', S(TODAY, 1, 0, '')],
  ['2nd today done (next one meets the goal)', S(TODAY, 2, 0, '')],
  ['2nd today, met yesterday', S(TODAY, 2, 4, '2026-12-14')],
  ['goal already met today', S(TODAY, 3, 2, TODAY)],
  ['well past the goal today', S(TODAY, 7, 2, TODAY)],
  ['met yesterday, first round today', S('2026-12-14', 3, 4, '2026-12-14')],
  ['gap of 2 days', S('2026-12-13', 5, 9, '2026-12-13')],
  ['played yesterday without meeting it', S('2026-12-14', 2, 3, '2026-12-12')],
  ['month end: met on 30 Nov, today is 1 Dec', S('2026-11-30', 3, 1, '2026-11-30')],
];

let userId: number;

beforeEach(async () => {
  await resetDb();
  userId = (await makeUser('ola')).id;
});

async function store(state: DailyGoalState): Promise<void> {
  await db()
    .prepare(
      `INSERT INTO user_daily_goal (user_id, day, rounds, streak, last_met_day, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(userId, state.day, state.rounds, state.streak, state.lastMetDay, TS)
    .run();
}

async function runOnce(today: string) {
  const [res] = await db().batch([dailyGoalStatement(db(), { userId, today, ts: TS })]);
  return roundDailyGoalFrom(res, today);
}

describe('dailyGoalStatement == applyCountedRound', () => {
  it.each(CASES)('%s', async (_name, stored) => {
    if (stored) await store(stored);
    const today = _name.startsWith('month end') ? '2026-12-01' : TODAY;
    const expected = applyCountedRound(stored ?? EMPTY_DAILY_GOAL_STATE, today);

    const { state, dailyGoal } = await runOnce(today);
    expect(state).toEqual(expected.next);
    expect(dailyGoal).toEqual({ view: viewFor(expected.next, today), justMet: expected.justMet });
    expect(await getDailyGoalState(db(), userId)).toEqual(expected.next);
  });

  it('three rounds in a row from nothing: justMet only on the 3rd, never on the 4th', async () => {
    const met: boolean[] = [];
    for (let i = 0; i < 4; i++) met.push((await runOnce(TODAY)).dailyGoal.justMet);
    expect(met).toEqual([false, false, true, false]);
    expect(await getDailyGoalState(db(), userId)).toEqual(S(TODAY, 4, 1, TODAY));
  });

  it('two rounds in one batch both count (atomic upserts)', async () => {
    await store(S(TODAY, 1, 0, ''));
    const stmt = () => dailyGoalStatement(db(), { userId, today: TODAY, ts: TS });
    const [a, b] = await db().batch([stmt(), stmt()]);
    expect(roundDailyGoalFrom(a, TODAY).dailyGoal.justMet).toBe(false);
    expect(roundDailyGoalFrom(b, TODAY).dailyGoal.justMet).toBe(true);
    expect(await getDailyGoalState(db(), userId)).toEqual(S(TODAY, 3, 1, TODAY));
  });

  it('no row reads as the empty state', async () => {
    expect(await getDailyGoalState(db(), userId)).toEqual(EMPTY_DAILY_GOAL_STATE);
  });
});
