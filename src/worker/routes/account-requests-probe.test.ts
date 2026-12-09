import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import {
  PROBE_CLIENT_POLICY,
  PROBE_GLOBAL_KEY,
  PROBE_GLOBAL_POLICY,
  clientKey,
} from '../auth/rate-limit';
import { createAccountRequest } from '../db/accountRequests';
import { getAttempts } from '../db/loginAttempts';
import { FAKE_PIN_HASH, resetDb } from '../db/test-helpers';
import { TEST_PEPPER, createTestUser, postJson, testClock, type TestApp } from '../test/api';

// BUG-0038: "username taken" answers on POST /api/auth/requests are limited per client
// (`q:<client>` 10 / h) and globally (`q:all` 100 / 24 h); the lock is checked before the lookup.

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;
const T0 = new Date('2026-12-09T10:00:00.000Z');
const IP = '203.0.113.20';

let clock: ReturnType<typeof testClock>;
let app: TestApp;

beforeEach(async () => {
  await resetDb();
  clock = testClock(T0);
  app = createApp({ now: clock.now });
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  await createTestUser('kari', '1234');
  await createAccountRequest(env.DB, { username: 'pending', pinHash: FAKE_PIN_HASH }, T0);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function ask(username: string, ip = IP) {
  return postJson(
    app,
    '/api/auth/requests',
    { username, pin: '4321', language: 'en' },
    { headers: { 'cf-connecting-ip': ip } },
  );
}

async function codeOf(res: Response): Promise<string> {
  return ((await res.json()) as { error: { code: string } }).error.code;
}

async function takenTimes(n: number, ip = IP) {
  for (let i = 0; i < n; i++) {
    const res = await ask(i % 2 ? 'kari' : 'pending', ip);
    expect(res.status, `taken answer ${i + 1}`).toBe(409);
    expect(await codeOf(res)).toBe('USERNAME_TAKEN');
  }
}

/** Every SQL text the app prepares while `fn` runs. */
async function sqlDuring(fn: () => Promise<unknown>): Promise<string[]> {
  const prepare = env.DB.prepare.bind(env.DB);
  const seen: string[] = [];
  const spy = vi.spyOn(env.DB, 'prepare').mockImplementation((sql: string) => {
    seen.push(sql);
    return prepare(sql);
  });
  await fn();
  spy.mockRestore();
  return seen;
}

describe('probe policies', () => {
  it('match the tech-lead decision: 10 per client per hour, 100 per 24 h in total', () => {
    expect(PROBE_CLIENT_POLICY).toEqual({ limit: 10, windowMs: 60 * MIN, lockMs: 60 * MIN });
    expect(PROBE_GLOBAL_POLICY).toEqual({ limit: 100, windowMs: DAY, lockMs: DAY });
    expect(PROBE_GLOBAL_KEY).toBe('q:all');
  });
});

describe('per-client "username taken" limit', () => {
  it('9 taken answers, then the 10th is still 409 (and locks)', async () => {
    await takenTimes(9);
    const tenth = await ask('kari');
    expect(tenth.status).toBe(409);
    expect(await codeOf(tenth)).toBe('USERNAME_TAKEN');
  });

  it('after 10 taken answers in an hour the 11th request is 429 with Retry-After', async () => {
    await takenTimes(10);
    clock.advance(5 * MIN);
    const res = await ask('kari');
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({
      error: { code: 'RATE_LIMITED', details: { retryAfter: 55 * 60 } },
    });
    expect(res.headers.get('retry-after')).toBe(String(55 * 60));
  });

  it('a locked caller gets 429 BEFORE any username lookup, also for a free name', async () => {
    await takenTimes(10);
    let res: Response | undefined;
    const sql = await sqlDuring(async () => {
      res = await ask('freename');
    });
    expect(res?.status).toBe(429);
    expect(sql.some((s) => /FROM login_attempts/.test(s))).toBe(true); // the spy sees queries
    expect(sql.some((s) => /FROM users|account_requests/.test(s))).toBe(false);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM account_requests').first('n')).toBe(1);
  });

  it('stores the client key as q:<hmac>, never the IP, and counts both checks', async () => {
    await takenTimes(3);
    const qKey = await clientKey('q', TEST_PEPPER, IP, T0);
    expect(qKey).toMatch(/^q:[0-9a-f]{64}$/);
    expect((await getAttempts(env.DB, qKey))?.count).toBe(3);
    expect((await getAttempts(env.DB, PROBE_GLOBAL_KEY))?.count).toBe(3);
  });

  it('another client is not affected', async () => {
    await takenTimes(10);
    expect((await ask('kari', '203.0.113.21')).status).toBe(409);
    expect((await ask('newkid', '203.0.113.21')).status).toBe(201);
  });

  it('the lock ends after an hour', async () => {
    await takenTimes(10);
    clock.advance(60 * MIN);
    expect((await ask('newkid')).status).toBe(201);
  });

  it('taken answers spread over more than an hour do not lock', async () => {
    await takenTimes(9);
    clock.advance(60 * MIN);
    await takenTimes(9);
    expect((await ask('newkid')).status).toBe(201);
  });
});

describe('global "username taken" limit (IP rotation)', () => {
  it('after 100 taken answers in 24 h from all clients together, the next request is 429', async () => {
    // 10 clients x 9 answers, then 1 client x 10: 100 in total, no client over its own limit
    // before the last answer.
    for (let c = 0; c < 10; c++) await takenTimes(9, `198.51.100.${c}`);
    await takenTimes(9, '198.51.100.200');
    expect((await getAttempts(env.DB, PROBE_GLOBAL_KEY))?.lockedUntil).toBeNull();
    const hundredth = await ask('kari', '198.51.100.201');
    expect(hundredth.status).toBe(409);

    let res: Response | undefined;
    const sql = await sqlDuring(async () => {
      res = await ask('kari', '198.51.100.202');
    });
    expect(res?.status).toBe(429);
    expect(res?.headers.get('retry-after')).toBe(String(DAY / 1000));
    expect(sql.some((s) => /FROM login_attempts/.test(s))).toBe(true); // the spy sees queries
    expect(sql.some((s) => /FROM users|account_requests/.test(s))).toBe(false);
  });

  it('99 taken answers do not lock anyone else', async () => {
    for (let c = 0; c < 11; c++) await takenTimes(9, `198.51.100.${c}`);
    expect((await getAttempts(env.DB, PROBE_GLOBAL_KEY))?.count).toBe(99);
    expect((await ask('newkid', '198.51.100.250')).status).toBe(201);
  });

  it('the global lock ends after 24 h', async () => {
    for (let c = 0; c < 10; c++) await takenTimes(10, `198.51.100.${c}`);
    expect((await ask('newkid', '198.51.100.250')).status).toBe(429);
    clock.advance(DAY);
    expect((await ask('newkid', '198.51.100.250')).status).toBe(201);
  });
});

describe('normal kids are not affected', () => {
  it('a typo or two, then a free name: the request is accepted', async () => {
    await takenTimes(2);
    expect((await ask('kari99')).status).toBe(201);
  });

  it('accepted requests do not count as probes; they still use r:<client> 3 per hour', async () => {
    expect((await ask('kid-a')).status).toBe(201);
    expect((await ask('kid-b')).status).toBe(201);
    expect((await ask('kid-c')).status).toBe(201);
    expect(await getAttempts(env.DB, PROBE_GLOBAL_KEY)).toBeNull();
    expect((await ask('kid-d')).status).toBe(429);
  });

  it('validation errors do not count', async () => {
    for (let i = 0; i < 12; i++) expect((await ask('x')).status).toBe(400);
    expect(await getAttempts(env.DB, PROBE_GLOBAL_KEY)).toBeNull();
  });
});
