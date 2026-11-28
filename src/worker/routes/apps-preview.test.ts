import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { demoCounter } from '../../apps/__fixtures__/demo-counter/manifest';
import { tellTime } from '../../apps/tell-time/manifest';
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
 * ENH-0010: "Tell the time" is a preview. It is only offered where `PREVIEW_APPS` lists it
 * (staging and local dev); on production (`PREVIEW_APPS: ""`) it behaves as not installed.
 */

const T0 = new Date('2026-11-27T10:00:00.000Z');
const ON = testEnv({ PREVIEW_APPS: 'tell-time' });
const OFF = testEnv({ PREVIEW_APPS: '' });

let app: TestApp;
let cookie: string;

beforeEach(async () => {
  await resetDb();
  app = createApp({ now: testClock(T0).now, apps: [demoCounter, tellTime] });
  await createTestUser('ola', '1234');
  cookie = sidCookie(await postJson(app, '/api/auth/login', { username: 'ola', pin: '1234' }));
});

const answers = Array.from({ length: 10 }, (_, i) => ({
  h: i + 1,
  m: 0,
  chosen: { h: i < 8 ? i + 1 : 12 - i, m: 0 },
  ms: 1500,
}));

describe('PREVIEW_APPS', () => {
  it('parses a comma-separated list', () => {
    expect([...parsePreviewApps(' tell-time , other ,,')]).toEqual(['tell-time', 'other']);
    expect(parsePreviewApps('').size).toBe(0);
    expect(parsePreviewApps(undefined).size).toBe(0);
    expect(PREVIEW_ONLY_APP_IDS.has('tell-time')).toBe(true);
  });

  it('only filters preview apps', () => {
    const apps = [{ id: 'demo-counter' }, { id: 'tell-time' }];
    expect(enabledApps(apps, '').map((a) => a.id)).toEqual(['demo-counter']);
    expect(enabledApps(apps, 'tell-time').map((a) => a.id)).toEqual(['demo-counter', 'tell-time']);
    expect(enabledApps(apps, 'tell-times').map((a) => a.id)).toEqual(['demo-counter']);
  });

  it('local dev and staging list tell-time in wrangler.jsonc', () => {
    expect(parsePreviewApps(env.PREVIEW_APPS).has('tell-time')).toBe(true);
  });
});

describe('tell-time enabled (staging, local)', () => {
  it('is listed and can be played', async () => {
    const list = await get(app, '/api/apps', { cookie, bindings: ON });
    expect(((await list.json()) as { apps: { id: string }[] }).apps.map((a) => a.id)).toEqual([
      'demo-counter',
      'tell-time',
    ]);

    const progress = await get(app, '/api/apps/tell-time/progress', { cookie, bindings: ON });
    expect(progress.status).toBe(200);
    expect(await progress.json()).toEqual({
      progress: { xp: 0, level: 1, data: { rounds: 0, best: 0, last: 0, lastPlayedAt: null } },
    });

    const res = await postJson(
      app,
      '/api/apps/tell-time/results',
      { answers, correct: 10 },
      { cookie, bindings: ON },
    );
    expect(res.status).toBe(200);
    // 8 of 10 right (the claimed "correct: 10" is ignored): 80 XP and level 2.
    expect(await res.json()).toEqual({
      xpAwarded: 80,
      progress: {
        xp: 80,
        level: 2,
        data: { rounds: 1, best: 8, last: 8, lastPlayedAt: T0.toISOString() },
      },
    });
  });

  it('rejects a round that is not exactly 10 answers', async () => {
    const res = await postJson(
      app,
      '/api/apps/tell-time/results',
      { answers: answers.slice(0, 9) },
      { cookie, bindings: ON },
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: { code: 'VALIDATION', details: { fields: ['answers'] } },
    });
  });
});

describe('tell-time disabled (production)', () => {
  it('is not listed, and every /api/apps/tell-time/* path is 404 APP_NOT_FOUND', async () => {
    const list = await get(app, '/api/apps', { cookie, bindings: OFF });
    expect(((await list.json()) as { apps: { id: string }[] }).apps.map((a) => a.id)).toEqual([
      'demo-counter',
    ]);

    const progress = await get(app, '/api/apps/tell-time/progress', { cookie, bindings: OFF });
    expect(progress.status).toBe(404);
    expect(await progress.json()).toEqual({ error: { code: 'APP_NOT_FOUND' } });

    const res = await postJson(
      app,
      '/api/apps/tell-time/results',
      { answers },
      { cookie, bindings: OFF },
    );
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'APP_NOT_FOUND' } });

    const { results } = await env.DB.prepare('SELECT * FROM app_results').all();
    expect(results).toEqual([]);
  });

  it('a missing PREVIEW_APPS var also hides it', async () => {
    const res = await get(app, '/api/apps/tell-time/progress', {
      cookie,
      bindings: testEnv({ PREVIEW_APPS: undefined }),
    });
    expect(res.status).toBe(404);
  });
});
