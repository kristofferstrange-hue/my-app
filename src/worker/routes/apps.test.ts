import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { demoCounter } from '../../apps/__fixtures__/demo-counter/manifest';
import { defineApp, MAX_XP_PER_ROUND, type AppsListResponse } from '../../apps/types';
import { createApp } from '../app';
import { getProgress, listResults, saveResult } from '../db/progress';
import { resetDb } from '../db/test-helpers';
import { createTestUser, get, postJson, sidCookie, testClock, type TestApp } from '../test/api';

const T0 = new Date('2026-11-26T10:00:00.000Z');

let app: TestApp;
let cookie: string;
let userId: number;

async function signIn(a: TestApp, username: string): Promise<string> {
  return sidCookie(await postJson(a, '/api/auth/login', { username, pin: '1234' }));
}

beforeEach(async () => {
  await resetDb();
  app = createApp({ now: testClock(T0).now, apps: [demoCounter] });
  userId = (await createTestUser('ola', '1234')).id;
  cookie = await signIn(app, 'ola');
});

const submit = (body: unknown, opts: { cookie?: string; app?: TestApp } = {}) =>
  postJson(opts.app ?? app, '/api/apps/demo-counter/results', body, {
    cookie: opts.cookie ?? cookie,
  });

async function resultRows() {
  const { results } = await env.DB.prepare('SELECT * FROM app_results').all();
  return results;
}

describe('GET /api/apps/:appId/progress', () => {
  it('returns initialProgress() when nothing is stored, and stores nothing', async () => {
    const res = await get(app, '/api/apps/demo-counter/progress', { cookie });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      progress: { xp: 0, level: 1, data: { rounds: 0, best: 0, lastPlayedAt: null } },
    });
    expect(await getProgress(env.DB, userId, 'demo-counter')).toBeNull();
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('returns the stored progress after a result', async () => {
    await submit({ total: 4, correct: 3 });
    const res = await get(app, '/api/apps/demo-counter/progress', { cookie });
    expect(await res.json()).toEqual({
      progress: { xp: 30, level: 1, data: { rounds: 1, best: 3, lastPlayedAt: T0.toISOString() } },
    });
  });

  it('migrates data stored by an older app version, keeping xp and level', async () => {
    await saveResult(env.DB, {
      userId,
      appId: 'demo-counter',
      schemaVersion: 1,
      progress: { xp: 250, level: 3, data: { rounds: 7 } },
      result: {},
      xpAwarded: 0,
    });
    const res = await get(app, '/api/apps/demo-counter/progress', { cookie });
    expect(await res.json()).toEqual({
      progress: { xp: 250, level: 3, data: { rounds: 7, best: 0, lastPlayedAt: null } },
    });
  });

  it('refuses (500) progress stored by a newer app version instead of overwriting it', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await saveResult(env.DB, {
      userId,
      appId: 'demo-counter',
      schemaVersion: 3,
      progress: { xp: 10, level: 1, data: { future: true } },
      result: {},
      xpAwarded: 0,
    });
    expect((await get(app, '/api/apps/demo-counter/progress', { cookie })).status).toBe(500);
    expect((await submit({ total: 1, correct: 1 })).status).toBe(500);
    expect((await getProgress(env.DB, userId, 'demo-counter'))?.data).toEqual({ future: true });
    log.mockRestore();
  });
});

describe('POST /api/apps/:appId/results', () => {
  it('runs applyResult, upserts app_progress, writes app_results, returns progress + xpAwarded', async () => {
    const first = await submit({ total: 4, correct: 3 });
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({
      progress: { xp: 30, level: 1, data: { rounds: 1, best: 3, lastPlayedAt: T0.toISOString() } },
      xpAwarded: 30,
      reward: { xpAdded: 30, capped: false, capReachedNow: false, unlocked: [] },
      // ENH-0020: a round with XP counts towards the daily goal.
      dailyGoal: {
        view: { goal: 3, today: 1, metToday: false, daysInRow: 0 },
        justMet: false,
      },
    });

    const second = await submit({ total: 10, correct: 10 });
    expect(await second.json()).toMatchObject({
      progress: { xp: 130, level: 2, data: { rounds: 2, best: 10 } },
      xpAwarded: 100,
    });

    const stored = await getProgress(env.DB, userId, 'demo-counter');
    expect(stored).toMatchObject({ schemaVersion: 2, xp: 130, level: 2 });
    const results = await listResults(env.DB, userId, 'demo-counter');
    expect(results.map((r) => [r.result, r.xpAwarded])).toEqual([
      [{ total: 10, correct: 10 }, 100],
      [{ total: 4, correct: 3 }, 30],
    ]);
  });

  it('stores the parsed result: unknown keys (e.g. a claimed score) are dropped', async () => {
    await submit({ total: 2, correct: 2, xp: 999999 });
    const [row] = await listResults(env.DB, userId, 'demo-counter');
    expect(row?.result).toEqual({ total: 2, correct: 2 });
    expect(row?.xpAwarded).toBe(20);
  });

  it.each([
    [{ total: 4, correct: 5 }, ['correct']],
    [{ total: 0, correct: 0 }, ['total']],
    [{ total: 4, correct: 1.5 }, ['correct']],
    [{ total: '4', correct: 3 }, ['total']],
    [{}, ['total', 'correct']],
    [[1, 2], ['body']],
    [null, ['body']],
  ])('400 VALIDATION for %j and nothing is written', async (body, fields) => {
    const res = await submit(body);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: { code: 'VALIDATION', details: { fields } } });
    expect(await getProgress(env.DB, userId, 'demo-counter')).toBeNull();
    expect(await resultRows()).toEqual([]);
  });

  it('400 VALIDATION for a body that is not JSON or is too large', async () => {
    expect((await submit('{"total":')).status).toBe(400);
    const huge = JSON.stringify({ total: 1, correct: 1, pad: 'x'.repeat(20 * 1024) });
    const res = await submit(huge);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: { code: 'VALIDATION', details: { fields: ['body'] } },
    });
    expect(await resultRows()).toEqual([]);
  });

  it('keeps progress per user', async () => {
    await createTestUser('kari', '1234');
    const kari = await signIn(app, 'kari');
    await submit({ total: 4, correct: 4 });
    const res = await get(app, '/api/apps/demo-counter/progress', { cookie: kari });
    expect(((await res.json()) as { progress: { xp: number } }).progress.xp).toBe(0);
  });

  it('500 and nothing stored when an app reducer breaks the contract', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const greedy = defineApp({
      ...demoCounter,
      id: 'greedy',
      server: {
        ...demoCounter.server,
        applyResult: (prev) => ({ next: prev, xpAwarded: MAX_XP_PER_ROUND + 1 }),
      },
    });
    const a = createApp({ now: () => T0, apps: [greedy] });
    const res = await postJson(a, '/api/apps/greedy/results', { total: 1, correct: 1 }, { cookie });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: { code: 'INTERNAL' } });
    expect(await resultRows()).toEqual([]);
    log.mockRestore();
  });

  it('is CSRF-guarded like every state-changing route', async () => {
    const res = await postJson(
      app,
      '/api/apps/demo-counter/results',
      { total: 1, correct: 1 },
      { cookie, origin: 'https://evil.example' },
    );
    expect(res.status).toBe(403);
    expect(await resultRows()).toEqual([]);
  });
});

describe('unknown apps and auth', () => {
  it.each([
    ['GET', '/api/apps/nope/progress'],
    ['POST', '/api/apps/nope/results'],
    ['GET', '/api/apps/nope/anything/else'],
    ['GET', '/api/apps/nope'],
  ])('%s %s is 404 APP_NOT_FOUND', async (method, path) => {
    const res =
      method === 'GET'
        ? await get(app, path, { cookie })
        : await postJson(app, path, { total: 1, correct: 1 }, { cookie });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'APP_NOT_FOUND' } });
  });

  it('a known app with an unknown sub-path is the generic 404 NOT_FOUND', async () => {
    const res = await get(app, '/api/apps/demo-counter/nope', { cookie });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'NOT_FOUND' } });
  });

  it.each([
    ['GET', '/api/apps'],
    ['GET', '/api/apps/demo-counter/progress'],
    ['POST', '/api/apps/demo-counter/results'],
    ['GET', '/api/apps/nope/progress'],
  ])('%s %s without a session is 401 AUTH_REQUIRED', async (method, path) => {
    const res =
      method === 'GET' ? await get(app, path) : await postJson(app, path, { total: 1, correct: 1 });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: { code: 'AUTH_REQUIRED' } });
  });

  it('the default registry is used when no apps are injected', async () => {
    const plain = createApp({ now: () => T0 });
    const res = await get(plain, '/api/apps/demo-counter/progress', { cookie });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'APP_NOT_FOUND' } });
  });
});

describe('GET /api/apps', () => {
  it('lists installed apps with the user xp and level', async () => {
    const before = await get(app, '/api/apps', { cookie });
    expect(await before.json()).toEqual({
      apps: [
        { id: 'demo-counter', version: 2, xp: 0, level: 1, played: false, lastPlayedAt: null },
      ],
    });
    await submit({ total: 10, correct: 10 });
    await submit({ total: 1, correct: 1 });
    const after = await get(app, '/api/apps', { cookie });
    expect(await after.json()).toEqual({
      apps: [
        {
          id: 'demo-counter',
          version: 2,
          xp: 110,
          level: 2,
          played: true,
          lastPlayedAt: T0.toISOString(),
        },
      ],
    });
  });

  describe('played and lastPlayedAt (ENH-0026)', () => {
    const clock = testClock(T0);
    let timed: TestApp;
    const entry = async () =>
      ((await (await get(timed, '/api/apps', { cookie })).json()) as AppsListResponse).apps[0];

    beforeEach(() => {
      clock.set(T0);
      timed = createApp({ now: clock.now, apps: [demoCounter] });
    });

    it('never played: played false, lastPlayedAt null', async () => {
      expect(await entry()).toMatchObject({ xp: 0, played: false, lastPlayedAt: null });
    });

    it('a round with 0 correct answers counts as played, although XP stays 0', async () => {
      clock.advance(60_000);
      await submit({ total: 4, correct: 0 }, { app: timed });
      expect(await entry()).toMatchObject({
        xp: 0,
        level: 1,
        played: true,
        lastPlayedAt: '2026-11-26T10:01:00.000Z',
      });
    });

    it('lastPlayedAt moves to the time of the newest round', async () => {
      clock.advance(60_000);
      await submit({ total: 4, correct: 2 }, { app: timed });
      clock.set(new Date('2026-11-27T08:30:00.000Z'));
      await submit({ total: 4, correct: 1 }, { app: timed });
      expect(await entry()).toMatchObject({
        xp: 30,
        played: true,
        lastPlayedAt: '2026-11-27T08:30:00.000Z',
      });
    });

    it('is per user: another user has not played it', async () => {
      await submit({ total: 4, correct: 0 }, { app: timed });
      await createTestUser('kari', '1234');
      const kari = await signIn(timed, 'kari');
      const res = await get(timed, '/api/apps', { cookie: kari });
      expect(((await res.json()) as AppsListResponse).apps[0]).toMatchObject({
        played: false,
        lastPlayedAt: null,
      });
    });
  });
});
