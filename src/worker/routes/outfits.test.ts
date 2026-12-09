import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { getEquipped } from '../db/rewards';
import { makeUser, resetDb } from '../db/test-helpers';
import {
  createTestUser,
  get,
  patchJson,
  postJson,
  sidCookie,
  testClock,
  type TestApp,
} from '../test/api';

// ENH-0040: choosing Otto's outfit. Unlocks follow reward XP only; the server checks them.

const T0 = new Date('2026-12-08T10:00:00.000Z');

let app: TestApp;
let cookie: string;
let userId: number;

beforeEach(async () => {
  await resetDb();
  app = createApp({ now: testClock(T0).now });
  userId = (await createTestUser('ola', '1234')).id;
  cookie = sidCookie(await postJson(app, '/api/auth/login', { username: 'ola', pin: '1234' }));
});

async function setRewardXp(id: number, rewardXp: number, equipped: string | null = null) {
  await env.DB.prepare(
    `INSERT INTO user_rewards (user_id, reward_xp, day, day_xp, updated_at, equipped)
     VALUES (?, ?, '', 0, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET reward_xp = excluded.reward_xp,
       equipped = excluded.equipped`,
  )
    .bind(id, rewardXp, T0.toISOString(), equipped)
    .run();
}

const equip = (equipped: unknown, options: { cookie?: string; origin?: string } = { cookie }) =>
  patchJson(app, '/api/me/rewards', { equipped }, options);

async function rewardRow() {
  return env.DB.prepare('SELECT * FROM user_rewards WHERE user_id = ?').bind(userId).first();
}

describe('PATCH /api/me/rewards', () => {
  it('puts on an unlocked outfit; GET /api/me, GET /api/me/rewards and sign-in report it', async () => {
    await setRewardXp(userId, 800);
    const res = await equip('scarf');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ equipped: 'scarf' });
    expect(await getEquipped(env.DB, userId)).toBe('scarf');

    const me = (await (await get(app, '/api/me', { cookie })).json()) as { equipped: unknown };
    expect(me.equipped).toBe('scarf');
    const rewards = (await (await get(app, '/api/me/rewards', { cookie })).json()) as {
      rewards: { equipped: unknown };
    };
    expect(rewards.rewards.equipped).toBe('scarf');
    // Another device: the sign-in answer has it, so Otto wears it at once.
    const login = await postJson(app, '/api/auth/login', { username: 'ola', pin: '1234' });
    expect(((await login.json()) as { equipped: unknown }).equipped).toBe('scarf');
  });

  it('"No outfit" (null) clears it; costs no reward XP', async () => {
    await setRewardXp(userId, 5000, 'telescope');
    const res = await equip(null);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ equipped: null });
    expect(await rewardRow()).toMatchObject({ reward_xp: 5000, equipped: null });
  });

  it('refuses a locked outfit with 409 NOT_UNLOCKED and changes nothing', async () => {
    await setRewardXp(userId, 799, null);
    const before = await rewardRow();
    const res = await equip('scarf');
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: { code: 'NOT_UNLOCKED' } });
    expect(await rewardRow()).toEqual(before);
  });

  it('keeps the current outfit when a locked one is refused', async () => {
    await setRewardXp(userId, 2000, 'life-ring');
    expect((await equip('pirate-hat')).status).toBe(409);
    expect(await getEquipped(env.DB, userId)).toBe('life-ring');
  });

  it('a kid without any reward XP yet (no row) can equip nothing; null is a no-op', async () => {
    expect((await equip('scarf')).status).toBe(409);
    expect(await rewardRow()).toBeNull();
    expect((await equip(null)).status).toBe(200);
    expect(await rewardRow()).toBeNull();
  });

  it.each([['anchor'], ['gold-medal'], ['crown'], [7], [undefined]])(
    '400 VALIDATION for %j (stickers and medals are not outfits)',
    async (id) => {
      await setRewardXp(userId, 9000);
      const res = await equip(id);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: { code: 'VALIDATION', details: { fields: ['equipped'] } },
      });
      expect(await getEquipped(env.DB, userId)).toBeNull();
    },
  );

  it('only changes the signed-in kid, whatever the body says', async () => {
    const kari = await makeUser('kari');
    await setRewardXp(kari.id, 9000, 'captain-hat');
    await setRewardXp(userId, 9000);
    const res = await patchJson(
      app,
      '/api/me/rewards',
      { equipped: 'pirate-hat', userId: kari.id, rewardXp: 0 },
      { cookie },
    );
    expect(res.status).toBe(200);
    expect(await getEquipped(env.DB, userId)).toBe('pirate-hat');
    expect(await getEquipped(env.DB, kari.id)).toBe('captain-hat');
  });

  it('401 signed out, 403 from the CSRF guard for a foreign Origin', async () => {
    await setRewardXp(userId, 9000);
    expect((await equip('scarf', {})).status).toBe(401);
    expect((await equip('scarf', { cookie, origin: 'https://evil.example' })).status).toBe(403);
    expect(await getEquipped(env.DB, userId)).toBeNull();
  });
});

describe('reading the outfit', () => {
  it('a stored id that is not unlocked (or unknown) reads as no outfit', async () => {
    await setRewardXp(userId, 100, 'pirate-hat');
    expect(await getEquipped(env.DB, userId)).toBeNull();
    await setRewardXp(userId, 9000, 'unknown-hat');
    expect(await getEquipped(env.DB, userId)).toBeNull();
  });

  it('GET /api/me says null without a reward row', async () => {
    const me = (await (await get(app, '/api/me', { cookie })).json()) as { equipped: unknown };
    expect(me.equipped).toBeNull();
  });
});
