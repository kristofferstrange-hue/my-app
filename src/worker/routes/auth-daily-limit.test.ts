import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminUsersResponse, UpdateUserResponse } from '../../shared/admin';
import { createApp } from '../app';
import {
  DAILY_USERNAME_POLICY,
  USERNAME_POLICY,
  dailyUsernameKey,
  usernameKey,
} from '../auth/rate-limit';
import { dailyLockKey, lockKey, lockKeys } from '../db/adminUsers';
import { getAttempts, recordFailure } from '../db/loginAttempts';
import { resetDb } from '../db/test-helpers';
import type { User } from '../db/users';
import {
  createTestUser,
  deleteJson,
  get,
  patchJson,
  postJson,
  sidCookie,
  testClock,
  type TestApp,
} from '../test/api';

// BUG-0038: daily per-username cap `d:<username>` (10 wrong PINs / 24 h -> 24 h lock) on top of
// the 5 / 15 min lock, cleared by a correct sign-in and by the parent's Unlock.

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;
const T0 = new Date('2026-12-09T10:00:00.000Z');
const ADMIN_PIN = '246810';
const KID_PIN = '1234';

let clock: ReturnType<typeof testClock>;
let app: TestApp;
// A fresh IP per call, so the 20-per-client lock never interferes (the attacker rotates IPs).
let ipCounter = 0;

beforeEach(async () => {
  await resetDb();
  clock = testClock(T0);
  app = createApp({ now: clock.now });
  ipCounter = 0;
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function login(username: string, pin: string) {
  ipCounter += 1;
  return postJson(
    app,
    '/api/auth/login',
    { username, pin },
    { headers: { 'cf-connecting-ip': `198.51.100.${ipCounter % 250}` } },
  );
}

async function failTimes(n: number, username = 'kari') {
  for (let i = 0; i < n; i++) {
    const res = await login(username, '9999');
    expect(res.status, `failure ${i + 1}`).toBe(401);
  }
}

/**
 * `n` wrong PINs spread over 15-minute windows, as a patient attacker would: 5, wait for the
 * 15-minute lock to end, 5 more, ... Never trips the 15-minute lock at the end of the run
 * unless n is a multiple of 5.
 */
async function slowFail(n: number, username = 'kari') {
  for (let done = 0; done < n; ) {
    const batch = Math.min(USERNAME_POLICY.limit, n - done);
    await failTimes(batch, username);
    done += batch;
    if (done < n) clock.advance(USERNAME_POLICY.lockMs);
  }
}

describe('DAILY_USERNAME_POLICY', () => {
  it('is 10 per 24 h with a 24 h lock (tech-lead 2026-12-09)', () => {
    expect(DAILY_USERNAME_POLICY).toEqual({ limit: 10, windowMs: DAY, lockMs: DAY });
    expect(dailyUsernameKey('Kari')).toBe('d:kari');
    expect(dailyLockKey('Kari')).toBe('d:kari');
    expect(lockKeys('Kari')).toEqual([lockKey('kari'), 'd:kari']);
  });
});

describe('daily per-username cap', () => {
  beforeEach(async () => {
    await createTestUser('kari', KID_PIN);
  });

  it('5th wrong locks for 15 min, the 6th answers 429 (unchanged)', async () => {
    await failTimes(5);
    expect((await login('kari', '9999')).status).toBe(429);
    // The daily counter is at 5: not locked by it.
    expect((await getAttempts(env.DB, 'd:kari'))?.lockedUntil).toBeNull();
  });

  it('9 wrong PINs across 15-minute windows do not trigger the daily lock', async () => {
    await slowFail(9);
    expect((await getAttempts(env.DB, 'd:kari'))?.count).toBe(9);
    clock.advance(USERNAME_POLICY.lockMs);
    expect((await login('kari', KID_PIN)).status).toBe(200);
  });

  it('the 10th wrong answers 401; the 11th, even with the right PIN, is 429 for 24 h, no PBKDF2', async () => {
    await slowFail(9);
    clock.advance(USERNAME_POLICY.lockMs); // past the second 15-minute lock
    const tenthAt = clock.now();
    expect((await login('kari', '9999')).status).toBe(401);

    clock.advance(USERNAME_POLICY.lockMs + MIN); // well past any 15-minute lock
    const spy = vi.spyOn(crypto.subtle, 'deriveBits');
    const res = await login('kari', KID_PIN);
    expect(res.status).toBe(429);
    expect(spy).not.toHaveBeenCalled();
    const retryAfter = Math.ceil((tenthAt.getTime() + DAY - clock.now().getTime()) / 1000);
    expect(await res.json()).toEqual({ error: { code: 'RATE_LIMITED', details: { retryAfter } } });
    expect(res.headers.get('retry-after')).toBe(String(retryAfter));
  });

  it('the daily lock ends after 24 h; then the right PIN works and both counters are gone', async () => {
    await slowFail(10);
    const lockedAt = clock.now();
    clock.set(new Date(lockedAt.getTime() + DAY - 1000));
    expect((await login('kari', KID_PIN)).status).toBe(429);
    clock.set(new Date(lockedAt.getTime() + DAY));
    expect((await login('kari', KID_PIN)).status).toBe(200);
    expect(await getAttempts(env.DB, 'u:kari')).toBeNull();
    expect(await getAttempts(env.DB, 'd:kari')).toBeNull();
  });

  it('wrong PINs while locked do not extend the daily lock', async () => {
    await slowFail(10);
    const until = (await getAttempts(env.DB, 'd:kari'))?.lockedUntil;
    expect(until).toBe(new Date(clock.now().getTime() + DAY).toISOString());
    clock.advance(6 * 60 * MIN);
    expect((await login('kari', '9999')).status).toBe(429);
    expect((await getAttempts(env.DB, 'd:kari'))?.lockedUntil).toBe(until);
  });

  it('a correct sign-in clears the daily counter', async () => {
    await slowFail(9);
    clock.advance(USERNAME_POLICY.lockMs);
    expect((await login('kari', KID_PIN)).status).toBe(200);
    expect(await getAttempts(env.DB, 'd:kari')).toBeNull();
    // A fresh start: 9 more wrong PINs still do not lock for the day.
    clock.advance(MIN);
    await slowFail(9);
    clock.advance(USERNAME_POLICY.lockMs);
    expect((await login('kari', KID_PIN)).status).toBe(200);
  });

  it('wrong PINs more than 24 h apart do not add up', async () => {
    await slowFail(9);
    clock.set(new Date(T0.getTime() + DAY));
    await failTimes(1); // a new 24 h window with count 1
    expect((await getAttempts(env.DB, 'd:kari'))?.count).toBe(1);
    expect((await login('kari', KID_PIN)).status).toBe(200);
  });

  it('applies to any case of the username and from every client', async () => {
    await slowFail(10, 'KARI');
    expect((await login('Kari', KID_PIN)).status).toBe(429);
  });

  it('does not block another kid', async () => {
    await createTestUser('ola', '5678');
    await slowFail(10);
    expect((await login('ola', '5678')).status).toBe(200);
  });
});

describe('no enumeration through the daily cap', () => {
  it('an unknown username gets the same 429 after the same number of tries', async () => {
    await createTestUser('kari', KID_PIN);
    await slowFail(10, 'kari');
    await slowFail(10, 'nobody'); // same clock steps: both lock at the same instant offset
    clock.advance(USERNAME_POLICY.lockMs + MIN);

    // Rebase both locks to the same end so the bodies can be compared byte for byte.
    const until = (await getAttempts(env.DB, 'd:kari'))?.lockedUntil;
    await env.DB.prepare('UPDATE login_attempts SET locked_until = ? WHERE key = ?')
      .bind(until, 'd:nobody')
      .run();

    const real = await login('kari', KID_PIN);
    const unknown = await login('nobody', KID_PIN);
    expect(unknown.status).toBe(429);
    expect(real.status).toBe(429);
    expect(await unknown.text()).toBe(await real.text());
    expect(unknown.headers.get('retry-after')).toBe(real.headers.get('retry-after'));
  });

  it('an unknown username is not locked for the day after 9 tries', async () => {
    await slowFail(9, 'nobody');
    clock.advance(USERNAME_POLICY.lockMs);
    expect((await login('nobody', KID_PIN)).status).toBe(401);
  });
});

describe('admin console and the daily lock', () => {
  let kid: User;
  let cookie: string;

  beforeEach(async () => {
    kid = await createTestUser('kari', KID_PIN);
    await createTestUser('mamma', ADMIN_PIN, { role: 'admin' });
    const res = await login('mamma', ADMIN_PIN);
    expect(res.status).toBe(200);
    cookie = sidCookie(res);
  });

  async function listed(username: string) {
    const res = await get(app, '/api/admin/users', { cookie });
    return ((await res.json()) as AdminUsersResponse).users.find((u) => u.username === username);
  }

  async function lockBoth() {
    for (let i = 0; i < DAILY_USERNAME_POLICY.limit; i++) {
      await recordFailure(env.DB, 'd:kari', DAILY_USERNAME_POLICY, clock.now());
    }
    for (let i = 0; i < USERNAME_POLICY.limit; i++) {
      await recordFailure(env.DB, 'u:kari', USERNAME_POLICY, clock.now());
    }
  }

  it('the list shows "locked" for the daily key alone, with its end', async () => {
    await slowFail(10);
    clock.advance(USERNAME_POLICY.lockMs + MIN); // the 15-minute lock is over
    const until = (await getAttempts(env.DB, 'd:kari'))?.lockedUntil;
    expect((await listed('kari'))?.lockedUntil).toBe(until);
  });

  it('with both keys locked the list shows the later end', async () => {
    await lockBoth();
    expect((await listed('kari'))?.lockedUntil).toBe(
      new Date(clock.now().getTime() + DAY).toISOString(),
    );
  });

  it('Unlock clears both keys and the kid can sign in at once', async () => {
    await lockBoth();
    expect((await login('kari', KID_PIN)).status).toBe(429);

    const res = await postJson(app, `/api/admin/users/${kid.id}/unlock`, {}, { cookie });
    expect(res.status).toBe(200);
    expect(((await res.json()) as UpdateUserResponse).user.lockedUntil).toBeNull();
    expect(await getAttempts(env.DB, usernameKey('kari'))).toBeNull();
    expect(await getAttempts(env.DB, dailyUsernameKey('kari'))).toBeNull();
    expect((await login('kari', KID_PIN)).status).toBe(200);
  });

  it('a PIN reset clears the daily lock too', async () => {
    await lockBoth();
    const res = await patchJson(app, `/api/admin/users/${kid.id}`, { pin: '8642' }, { cookie });
    expect(res.status).toBe(200);
    expect(await getAttempts(env.DB, 'u:kari')).toBeNull();
    expect(await getAttempts(env.DB, 'd:kari')).toBeNull();
    expect((await login('kari', '8642')).status).toBe(200);
  });

  it('a rename clears both locks of the old name', async () => {
    await lockBoth();
    const res = await patchJson(
      app,
      `/api/admin/users/${kid.id}`,
      { username: 'kari2' },
      { cookie },
    );
    expect(res.status).toBe(200);
    expect(await getAttempts(env.DB, 'u:kari')).toBeNull();
    expect(await getAttempts(env.DB, 'd:kari')).toBeNull();
  });

  it('deleting the kid clears both locks of the name', async () => {
    await lockBoth();
    expect((await deleteJson(app, `/api/admin/users/${kid.id}`, { cookie })).status).toBe(204);
    expect(await getAttempts(env.DB, 'u:kari')).toBeNull();
    expect(await getAttempts(env.DB, 'd:kari')).toBeNull();
  });
});
