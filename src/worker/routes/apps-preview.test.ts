import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { demoCounter } from '../../apps/__fixtures__/demo-counter/manifest';
import { tellTime } from '../../apps/tell-time/manifest';
import { initialData } from '../../apps/tell-time/server';
import { createApp } from '../app';
import { resetDb } from '../db/test-helpers';
import {
  createTestUser,
  get,
  postJson,
  sidCookie,
  testClock,
  testEnv,
  type TestApp,
} from '../test/api';
import { enabledApps, parsePreviewApps, PREVIEW_ONLY_APP_IDS } from './apps-host';

/**
 * ENH-0010: the preview mechanism. An app id in `PREVIEW_ONLY_APP_IDS` is only offered where the
 * `PREVIEW_APPS` var lists it; elsewhere it behaves as not installed. "Tell the time" started as
 * a preview and was released to every environment (production included) after the stakeholder's
 * go, so the mechanism is covered here with a fake preview app (`preview-demo`).
 */

const T0 = new Date('2026-11-27T10:00:00.000Z');
const PREVIEW_ID = 'preview-demo';
const previewDemo = { ...demoCounter, id: PREVIEW_ID };
const ON = testEnv({ PREVIEW_APPS: PREVIEW_ID });
const OFF = testEnv({ PREVIEW_APPS: '' });

let cookie: string;

async function login(app: TestApp): Promise<string> {
  return sidCookie(await postJson(app, '/api/auth/login', { username: 'ola', pin: '1234' }));
}

const listIds = async (app: TestApp, bindings: ReturnType<typeof testEnv>) => {
  const res = await get(app, '/api/apps', { cookie, bindings });
  return ((await res.json()) as { apps: { id: string }[] }).apps.map((a) => a.id);
};

const answers = Array.from({ length: 10 }, (_, i) => ({
  h: i + 1,
  m: 0,
  chosen: { h: i < 8 ? i + 1 : 12 - i, m: 0 },
  ms: 1500,
}));

beforeEach(async () => {
  await resetDb();
  await createTestUser('ola', '1234');
});

describe('PREVIEW_APPS', () => {
  it('parses a comma-separated list', () => {
    expect([...parsePreviewApps(' tell-time , other ,,')]).toEqual(['tell-time', 'other']);
    expect(parsePreviewApps('').size).toBe(0);
    expect(parsePreviewApps(undefined).size).toBe(0);
  });

  it('only filters preview apps', () => {
    const apps = [{ id: 'demo-counter' }, { id: PREVIEW_ID }];
    const only = new Set([PREVIEW_ID]);
    expect(enabledApps(apps, '', only).map((a) => a.id)).toEqual(['demo-counter']);
    expect(enabledApps(apps, PREVIEW_ID, only).map((a) => a.id)).toEqual([
      'demo-counter',
      PREVIEW_ID,
    ]);
    expect(enabledApps(apps, `${PREVIEW_ID}s`, only).map((a) => a.id)).toEqual(['demo-counter']);
  });
});

describe('a preview app', () => {
  let app: TestApp;

  beforeEach(async () => {
    app = createApp({
      now: testClock(T0).now,
      apps: [demoCounter, previewDemo],
      previewOnly: new Set([PREVIEW_ID]),
    });
    cookie = await login(app);
  });

  it('is listed and playable where PREVIEW_APPS lists it', async () => {
    expect(await listIds(app, ON)).toEqual(['demo-counter', PREVIEW_ID]);
    const progress = await get(app, `/api/apps/${PREVIEW_ID}/progress`, { cookie, bindings: ON });
    expect(progress.status).toBe(200);
  });

  it('is not listed, and every /api/apps/<id>/* path is 404 APP_NOT_FOUND elsewhere', async () => {
    expect(await listIds(app, OFF)).toEqual(['demo-counter']);

    const progress = await get(app, `/api/apps/${PREVIEW_ID}/progress`, { cookie, bindings: OFF });
    expect(progress.status).toBe(404);
    expect(await progress.json()).toEqual({ error: { code: 'APP_NOT_FOUND' } });

    const res = await postJson(
      app,
      `/api/apps/${PREVIEW_ID}/results`,
      { total: 1, correct: 1 },
      { cookie, bindings: OFF },
    );
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'APP_NOT_FOUND' } });

    const { results } = await env.DB.prepare('SELECT * FROM app_results').all();
    expect(results).toEqual([]);
  });

  it('a missing PREVIEW_APPS var also hides it', async () => {
    const res = await get(app, `/api/apps/${PREVIEW_ID}/progress`, {
      cookie,
      bindings: testEnv({ PREVIEW_APPS: undefined }),
    });
    expect(res.status).toBe(404);
  });
});

describe('tell-time is released (ENH-0010)', () => {
  let app: TestApp;

  beforeEach(async () => {
    // Default previewOnly = PREVIEW_ONLY_APP_IDS, as in the deployed Worker.
    app = createApp({ now: testClock(T0).now, apps: [demoCounter, tellTime] });
    cookie = await login(app);
  });

  it('is no longer a preview app', () => {
    expect(PREVIEW_ONLY_APP_IDS.has('tell-time')).toBe(false);
  });

  it('is offered with the vars of this test run (wrangler.jsonc top level)', () => {
    expect(enabledApps([tellTime], env.PREVIEW_APPS).map((a) => a.id)).toEqual(['tell-time']);
  });

  for (const [name, bindings] of [
    ['production (PREVIEW_APPS "")', OFF],
    ['PREVIEW_APPS missing', testEnv({ PREVIEW_APPS: undefined })],
    ['PREVIEW_APPS "tell-time"', testEnv({ PREVIEW_APPS: 'tell-time' })],
  ] as const) {
    it(`is listed and can be played: ${name}`, async () => {
      expect(await listIds(app, bindings)).toEqual(['demo-counter', 'tell-time']);

      const progress = await get(app, '/api/apps/tell-time/progress', { cookie, bindings });
      expect(progress.status).toBe(200);
      expect(await progress.json()).toEqual({
        progress: { xp: 0, level: 1, data: initialData() },
      });

      const res = await postJson(
        app,
        '/api/apps/tell-time/results',
        { answers, correct: 10 },
        { cookie, bindings },
      );
      expect(res.status).toBe(200);
      // 8 of 10 right (the claimed "correct: 10" is ignored): 80 XP plus a 12 XP streak bonus
      // for the 3rd to 8th right in a row (ENH-0012). Since ENH-0032 that is "the right level"
      // (level 1 stays), and the server stores the 2 wrong times as tricky (answered in 1.5 s,
      // so rushed: 3 right answers needed). 8 right is 2 stars.
      expect(await res.json()).toEqual({
        xpAwarded: 92,
        // ENH-0035: the same XP climbs the reward track.
        reward: { xpAdded: 92, capped: false, capReachedNow: false, unlocked: [] },
        // ENH-0020: a round with XP counts towards the daily goal.
        dailyGoal: {
          view: { goal: 3, today: 1, metToday: false, daysInRow: 0 },
          justMet: false,
        },
        progress: {
          xp: 92,
          level: 1,
          data: {
            ...initialData(),
            rounds: 1,
            best: 8,
            last: 8,
            lastCounted: 8,
            lastPlayedAt: T0.toISOString(),
            tricky: [
              { h: 9, m: 0, need: 3, right: 0, due: 2 },
              { h: 10, m: 0, need: 3, right: 0, due: 2 },
            ],
            lastNote: 'stay',
            lastStars: 2,
            lastBonus: 12,
            bestStreak: 8,
            lastWrong: [
              { h: 9, m: 0 },
              { h: 10, m: 0 },
            ],
          },
        },
      });
    });
  }

  it('rejects a round that asks the same time twice: 400 VALIDATION, progress unchanged (ENH-0012)', async () => {
    const first = await postJson(
      app,
      '/api/apps/tell-time/results',
      { answers },
      { cookie, bindings: OFF },
    );
    expect(first.status).toBe(200);
    const before = await (
      await get(app, '/api/apps/tell-time/progress', { cookie, bindings: OFF })
    ).json();

    const twice = answers.map((a, i) => (i === 9 ? { ...answers[0]! } : a));
    const res = await postJson(
      app,
      '/api/apps/tell-time/results',
      { answers: twice },
      { cookie, bindings: OFF },
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: { code: 'VALIDATION', details: { fields: ['answers'] } },
    });
    const after = await (
      await get(app, '/api/apps/tell-time/progress', { cookie, bindings: OFF })
    ).json();
    expect(after).toEqual(before);
  });

  it('rejects a round that is not exactly 10 answers', async () => {
    const res = await postJson(
      app,
      '/api/apps/tell-time/results',
      { answers: answers.slice(0, 9) },
      { cookie, bindings: OFF },
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: { code: 'VALIDATION', details: { fields: ['answers'] } },
    });
  });
});
