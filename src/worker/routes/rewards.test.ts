import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { demoCounter } from '../../apps/__fixtures__/demo-counter/manifest';
import { defineApp } from '../../apps/types';
import { createApp } from '../app';
import { getRewardState } from '../db/rewards';
import { makeUser, resetDb } from '../db/test-helpers';
import { createTestUser, get, postJson, sidCookie, testClock, type TestApp } from '../test/api';

// ENH-0035: reward XP from every game, counted on the server in the round's batch.

// 10:00 UTC = 11:00 in Oslo on 7 Dec.
const T0 = new Date('2026-12-07T10:00:00.000Z');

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

/** demo-counter: 10 XP per correct answer, at most 100 per round. */
const play = async (correct: number, body: Record<string, unknown> = {}) => {
  const res = await postJson(
    app,
    '/api/apps/demo-counter/results',
    { total: 10, correct, ...body },
    { cookie },
  );
  expect(res.status).toBe(200);
  return (await res.json()) as {
    xpAwarded: number;
    progress: { xp: number };
    reward: { xpAdded: number; capped: boolean; capReachedNow: boolean; unlocked: string[] };
  };
};

async function setRewards(rewardXp: number, day = '', dayXp = 0) {
  await env.DB.prepare(
    `INSERT INTO user_rewards (user_id, reward_xp, day, day_xp, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET reward_xp = excluded.reward_xp, day = excluded.day,
       day_xp = excluded.day_xp`,
  )
    .bind(userId, rewardXp, day, dayXp, T0.toISOString())
    .run();
}

describe('POST /api/apps/:appId/results adds reward XP', () => {
  it('adds the round XP and reports it', async () => {
    const body = await play(10);
    expect(body.xpAwarded).toBe(100);
    expect(body.reward).toEqual({
      xpAdded: 100,
      capped: false,
      capReachedNow: false,
      unlocked: [],
    });
    expect(await getRewardState(env.DB, userId)).toEqual({
      rewardXp: 100,
      day: '2026-12-07',
      dayXp: 100,
    });
  });

  it('ignores any reward field the client sends', async () => {
    const body = await play(1, { rewardXp: 8000, reward: { xpAdded: 400 }, xpAwarded: 999 });
    expect(body.reward.xpAdded).toBe(10);
    expect((await getRewardState(env.DB, userId)).rewardXp).toBe(10);
  });

  it('caps at 400 a day, never touches game XP, and starts again the next Oslo day', async () => {
    for (let i = 0; i < 3; i++) await play(10);
    // ENH-0043: the 4th round fills the cap (capReachedNow once), the 5th is already full.
    const fourth = await play(10);
    expect(fourth.reward).toEqual({
      xpAdded: 100,
      capped: true,
      capReachedNow: true,
      unlocked: [],
    });
    const fifth = await play(10);
    expect(fifth.reward).toEqual({ xpAdded: 0, capped: true, capReachedNow: false, unlocked: [] });
    expect(fifth.progress.xp).toBe(500); // game XP is not capped
    expect((await getRewardState(env.DB, userId)).rewardXp).toBe(400);

    // 23:00 UTC on 7 Dec is already 8 Dec in Oslo.
    clock.set(new Date('2026-12-07T23:00:00.000Z'));
    const next = await play(5);
    expect(next.reward).toEqual({ xpAdded: 50, capped: false, capReachedNow: false, unlocked: [] });
    expect(await getRewardState(env.DB, userId)).toEqual({
      rewardXp: 450,
      day: '2026-12-08',
      dayXp: 50,
    });
  });

  it('adds only the rest of the cap and says it is full', async () => {
    await setRewards(1000, '2026-12-07', 350);
    const body = await play(10);
    expect(body.reward).toEqual({ xpAdded: 50, capped: true, capReachedNow: true, unlocked: [] });
  });

  it('ENH-0043: a 0 XP round on a full day is capped but did not reach the cap now', async () => {
    await setRewards(1000, '2026-12-07', 400);
    const body = await play(0);
    expect(body.xpAwarded).toBe(0);
    expect(body.reward).toEqual({ xpAdded: 0, capped: true, capReachedNow: false, unlocked: [] });
  });

  it('reports a reward unlocked by this round once', async () => {
    await setRewards(240);
    expect((await play(2)).reward.unlocked).toEqual(['anchor']);
    expect((await play(2)).reward.unlocked).toEqual([]);
  });

  it('works for any installed app, with no app code', async () => {
    const other = defineApp({
      ...demoCounter,
      id: 'other-game',
      server: { ...demoCounter.server, applyResult: (prev) => ({ next: prev, xpAwarded: 7 }) },
    });
    const two = createApp({ now: clock.now, apps: [demoCounter, other] });
    const res = await postJson(
      two,
      '/api/apps/other-game/results',
      { total: 1, correct: 1 },
      {
        cookie,
      },
    );
    expect(((await res.json()) as { reward: unknown }).reward).toEqual({
      xpAdded: 7,
      capped: false,
      capReachedNow: false,
      unlocked: [],
    });
  });

  it('writes nothing for an invalid result', async () => {
    const res = await postJson(app, '/api/apps/demo-counter/results', { total: 0 }, { cookie });
    expect(res.status).toBe(400);
    const row = await env.DB.prepare('SELECT * FROM user_rewards').first();
    expect(row).toBeNull();
  });
});

describe('GET /api/me/rewards', () => {
  it('401 when signed out', async () => {
    const res = await get(app, '/api/me/rewards');
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: { code: 'AUTH_REQUIRED' } });
  });

  it('zero before any round', async () => {
    const res = await get(app, '/api/me/rewards', { cookie });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      rewards: { rewardXp: 0, todayXp: 0, dailyCap: 400, unlocked: [], equipped: null },
    });
  });

  it("returns only the signed-in kid's rewards, today's XP only for today", async () => {
    const other = await makeUser('kari');
    await env.DB.prepare(
      `INSERT INTO user_rewards (user_id, reward_xp, day, day_xp, updated_at)
       VALUES (?, 9000, '2026-12-07', 400, ?)`,
    )
      .bind(other.id, T0.toISOString())
      .run();
    await setRewards(1200, '2026-12-06', 300);
    const res = await get(app, '/api/me/rewards', { cookie });
    expect(await res.json()).toEqual({
      rewards: {
        rewardXp: 1200,
        todayXp: 0,
        dailyCap: 400,
        unlocked: ['anchor', 'shell', 'scarf', 'lighthouse'],
        equipped: null,
      },
    });
  });
});

describe('user_rewards table', () => {
  it('is deleted with the user (cascade)', async () => {
    await play(3);
    await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(userId).run();
    const row = await env.DB.prepare('SELECT * FROM user_rewards WHERE user_id = ?')
      .bind(userId)
      .first();
    expect(row).toBeNull();
  });

  it('migration 0004 backfills existing kids with their game XP, at most 1000', async () => {
    const a = await makeUser('anna');
    const b = await makeUser('bjorn');
    const progress = env.DB.prepare(
      `INSERT INTO app_progress (user_id, app_id, schema_version, xp, level, data, updated_at)
       VALUES (?, ?, 1, ?, 1, '{}', ?)`,
    );
    await env.DB.batch([
      progress.bind(a.id, 'tell-time', 300, T0.toISOString()),
      progress.bind(a.id, 'math', 130, T0.toISOString()),
      progress.bind(b.id, 'tell-time', 4000, T0.toISOString()),
      progress.bind(userId, 'tell-time', 0, T0.toISOString()),
    ]);
    // Re-run the backfill statement of migration 0004 on this data.
    const migration = env.TEST_MIGRATIONS.find((m) => m.name.startsWith('0004_'));
    const backfill = migration?.queries.find((q) => q.includes('INSERT INTO user_rewards'));
    expect(backfill).toBeDefined();
    await env.DB.prepare(backfill!).run();

    expect((await getRewardState(env.DB, a.id)).rewardXp).toBe(430);
    expect((await getRewardState(env.DB, b.id)).rewardXp).toBe(1000);
    expect(await getRewardState(env.DB, b.id)).toMatchObject({ day: '', dayXp: 0 });
    // A kid with 0 XP gets no row (reads as 0).
    const row = await env.DB.prepare('SELECT * FROM user_rewards WHERE user_id = ?')
      .bind(userId)
      .first();
    expect(row).toBeNull();
  });
});
