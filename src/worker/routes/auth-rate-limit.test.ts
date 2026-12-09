import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import {
  CLIENT_POLICY,
  USERNAME_POLICY,
  clientHash,
  clientKey,
  dailyUsernameKey,
  usernameKey,
} from '../auth/rate-limit';
import { getAttempts, recordFailure } from '../db/loginAttempts';
import { resetDb } from '../db/test-helpers';
import {
  TEST_PEPPER,
  createTestUser,
  get,
  postJson,
  setCookies,
  sidCookie,
  testClock,
  type TestApp,
} from '../test/api';

const MIN = 60 * 1000;
const T0 = new Date('2026-11-26T10:00:00.000Z');
const IP = '203.0.113.7';

let clock: ReturnType<typeof testClock>;
let app: TestApp;

beforeEach(async () => {
  await resetDb();
  clock = testClock(T0);
  app = createApp({ now: clock.now });
  await createTestUser('ola', '1234');
});

function login(username: string, pin: string, ip = IP) {
  return postJson(
    app,
    '/api/auth/login',
    { username, pin },
    { headers: { 'cf-connecting-ip': ip } },
  );
}

async function failTimes(n: number, username = 'ola', ip = IP) {
  for (let i = 0; i < n; i++) {
    const res = await login(username, '9999', ip);
    expect(res.status, `failure ${i + 1}`).toBe(401);
  }
}

async function attemptKeys(): Promise<string[]> {
  const { results } = await env.DB.prepare('SELECT key FROM login_attempts ORDER BY key').all<{
    key: string;
  }>();
  return results.map((r) => r.key);
}

describe('ENH-0003 policies', () => {
  it('match the team decision: 5 per username, 20 per client, 15 min window, 15 min lock', () => {
    expect(USERNAME_POLICY).toEqual({ limit: 5, windowMs: 15 * MIN, lockMs: 15 * MIN });
    expect(CLIENT_POLICY).toEqual({ limit: 20, windowMs: 15 * MIN, lockMs: 15 * MIN });
  });

  it('lockMs >= windowMs (a shorter lock would re-lock at once on the next failure)', () => {
    for (const policy of [USERNAME_POLICY, CLIENT_POLICY]) {
      expect(policy.lockMs).toBeGreaterThanOrEqual(policy.windowMs);
    }
  });
});

describe('per-username lock', () => {
  it('after 5 wrong PINs in 15 minutes the 6th attempt, even with the right PIN, is 429', async () => {
    await failTimes(5);

    clock.advance(MIN);
    const res = await login('ola', '1234');

    expect(res.status).toBe(429);
    const lockEnds = T0.getTime() + 15 * MIN;
    const retryAfter = Math.ceil((lockEnds - clock.now().getTime()) / 1000);
    expect(await res.json()).toEqual({ error: { code: 'RATE_LIMITED', details: { retryAfter } } });
    expect(res.headers.get('retry-after')).toBe(String(retryAfter));
    expect(setCookies(res)).toEqual([]);
  });

  it('the 5th wrong PIN itself still answers 401 (the lock starts with it)', async () => {
    await failTimes(4);
    const fifth = await login('ola', '9999');
    expect(fifth.status).toBe(401);
    expect((await login('ola', '9999')).status).toBe(429);
  });

  it('applies to any case of the username', async () => {
    await failTimes(5, 'OLA');
    expect((await login('Ola', '1234')).status).toBe(429);
  });

  it('spends no PBKDF2 while locked', async () => {
    await failTimes(5);
    const spy = vi.spyOn(crypto.subtle, 'deriveBits');
    expect((await login('ola', '1234')).status).toBe(429);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('failures while locked do not extend the lock', async () => {
    await failTimes(5);
    for (let i = 0; i < 3; i++) {
      clock.advance(4 * MIN);
      expect((await login('ola', '9999')).status).toBe(429);
    }
    expect((await getAttempts(env.DB, 'u:ola'))?.lockedUntil).toBe(
      new Date(T0.getTime() + 15 * MIN).toISOString(),
    );
  });

  it('after the lock expires the right PIN works and the counter resets', async () => {
    await failTimes(5);
    clock.set(new Date(T0.getTime() + 15 * MIN));

    const res = await login('ola', '1234');
    expect(res.status).toBe(200);
    expect(sidCookie(res)).toMatch(/^sid=/);
    expect(await getAttempts(env.DB, 'u:ola')).toBeNull();

    // A fresh start: 4 more failures do not lock.
    await failTimes(4);
    expect((await login('ola', '1234')).status).toBe(200);
  });

  it('a success before the limit clears the username counter', async () => {
    await failTimes(4);
    expect((await login('ola', '1234')).status).toBe(200);
    await failTimes(4);
    expect((await login('ola', '1234')).status).toBe(200);
  });

  it('failures spread over more than 15 minutes do not lock', async () => {
    for (let i = 0; i < 4; i++) {
      await failTimes(1);
      clock.advance(4 * MIN);
    }
    // 16 minutes after the first failure: a new window starts.
    await failTimes(1);
    expect((await login('ola', '1234')).status).toBe(200);
  });

  it('a lock on one username does not block another user from the same client', async () => {
    await createTestUser('kari', '5678');
    await failTimes(5);
    expect((await login('kari', '5678')).status).toBe(200);
  });

  it('a locked user is locked from every client', async () => {
    await failTimes(5, 'ola', '198.51.100.1');
    expect((await login('ola', '1234', '198.51.100.2')).status).toBe(429);
  });
});

describe('no enumeration', () => {
  it('a locked unknown username answers exactly like a locked existing user', async () => {
    await failTimes(5, 'ola', '198.51.100.1');
    await failTimes(5, 'nobody', '198.51.100.2');

    const real = await login('ola', '1234', '198.51.100.3');
    const unknown = await login('nobody', '1234', '198.51.100.4');

    expect(unknown.status).toBe(429);
    expect(unknown.status).toBe(real.status);
    expect(await unknown.text()).toBe(await real.text());
    expect([...unknown.headers.entries()]).toEqual([...real.headers.entries()]);
  });
});

describe('per-client lock', () => {
  it('20 failures across different usernames lock the client', async () => {
    for (let i = 0; i < 20; i++) {
      const res = await login(`guess${i}`, '0000');
      expect(res.status, `failure ${i + 1}`).toBe(401);
    }
    const res = await login('ola', '1234');
    expect(res.status).toBe(429);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('RATE_LIMITED');

    // Another client is not affected.
    expect((await login('ola', '1234', '198.51.100.99')).status).toBe(200);
  });

  it('a successful login does not reset the client counter', async () => {
    for (let i = 0; i < 19; i++) await login(`guess${i}`, '0000');
    expect((await login('ola', '1234')).status).toBe(200);
    expect((await login('guess-last', '0000')).status).toBe(401);
    expect((await login('ola', '1234')).status).toBe(429);
  });

  it('validation errors (400) and CSRF rejections (403) do not count', async () => {
    for (let i = 0; i < 25; i++) {
      expect((await login('ola', '12')).status).toBe(400);
      const csrf = await postJson(
        app,
        '/api/auth/login',
        { username: 'ola', pin: '9999' },
        { origin: 'https://evil.example', headers: { 'cf-connecting-ip': IP } },
      );
      expect(csrf.status).toBe(403);
    }
    expect(await attemptKeys()).toEqual([]);
    expect((await login('ola', '1234')).status).toBe(200);
  });
});

describe('stored keys', () => {
  it('contain no raw IP: u:<username>, d:<username> and c:<hex hmac(ip + date)>', async () => {
    await failTimes(1);
    const keys = await attemptKeys();
    const expectedClient = await clientKey('c', TEST_PEPPER, IP, T0);
    expect(keys).toEqual([expectedClient, usernameKey('ola'), dailyUsernameKey('ola')].sort());
    expect(expectedClient).toMatch(/^c:[0-9a-f]{64}$/);
    for (const key of keys) expect(key).not.toContain(IP);
  });

  it('the client hash changes with the day and with the pepper', async () => {
    const today = await clientHash(TEST_PEPPER, IP, T0);
    expect(await clientHash(TEST_PEPPER, IP, new Date(T0.getTime() + 24 * 60 * MIN))).not.toBe(
      today,
    );
    expect(await clientHash('other-pepper', IP, T0)).not.toBe(today);
    expect(await clientHash(TEST_PEPPER, '203.0.113.8', T0)).not.toBe(today);
  });

  it('rows older than 24 h are purged on the next failed login', async () => {
    const old = new Date(T0.getTime() - 25 * 60 * MIN);
    await recordFailure(env.DB, 'u:stale', USERNAME_POLICY, old);
    await recordFailure(env.DB, 'c:stale', CLIENT_POLICY, old);
    expect(await attemptKeys()).toContain('u:stale');

    await failTimes(1);

    const keys = await attemptKeys();
    expect(keys).not.toContain('u:stale');
    expect(keys).not.toContain('c:stale');
    expect(keys).toHaveLength(3); // u:, d: (BUG-0038) and c: of the new failure
  });

  it('without CF-Connecting-IP all requests share one client key', async () => {
    await postJson(app, '/api/auth/login', { username: 'ola', pin: '9999' });
    expect(await attemptKeys()).toContain(await clientKey('c', TEST_PEPPER, 'unknown', T0));
  });
});

describe('locks and the rest of the API', () => {
  it('a locked username does not affect an existing session', async () => {
    const cookie = sidCookie(await login('ola', '1234'));
    await failTimes(5);
    expect((await get(app, '/api/me', { cookie })).status).toBe(200);
  });
});
