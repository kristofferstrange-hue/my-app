import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { demoCounter } from '../../apps/__fixtures__/demo-counter/manifest';
import { MIN_PLAUSIBLE_MS } from '../../shared/game/levels';
import { createApp } from '../app';
import { RESULT_POLICY, resultKey } from '../auth/rate-limit';
import { getAttempts } from '../db/loginAttempts';
import { resetDb } from '../db/test-helpers';
import {
  createTestUser,
  deleteJson,
  postJson,
  sidCookie,
  testClock,
  type TestApp,
} from '../test/api';

// ENH-0024: at most 60 saved rounds per user per minute on POST /api/apps/:appId/results.

const T0 = new Date('2026-12-17T10:00:00.000Z');
const MINUTE = 60_000;
const ROUND = { total: 4, correct: 3 };

let clock: ReturnType<typeof testClock>;
let app: TestApp;
let kidId: number;
let kid: string;
let adminCookie: string;

async function signIn(username: string): Promise<string> {
  const res = await postJson(app, '/api/auth/login', { username, pin: '1234' });
  expect(res.status).toBe(200);
  return sidCookie(res);
}

beforeEach(async () => {
  await resetDb();
  clock = testClock(T0);
  app = createApp({ now: clock.now, apps: [demoCounter] });
  kidId = (await createTestUser('ola', '1234')).id;
  await createTestUser('boss', '1234', { role: 'admin' });
  kid = await signIn('ola');
  adminCookie = await signIn('boss');
});

const send = (body: unknown = ROUND, opts: { key?: string; cookie?: string } = {}) =>
  postJson(app, '/api/apps/demo-counter/results', body, {
    cookie: opts.cookie ?? kid,
    headers: opts.key ? { 'Idempotency-Key': opts.key } : {},
  });

/** A fresh UUID per round, as the game host sends. */
const key = () => crypto.randomUUID();

async function resultCount(uid = kidId): Promise<number> {
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM app_results WHERE user_id = ?')
    .bind(uid)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

async function errorOf(res: Response): Promise<{ code: string; details?: unknown }> {
  return ((await res.json()) as { error: { code: string; details?: unknown } }).error;
}

/** Saves `n` rounds, `stepMs` apart on the test clock; every one must be accepted. */
async function saveRounds(n: number, stepMs = 500, cookie = kid) {
  for (let i = 0; i < n; i++) {
    clock.advance(stepMs);
    const res = await send(ROUND, { key: key(), cookie });
    expect(res.status, `round ${i + 1}`).toBe(200);
  }
}

describe('RESULT_POLICY (ENH-0024)', () => {
  it('is 60 per minute with a one minute lock, on p:<userId>', () => {
    expect(RESULT_POLICY).toEqual({ limit: 60, windowMs: MINUTE, lockMs: MINUTE });
    expect(resultKey(42)).toBe('p:42');
  });

  it('is at least 3x the fastest real play: a 10 answer round takes >= 10 x MIN_PLAUSIBLE_MS', () => {
    // Every game's round is 10 answers; faster taps earn nothing (src/shared/game/levels.ts).
    const fastestRoundsPerMinute = MINUTE / (10 * MIN_PLAUSIBLE_MS);
    expect(RESULT_POLICY.limit).toBeGreaterThanOrEqual(3 * fastestRoundsPerMinute);
  });
});

describe('POST /api/apps/:appId/results: 60 per user per minute (p:<userId>)', () => {
  it('the 61st within a minute is 429 RATE_LIMITED with Retry-After, and nothing is written', async () => {
    await saveRounds(60); // T0 + 0.5 s .. T0 + 30 s; the 60th locks until T0 + 90 s
    const xpBefore = await env.DB.prepare('SELECT xp FROM app_progress WHERE user_id = ?')
      .bind(kidId)
      .first<{ xp: number }>();
    clock.advance(500); // T0 + 30.5 s
    const res = await send(ROUND, { key: key() });
    expect(res.status).toBe(429);
    const error = await errorOf(res);
    expect(error).toEqual({ code: 'RATE_LIMITED', details: { retryAfter: 60 } });
    expect(res.headers.get('Retry-After')).toBe('60');
    expect(await resultCount()).toBe(60);
    const xpAfter = await env.DB.prepare('SELECT xp FROM app_progress WHERE user_id = ?')
      .bind(kidId)
      .first<{ xp: number }>();
    expect(xpAfter).toEqual(xpBefore);
    // A refused request does not count (and does not extend the lock).
    expect((await getAttempts(env.DB, `p:${kidId}`))?.count).toBe(60);
  });

  it('normal play never hits it: a round every 3 s (10 answers at 300 ms) for 5 minutes', async () => {
    await saveRounds(100, 10 * MIN_PLAUSIBLE_MS);
    expect(await resultCount()).toBe(100);
  });

  it('a request without Idempotency-Key (old page) counts as well', async () => {
    for (let i = 0; i < 60; i++) expect((await send(ROUND)).status).toBe(200);
    expect((await send(ROUND)).status).toBe(429);
  });

  it('BUG-0044 replays (same Idempotency-Key) do not count, and are still answered when locked', async () => {
    const first = key();
    expect((await send(ROUND, { key: first })).status).toBe(200);
    for (let i = 0; i < 100; i++) expect((await send(ROUND, { key: first })).status).toBe(200);
    expect((await getAttempts(env.DB, `p:${kidId}`))?.count).toBe(1);
    await saveRounds(59); // 60 saved: locked now
    expect((await send(ROUND, { key: key() })).status).toBe(429);
    // A resend of a round that WAS stored writes nothing, so it is answered even while locked.
    const replay = await send(ROUND, { key: first });
    expect(replay.status).toBe(200);
    expect(await resultCount()).toBe(60);
  });

  it('refused bodies (400 VALIDATION) do not count', async () => {
    for (let i = 0; i < 70; i++) expect((await send({ total: 'x' })).status).toBe(400);
    expect(await getAttempts(env.DB, `p:${kidId}`)).toBeNull();
    await saveRounds(60);
  });

  it('Try again with the same key after Retry-After saves the round once', async () => {
    await saveRounds(60);
    const retried = key();
    const refused = await send(ROUND, { key: retried });
    expect(refused.status).toBe(429);
    clock.advance(Number(refused.headers.get('Retry-After')) * 1000);
    expect((await send(ROUND, { key: retried })).status).toBe(200);
    expect((await send(ROUND, { key: retried })).status).toBe(200); // replay
    expect(await resultCount()).toBe(61);
  });

  it('is per user: another user can still save', async () => {
    await saveRounds(60);
    expect((await send(ROUND, { key: key() })).status).toBe(429);
    expect((await send(ROUND, { key: key(), cookie: adminCookie })).status).toBe(200);
  });

  it('deleting the user clears p:<id>, so a new user who gets the same id is not locked', async () => {
    await saveRounds(60);
    expect(await getAttempts(env.DB, `p:${kidId}`)).not.toBeNull();
    const res = await deleteJson(app, `/api/admin/users/${kidId}`, { cookie: adminCookie });
    expect(res.status).toBe(204);
    expect(await getAttempts(env.DB, `p:${kidId}`)).toBeNull();
  });
});
