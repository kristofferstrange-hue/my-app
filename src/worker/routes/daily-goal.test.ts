import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { demoCounter } from '../../apps/__fixtures__/demo-counter/manifest';
import type { DailyGoalView, RoundDailyGoal } from '../../shared/daily-goal';
import { createApp } from '../app';
import { getDailyGoalState } from '../db/daily-goal';
import { resetDb } from '../db/test-helpers';
import { createTestUser, get, postJson, sidCookie, testClock, type TestApp } from '../test/api';

// ENH-0020: daily goal on the server. Counted only from the server's xpAwarded, in the round's
// batch; read with GET /api/me/daily-goal. Days are Europe/Oslo days (fake clock here).

// 10:00 UTC = 11:00 in Oslo on 15 Dec.
const T0 = new Date('2026-12-15T10:00:00.000Z');

let clock: ReturnType<typeof testClock>;
let app: TestApp;
let cookie: string;
let userId: number;

beforeEach(async () => {
  await resetDb();
  clock = testClock(T0);
  app = createApp({ now: clock.now, apps: [demoCounter] });
  userId = (await createTestUser('ola', '1234')).id;
  cookie = sidCookie(await postJson(app, '/api/auth/login', { username: 'ola', pin: '1234' }));
});

/** demo-counter: 10 XP per correct answer. */
async function play(correct: number, body: Record<string, unknown> = {}) {
  const res = await postJson(
    app,
    '/api/apps/demo-counter/results',
    { total: 10, correct, ...body },
    { cookie },
  );
  expect(res.status).toBe(200);
  return (await res.json()) as { xpAwarded: number; dailyGoal?: RoundDailyGoal };
}

async function view(): Promise<DailyGoalView> {
  const res = await get(app, '/api/me/daily-goal', { cookie });
  expect(res.status).toBe(200);
  return ((await res.json()) as { dailyGoal: DailyGoalView }).dailyGoal;
}

describe('GET /api/me/daily-goal', () => {
  it('is 401 AUTH_REQUIRED signed out', async () => {
    const res = await get(app, '/api/me/daily-goal');
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: { code: 'AUTH_REQUIRED' } });
  });

  it('starts at 0 of 3 with no days in a row (no row is written by reading)', async () => {
    expect(await view()).toEqual({ goal: 3, today: 0, metToday: false, daysInRow: 0 });
    expect((await getDailyGoalState(env.DB, userId)).day).toBe('');
  });
});

describe('POST /api/apps/:appId/results counts towards the daily goal', () => {
  it('a round with XP counts; justMet only on the 3rd; a 4th shows no new notice', async () => {
    const first = await play(1);
    expect(first.dailyGoal).toEqual({
      view: { goal: 3, today: 1, metToday: false, daysInRow: 0 },
      justMet: false,
    });
    expect((await play(5)).dailyGoal?.justMet).toBe(false);
    const third = await play(10);
    expect(third.dailyGoal).toEqual({
      view: { goal: 3, today: 3, metToday: true, daysInRow: 1 },
      justMet: true,
    });
    const fourth = await play(10);
    expect(fourth.dailyGoal).toEqual({
      view: { goal: 3, today: 3, metToday: true, daysInRow: 1 },
      justMet: false,
    });
    expect(await view()).toEqual({ goal: 3, today: 3, metToday: true, daysInRow: 1 });
  });

  it('a 0 XP round does not count and has no dailyGoal in the answer', async () => {
    const zero = await play(0);
    expect(zero.xpAwarded).toBe(0);
    expect(zero.dailyGoal).toBeUndefined();
    expect(await view()).toEqual({ goal: 3, today: 0, metToday: false, daysInRow: 0 });
  });

  it('ignores any daily goal field the client sends', async () => {
    const res = await play(0, { dailyGoal: { justMet: true }, rounds: 3, xpAwarded: 50 });
    expect(res.dailyGoal).toBeUndefined();
    expect((await view()).today).toBe(0);
  });

  it('two rounds saved at the same moment both count', async () => {
    await Promise.all([play(1), play(1)]);
    expect((await view()).today).toBe(2);
    const results = await Promise.all([play(1), play(1)]);
    // Exactly one of the two crossed the goal.
    expect(results.filter((r) => r.dailyGoal?.justMet)).toHaveLength(1);
    expect(await getDailyGoalState(env.DB, userId)).toMatchObject({ rounds: 4, streak: 1 });
  });

  it('days in a row: +1 the next Oslo day, kept until that day ends, gone after a gap', async () => {
    for (let i = 0; i < 3; i++) await play(1);
    // 23:00 UTC = 00:00 in Oslo on 16 Dec (winter time): a new day.
    clock.set(new Date('2026-12-15T23:00:00.000Z'));
    expect(await view()).toEqual({ goal: 3, today: 0, metToday: false, daysInRow: 1 });
    await play(1);
    await play(1);
    // Met yesterday, not yet today: yesterday's run is still there.
    expect(await view()).toMatchObject({ today: 2, daysInRow: 1 });
    expect((await play(1)).dailyGoal).toEqual({
      view: { goal: 3, today: 3, metToday: true, daysInRow: 2 },
      justMet: true,
    });
    // 17 Dec missed entirely; on 18 Dec the run is gone and starts again at 1.
    clock.set(new Date('2026-12-18T08:00:00.000Z'));
    expect(await view()).toEqual({ goal: 3, today: 0, metToday: false, daysInRow: 0 });
    for (let i = 0; i < 2; i++) await play(1);
    expect((await play(1)).dailyGoal?.view.daysInRow).toBe(1);
  });

  it('switches day at 00:00 Oslo on the spring DST day, not at UTC midnight', async () => {
    // 22:30 UTC on 28 Mar = 23:30 CET, still 28 Mar.
    clock.set(new Date('2026-03-28T22:30:00.000Z'));
    for (let i = 0; i < 3; i++) await play(1);
    // 23:00 UTC = 00:00 on 29 Mar (the 23-hour day).
    clock.set(new Date('2026-03-28T23:00:00.000Z'));
    expect(await view()).toMatchObject({ today: 0, daysInRow: 1 });
    for (let i = 0; i < 3; i++) await play(1);
    // 22:00 UTC on 29 Mar = 00:00 CEST on 30 Mar.
    clock.set(new Date('2026-03-29T22:00:00.000Z'));
    expect(await view()).toEqual({ goal: 3, today: 0, metToday: false, daysInRow: 2 });
  });

  it('switches day at 00:00 Oslo on the autumn DST day', async () => {
    // 22:00 UTC on 24 Oct = 00:00 CEST on 25 Oct (the 25-hour day).
    clock.set(new Date('2026-10-24T22:00:00.000Z'));
    for (let i = 0; i < 3; i++) await play(1);
    // 22:30 UTC on 25 Oct = 23:30 CET, still 25 Oct.
    clock.set(new Date('2026-10-25T22:30:00.000Z'));
    expect(await view()).toMatchObject({ today: 3, metToday: true });
    // 23:00 UTC = 00:00 CET on 26 Oct.
    clock.set(new Date('2026-10-25T23:00:00.000Z'));
    expect(await view()).toEqual({ goal: 3, today: 0, metToday: false, daysInRow: 1 });
  });
});
