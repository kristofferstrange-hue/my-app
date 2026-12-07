import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreateUserResponse } from '../../shared/admin';
import type { PendingRequestsResponse } from '../../shared/requests';
import { createApp } from '../app';
import { REQUEST_POLICY } from '../auth/rate-limit';
import { verifyPin } from '../auth/pin';
import { createAccountRequest, listAccountRequests } from '../db/accountRequests';
import { FAKE_PIN_HASH, resetDb } from '../db/test-helpers';
import { findUserByUsername } from '../db/users';
import {
  TEST_ITERATIONS,
  TEST_PEPPER,
  createTestUser,
  get,
  postJson,
  sidCookie,
  testClock,
  testEnv,
  type TestApp,
} from '../test/api';

// ENH-0006 (kid asks for an account) and ENH-0009 (admin approves / rejects).

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;
const T0 = new Date('2026-12-08T10:00:00.000Z');
const IP = '203.0.113.9';
const ADMIN_PIN = '246810';

let clock: ReturnType<typeof testClock>;
let app: TestApp;
let logs: string[];

beforeEach(async () => {
  await resetDb();
  clock = testClock(T0);
  app = createApp({ now: clock.now });
  logs = [];
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      logs.push(args.map(String).join(' '));
    });
  }
});

function ask(body: Record<string, unknown>, ip = IP, options: Parameters<typeof postJson>[3] = {}) {
  return postJson(app, '/api/auth/requests', body, {
    ...options,
    headers: { 'cf-connecting-ip': ip, ...options.headers },
  });
}

const kid = (username = 'kari', pin = '4321', language = 'nb') => ({ username, pin, language });

async function errorOf(res: Response) {
  return ((await res.json()) as { error: { code: string; details?: unknown } }).error;
}

async function requestCount(): Promise<number> {
  return (
    (await env.DB.prepare('SELECT COUNT(*) AS n FROM account_requests').first<{ n: number }>())
      ?.n ?? 0
  );
}

function login(username: string, pin: string) {
  return postJson(
    app,
    '/api/auth/login',
    { username, pin },
    { headers: { 'cf-connecting-ip': '198.51.100.1' } },
  );
}

async function adminCookie(): Promise<string> {
  await createTestUser('mamma', ADMIN_PIN, { role: 'admin' });
  const res = await login('mamma', ADMIN_PIN);
  expect(res.status).toBe(200);
  return sidCookie(res);
}

/** Seeds a request directly (no rate limit), `ageMs` old. */
async function seedRequest(username: string, ageMs = 0) {
  return createAccountRequest(
    env.DB,
    { username, pinHash: FAKE_PIN_HASH, language: 'en' },
    new Date(T0.getTime() - ageMs),
  );
}

describe('POST /api/auth/requests (ENH-0006)', () => {
  it('stores one request with a hashed PIN and answers 201 with no data', async () => {
    const res = await ask(kid('Kari'));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({});

    const rows = await listAccountRequests(env.DB);
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(row.username).toBe('kari');
    expect(row.language).toBe('nb');
    expect(row.pinHash).not.toContain('4321');
    expect((await verifyPin('4321', TEST_PEPPER, row.pinHash, TEST_ITERATIONS)).ok).toBe(true);
  });

  it('never logs the name, the PIN or the hash', async () => {
    await ask(kid('kari', '9876'));
    const all = logs.join('\n');
    expect(all).toContain('account request received');
    expect(all).not.toMatch(/kari|9876|pbkdf2/);
  });

  it('409 USERNAME_TAKEN when a user has the name (any case); nothing stored', async () => {
    await createTestUser('ola', '1234');
    const res = await ask(kid('OLA'));
    expect(res.status).toBe(409);
    expect((await errorOf(res)).code).toBe('USERNAME_TAKEN');
    expect(await requestCount()).toBe(0);
  });

  it('409 USERNAME_TAKEN when another pending request has the name', async () => {
    expect((await ask(kid('kari'), '198.51.100.20')).status).toBe(201);
    const res = await ask(kid('KARI'));
    expect(res.status).toBe(409);
    expect((await errorOf(res)).code).toBe('USERNAME_TAKEN');
    expect(await requestCount()).toBe(1);
  });

  it('400 VALIDATION lists every bad field; nothing stored', async () => {
    const res = await ask({ username: 'x', pin: '12', language: 'de' });
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toEqual({
      code: 'VALIDATION',
      details: { fields: ['username', 'pin', 'language'] },
    });
    const notJson = await ask('nope' as unknown as Record<string, unknown>);
    expect(notJson.status).toBe(400);
    expect(await requestCount()).toBe(0);
  });

  it('is refused by the CSRF guard without the own Origin; nothing stored', async () => {
    const res = await ask(kid(), IP, { origin: 'https://evil.example' });
    expect(res.status).toBe(403);
    expect(await requestCount()).toBe(0);
  });

  it('3 per client per hour: the 4th is 429 RATE_LIMITED with Retry-After; nothing stored', async () => {
    expect(REQUEST_POLICY).toEqual({ limit: 3, windowMs: 60 * MIN, lockMs: 60 * MIN });
    for (const name of ['kid_a', 'kid_b', 'kid_c']) {
      expect((await ask(kid(name))).status).toBe(201);
      clock.advance(MIN);
    }
    const res = await ask(kid('kid_d'));
    expect(res.status).toBe(429);
    const err = await errorOf(res);
    expect(err.code).toBe('RATE_LIMITED');
    const retryAfter = (err.details as { retryAfter: number }).retryAfter;
    expect(retryAfter).toBeGreaterThan(0);
    expect(res.headers.get('retry-after')).toBe(String(retryAfter));
    expect(await requestCount()).toBe(3);

    // Another client is not affected.
    expect((await ask(kid('kid_e'), '198.51.100.77')).status).toBe(201);
  });

  it('refused requests (taken, invalid) do not count towards the limit', async () => {
    await createTestUser('ola', '1234');
    for (let i = 0; i < 5; i++) expect((await ask(kid('ola'))).status).toBe(409);
    expect((await ask(kid('kid_a'))).status).toBe(201);
  });

  it('409 REQUESTS_FULL when 20 requests wait; nothing stored', async () => {
    for (let i = 0; i < 20; i++) await seedRequest(`wait_${i}`);
    const res = await ask(kid('kari'));
    expect(res.status).toBe(409);
    expect((await errorOf(res)).code).toBe('REQUESTS_FULL');
    expect(await requestCount()).toBe(20);
  });

  it('purges requests older than 30 days first: they free the name and the slots', async () => {
    for (let i = 0; i < 19; i++) await seedRequest(`old_${i}`, 31 * DAY);
    await seedRequest('kari', 30 * DAY + MIN);
    await seedRequest('fresh', 29 * DAY);
    const res = await ask(kid('kari'));
    expect(res.status).toBe(201);
    const names = (await listAccountRequests(env.DB)).map((r) => r.username).sort();
    expect(names).toEqual(['fresh', 'kari']);
  });

  it('a pending request can never sign in: same 401 as an unknown user', async () => {
    expect((await ask(kid('kari', '4321'))).status).toBe(201);
    const pending = await login('kari', '4321');
    const unknown = await login('nobody', '4321');
    expect(pending.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await pending.json()).toEqual(await unknown.json());
    expect(pending.headers.getSetCookie()).toEqual(unknown.headers.getSetCookie());
  });

  it('500 INTERNAL without PIN_PEPPER; nothing stored', async () => {
    const res = await postJson(app, '/api/auth/requests', kid(), {
      bindings: testEnv({ PIN_PEPPER: '' }),
    });
    expect(res.status).toBe(500);
    expect(await requestCount()).toBe(0);
  });
});

describe('admin requests API (ENH-0009)', () => {
  it('GET lists requests younger than 30 days, oldest first, without the hash', async () => {
    const cookie = await adminCookie();
    await seedRequest('expired', 31 * DAY);
    await seedRequest('newer', 1 * DAY);
    await seedRequest('older', 5 * DAY);
    const res = await get(app, '/api/admin/requests', { cookie });
    expect(res.status).toBe(200);
    const body = (await res.json()) as PendingRequestsResponse;
    expect(body.requests.map((r) => r.username)).toEqual(['older', 'newer']);
    expect(Object.keys(body.requests[0]!).sort()).toEqual([
      'createdAt',
      'id',
      'language',
      'username',
    ]);
    expect(JSON.stringify(body)).not.toContain('pbkdf2');
  });

  it('approve creates a learner from the request; the kid signs in with their own PIN', async () => {
    expect((await ask(kid('kari', '4321', 'fr'))).status).toBe(201);
    const cookie = await adminCookie();
    const [request] = (await listAccountRequests(env.DB)) as [{ id: number; pinHash: string }];

    const res = await postJson(app, `/api/admin/requests/${request.id}/approve`, {}, { cookie });
    expect(res.status).toBe(201);
    const { user } = (await res.json()) as CreateUserResponse;
    expect(user).toMatchObject({ username: 'kari', role: 'learner', language: 'fr' });
    expect(await requestCount()).toBe(0);
    expect((await findUserByUsername(env.DB, 'kari'))?.pinHash).toBe(request.pinHash);

    const signIn = await login('kari', '4321');
    expect(signIn.status).toBe(200);
    expect(logs.join('\n')).not.toMatch(/kari|4321/);
  });

  it('reject deletes the request; signing in still fails', async () => {
    expect((await ask(kid('kari', '4321'))).status).toBe(201);
    const cookie = await adminCookie();
    const [request] = (await listAccountRequests(env.DB)) as [{ id: number }];
    const res = await postJson(app, `/api/admin/requests/${request.id}/reject`, {}, { cookie });
    expect(res.status).toBe(204);
    expect(await requestCount()).toBe(0);
    expect((await login('kari', '4321')).status).toBe(401);
  });

  it('409 USERNAME_TAKEN when a user took the name meanwhile; the request stays', async () => {
    const cookie = await adminCookie();
    const request = await seedRequest('kari');
    // Taken meanwhile, e.g. by an older user row (createUser itself refuses held names).
    await env.DB.prepare(
      `INSERT INTO users (username, pin_hash, role, language, created_at, updated_at)
       VALUES ('kari', ?1, 'learner', 'en', ?2, ?2)`,
    )
      .bind(FAKE_PIN_HASH + 'x', T0.toISOString())
      .run();
    const res = await postJson(app, `/api/admin/requests/${request.id}/approve`, {}, { cookie });
    expect(res.status).toBe(409);
    expect((await errorOf(res)).code).toBe('USERNAME_TAKEN');
    expect(await requestCount()).toBe(1);
    const reject = await postJson(app, `/api/admin/requests/${request.id}/reject`, {}, { cookie });
    expect(reject.status).toBe(204);
  });

  it('404 NOT_FOUND when the request was already handled, expired or the id is bad', async () => {
    const cookie = await adminCookie();
    const request = await seedRequest('kari');
    const expired = await seedRequest('old', 31 * DAY);
    const approve = (id: number | string) =>
      postJson(app, `/api/admin/requests/${id}/approve`, {}, { cookie });
    expect((await approve(request.id)).status).toBe(201);
    expect((await approve(request.id)).status).toBe(404);
    expect(
      (await postJson(app, `/api/admin/requests/${request.id}/reject`, {}, { cookie })).status,
    ).toBe(404);
    expect((await approve(expired.id)).status).toBe(404);
    expect(await findUserByUsername(env.DB, 'old')).toBeNull();
    expect((await approve('abc')).status).toBe(404);
  });

  it('learners get 403 and anonymous callers 401; nothing changes', async () => {
    const request = await seedRequest('kari');
    await createTestUser('ola', '1234');
    const kidCookie = sidCookie(await login('ola', '1234'));
    for (const cookie of [kidCookie, undefined]) {
      const status = cookie ? 403 : 401;
      expect((await get(app, '/api/admin/requests', { cookie })).status).toBe(status);
      for (const action of ['approve', 'reject']) {
        const res = await postJson(
          app,
          `/api/admin/requests/${request.id}/${action}`,
          {},
          {
            cookie,
          },
        );
        expect(res.status).toBe(status);
      }
    }
    expect(await requestCount()).toBe(1);
    expect(await findUserByUsername(env.DB, 'kari')).toBeNull();
  });

  it('admin "New user" is not blocked by an expired request', async () => {
    const cookie = await adminCookie();
    await seedRequest('kari', 31 * DAY);
    const res = await postJson(
      app,
      '/api/admin/users',
      { username: 'kari', pin: '1234', role: 'learner', language: 'en' },
      { cookie },
    );
    expect(res.status).toBe(201);
  });
});
