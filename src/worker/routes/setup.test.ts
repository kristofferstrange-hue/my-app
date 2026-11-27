import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashSetupCode } from '../../shared/setup-code';
import { createApp } from '../app';
import { verifyPin } from '../auth/pin';
import { SETUP_POLICY, clientKey } from '../auth/rate-limit';
import { hashSessionToken } from '../auth/session';
import { createAccountRequest } from '../db/accountRequests';
import { getAttempts } from '../db/loginAttempts';
import { insertSetupCode, redeemBootstrapCode, redeemRecoveryCode } from '../db/setupCodes';
import { FAKE_PIN_HASH, resetDb } from '../db/test-helpers';
import { findUserByUsername } from '../db/users';
import {
  TEST_ITERATIONS,
  TEST_PEPPER,
  createTestUser,
  get,
  postJson,
  setCookies,
  sidCookie,
  testClock,
  testEnv,
  type TestApp,
} from '../test/api';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const T0 = new Date('2026-11-26T10:00:00.000Z');
const IP = '203.0.113.9';
const CODE = '7K3M-Q9TX-B2HD';
const WRONG = 'AAAA-BBBB-CCCC';

let clock: ReturnType<typeof testClock>;
let app: TestApp;
let logs: string[];

async function addCode(
  code = CODE,
  purpose: 'bootstrap' | 'recovery' = 'bootstrap',
  ttl = 24 * HOUR,
) {
  await insertSetupCode(
    env.DB,
    { codeHash: await hashSetupCode(code), purpose, expiresAt: new Date(T0.getTime() + ttl) },
    T0,
  );
}

function redeem(body: Record<string, unknown>, ip = IP, opts = {}) {
  return postJson(app, '/api/setup', body, { headers: { 'cf-connecting-ip': ip }, ...opts });
}

const good = (overrides: Record<string, unknown> = {}) => ({
  code: CODE,
  username: 'mamma',
  pin: '246810',
  ...overrides,
});

async function count(sql: string): Promise<number> {
  return (await env.DB.prepare(sql).first<{ n: number }>())?.n ?? 0;
}
const admins = () => count(`SELECT COUNT(*) AS n FROM users WHERE role = 'admin'`);
const codes = () => count('SELECT COUNT(*) AS n FROM admin_setup_codes');
const users = () => count('SELECT COUNT(*) AS n FROM users');

async function errorOf(res: Response) {
  return ((await res.json()) as { error: { code: string; details?: unknown } }).error;
}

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

afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/setup happy path', () => {
  it('creates an admin with a normal PIN hash, deletes the code and signs in', async () => {
    await addCode();
    const res = await redeem(good({ code: ' 7k3m q9tx-b2hd ', username: 'Mamma', language: 'nb' }));

    expect(res.status).toBe(201);
    const body = await res.clone().text();
    expect(body).not.toMatch(/pbkdf2|pin_?hash|246810|7K3M/i);
    expect(JSON.parse(body)).toEqual({
      user: {
        id: expect.any(Number),
        username: 'mamma',
        role: 'admin',
        language: 'nb',
        createdAt: T0.toISOString(),
      },
    });

    const user = await findUserByUsername(env.DB, 'mamma');
    expect(user?.role).toBe('admin');
    expect(user?.pinHash).toMatch(new RegExp(`^pbkdf2-sha256\\$${TEST_ITERATIONS}\\$`));
    expect((await verifyPin('246810', TEST_PEPPER, user!.pinHash, TEST_ITERATIONS)).ok).toBe(true);
    expect(await codes()).toBe(0);

    // Signed in: the cookie works for /api/me.
    const cookie = sidCookie(res);
    const me = await get(app, '/api/me', { cookie });
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ user: { username: 'mamma', role: 'admin' } });
  });

  it('accepts the Crockford look-alikes O -> 0 and I/L -> 1', async () => {
    await addCode('0011-2233-4455');
    const res = await redeem(good({ code: 'oOiL-2233-4455' }));
    expect(res.status).toBe(201);
  });

  it('defaults the language to en', async () => {
    await addCode();
    expect((await redeem(good())).status).toBe(201);
    expect((await findUserByUsername(env.DB, 'mamma'))?.language).toBe('en');
  });

  it('replaces the session the browser already had', async () => {
    await createTestUser('ola', '1234');
    const login = await postJson(app, '/api/auth/login', { username: 'ola', pin: '1234' });
    const old = sidCookie(login);
    await addCode();

    const res = await redeem(good(), IP, { cookie: old });
    expect(res.status).toBe(201);
    const oldHash = await hashSessionToken(old.slice('sid='.length));
    expect(await count(`SELECT COUNT(*) AS n FROM sessions WHERE token_hash = '${oldHash}'`)).toBe(
      0,
    );
  });

  it('logs only "setup code redeemed (bootstrap, <env>)"', async () => {
    await addCode();
    expect((await redeem(good())).status).toBe(201);
    expect(logs).toEqual(['setup code redeemed (bootstrap, local)']);
  });

  it('a second redeem of the same code fails and creates nothing', async () => {
    await addCode();
    expect((await redeem(good())).status).toBe(201);
    const again = await redeem(good({ username: 'pappa' }));
    expect(again.status).toBe(400);
    expect(await errorOf(again)).toEqual({ code: 'SETUP_INVALID' });
    expect(await admins()).toBe(1);
  });
});

describe('POST /api/setup invalid codes: one answer, nothing changes', () => {
  async function expectInvalid(res: Response) {
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toEqual({ code: 'SETUP_INVALID' });
    expect(setCookies(res)).toEqual([]);
  }

  it('wrong code', async () => {
    await addCode();
    await expectInvalid(await redeem(good({ code: WRONG })));
    expect(await users()).toBe(0);
    expect(await codes()).toBe(1);
  });

  it('expired code (24 h)', async () => {
    await addCode();
    clock.set(new Date(T0.getTime() + 24 * HOUR));
    await expectInvalid(await redeem(good()));
    expect(await users()).toBe(0);
  });

  it('a bootstrap code while an admin already exists (code is kept)', async () => {
    await createTestUser('boss', '123456', { role: 'admin' });
    await addCode();
    await expectInvalid(await redeem(good()));
    expect(await admins()).toBe(1);
    expect(await codes()).toBe(1);
  });

  it('a wrong code is invalid even while a recovery code is live', async () => {
    await createTestUser('boss', '123456', { role: 'admin' });
    await addCode(CODE, 'recovery');
    await expectInvalid(await redeem(good({ code: WRONG, username: 'boss' })));
    expect(await codes()).toBe(1);
  });

  it('a learner does not count as an admin, and is never touched', async () => {
    await createTestUser('ola', '1234');
    await addCode();
    expect((await redeem(good())).status).toBe(201);
    expect((await findUserByUsername(env.DB, 'ola'))?.role).toBe('learner');
  });

  it('logs nothing for a failure', async () => {
    await addCode();
    await redeem(good({ code: WRONG }));
    expect(logs).toEqual([]);
  });
});

describe('POST /api/setup recovery codes (TASK-0010)', () => {
  const login = (username: string, pin: string, ip = '198.51.100.7') =>
    postJson(app, '/api/auth/login', { username, pin }, { headers: { 'cf-connecting-ip': ip } });
  const sessionsOf = (userId: number) =>
    count(`SELECT COUNT(*) AS n FROM sessions WHERE user_id = ${userId}`);

  async function expectInvalid(res: Response) {
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toEqual({ code: 'SETUP_INVALID' });
    expect(setCookies(res)).toEqual([]);
  }

  it('resets an existing admin: new PIN, all old sessions gone, code deleted, signed in', async () => {
    const boss = await createTestUser('boss', '111111', { role: 'admin', language: 'nb' });
    const phone = sidCookie(await login('boss', '111111'));
    const laptop = sidCookie(await login('boss', '111111'));
    expect(await sessionsOf(boss.id)).toBe(2);
    await addCode(CODE, 'recovery');
    clock.advance(MIN);

    const res = await redeem(good({ username: 'BOSS', pin: '222222', language: 'en' }));
    expect(res.status).toBe(201);
    const body = await res.clone().text();
    expect(body).not.toMatch(/pbkdf2|pin_?hash|222222|7K3M/i);
    expect(JSON.parse(body)).toEqual({
      user: {
        id: boss.id,
        username: 'boss',
        role: 'admin',
        // A reset keeps the admin's own settings.
        language: 'nb',
        createdAt: boss.createdAt,
      },
    });

    // Exactly one session remains: the new one from this redeem.
    expect(await sessionsOf(boss.id)).toBe(1);
    for (const old of [phone, laptop])
      expect((await get(app, '/api/me', { cookie: old })).status).toBe(401);
    const me = await get(app, '/api/me', { cookie: sidCookie(res) });
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ user: { username: 'boss', role: 'admin' } });

    expect(await codes()).toBe(0);
    expect(await users()).toBe(1);
    expect((await login('boss', '111111')).status).toBe(401);
    expect((await login('boss', '222222')).status).toBe(200);
  });

  it("clears the admin's login lock", async () => {
    await createTestUser('boss', '111111', { role: 'admin' });
    for (let i = 0; i < 5; i++) await login('boss', '999999');
    expect((await login('boss', '111111')).status).toBe(429);
    await addCode(CODE, 'recovery');

    expect((await redeem(good({ username: 'boss', pin: '222222' }))).status).toBe(201);
    expect(await getAttempts(env.DB, 'u:boss')).toBeNull();
    expect((await login('boss', '222222')).status).toBe(200);
  });

  it('a free username becomes a new admin; the existing admin is untouched', async () => {
    const boss = await createTestUser('boss', '111111', { role: 'admin' });
    const cookie = sidCookie(await login('boss', '111111'));
    await addCode(CODE, 'recovery');

    const res = await redeem(good({ username: 'mamma', language: 'nb' }));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({
      user: {
        id: expect.any(Number),
        username: 'mamma',
        role: 'admin',
        language: 'nb',
        createdAt: T0.toISOString(),
      },
    });
    expect(await admins()).toBe(2);
    expect(await codes()).toBe(0);
    expect((await get(app, '/api/me', { cookie })).status).toBe(200);
    expect((await findUserByUsername(env.DB, 'boss'))?.pinHash).toBe(boss.pinHash);
  });

  it('works when there is no admin at all (e.g. the only admin was deleted)', async () => {
    await addCode(CODE, 'recovery');
    expect((await redeem(good())).status).toBe(201);
    expect(await admins()).toBe(1);
  });

  it('a learner username is 400 SETUP_INVALID: never promoted or changed, code kept', async () => {
    const ola = await createTestUser('ola', '1234');
    const cookie = sidCookie(await login('ola', '1234'));
    await addCode(CODE, 'recovery');

    await expectInvalid(await redeem(good({ username: 'ola', pin: '222222' })));
    const after = await findUserByUsername(env.DB, 'ola');
    expect(after).toEqual(ola);
    expect(await sessionsOf(ola.id)).toBe(1);
    expect((await get(app, '/api/me', { cookie })).status).toBe(200);
    expect(await codes()).toBe(1);
    expect(await admins()).toBe(0);
    // The code still works for the parent's own name.
    expect((await redeem(good())).status).toBe(201);
  });

  it('a username of a pending account request is 409 USERNAME_TAKEN, code kept', async () => {
    await createAccountRequest(env.DB, { username: 'mamma', pinHash: FAKE_PIN_HASH });
    await addCode(CODE, 'recovery');
    const res = await redeem(good());
    expect(res.status).toBe(409);
    expect(await errorOf(res)).toEqual({ code: 'USERNAME_TAKEN' });
    expect(await users()).toBe(0);
    expect(await codes()).toBe(1);
  });

  it('a bootstrap code can never reset an existing admin', async () => {
    const boss = await createTestUser('boss', '111111', { role: 'admin' });
    const cookie = sidCookie(await login('boss', '111111'));
    await addCode(CODE, 'bootstrap');

    await expectInvalid(await redeem(good({ username: 'boss', pin: '222222' })));
    expect((await findUserByUsername(env.DB, 'boss'))?.pinHash).toBe(boss.pinHash);
    expect((await get(app, '/api/me', { cookie })).status).toBe(200);
    expect(await codes()).toBe(1);
  });

  it('is single use: a second redeem (reset or new admin) is SETUP_INVALID', async () => {
    await createTestUser('boss', '111111', { role: 'admin' });
    await addCode(CODE, 'recovery');
    expect((await redeem(good({ username: 'boss', pin: '222222' }))).status).toBe(201);
    await expectInvalid(await redeem(good({ username: 'boss', pin: '333333' })));
    await expectInvalid(await redeem(good({ username: 'pappa' })));
    expect((await login('boss', '222222')).status).toBe(200);
    expect(await admins()).toBe(1);
  });

  it('an expired recovery code is SETUP_INVALID and changes nothing', async () => {
    const boss = await createTestUser('boss', '111111', { role: 'admin' });
    await addCode(CODE, 'recovery');
    clock.set(new Date(T0.getTime() + 24 * HOUR));
    await expectInvalid(await redeem(good({ username: 'boss', pin: '222222' })));
    expect((await findUserByUsername(env.DB, 'boss'))?.pinHash).toBe(boss.pinHash);
  });

  it('two parallel redeems of one recovery code: exactly one wins', async () => {
    await createTestUser('boss', '111111', { role: 'admin' });
    await addCode(CODE, 'recovery');
    const [a, b] = await Promise.all([
      redeem(good({ username: 'boss', pin: '222222' })),
      redeem(good({ username: 'pappa', pin: '333333' })),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 400]);
    expect(await codes()).toBe(0);
    const pappa = await findUserByUsername(env.DB, 'pappa');
    const bossWorks = (await login('boss', '222222')).status === 200;
    // Either the reset won (no pappa) or the new admin won (boss keeps the old PIN).
    expect(bossWorks).toBe(pappa === null);
  });

  it('the batch alone changes nothing for a learner, a wrong code or a bootstrap code', async () => {
    const ola = await createTestUser('ola', '1234');
    const boss = await createTestUser('boss', '111111', { role: 'admin' });
    await addCode(CODE, 'bootstrap');
    const codeHash = await hashSetupCode(CODE);
    const wrongHash = await hashSetupCode(WRONG);
    for (const [hash, username] of [
      [codeHash, 'boss'],
      [codeHash, 'mamma'],
      [wrongHash, 'boss'],
      [wrongHash, 'ola'],
    ] as const) {
      expect(
        await redeemRecoveryCode(env.DB, { codeHash: hash, username, pinHash: FAKE_PIN_HASH }, T0),
      ).toEqual({ status: 'invalid' });
    }
    expect(await findUserByUsername(env.DB, 'ola')).toEqual(ola);
    expect(await findUserByUsername(env.DB, 'boss')).toEqual(boss);
    expect(await users()).toBe(2);
    expect(await codes()).toBe(1);
  });

  it('a failed redeem with a learner name counts towards the s:<client> limit', async () => {
    await createTestUser('ola', '1234');
    await addCode(CODE, 'recovery');
    await redeem(good({ username: 'ola' }));
    const key = await clientKey('s', TEST_PEPPER, IP, T0);
    expect((await getAttempts(env.DB, key))?.count).toBe(1);
  });

  it('after 5 wrong codes even a valid recovery code answers 429', async () => {
    await createTestUser('boss', '111111', { role: 'admin' });
    await addCode(CODE, 'recovery');
    for (let i = 0; i < 5; i++) await redeem(good({ code: WRONG, username: 'boss' }));
    const res = await redeem(good({ username: 'boss', pin: '222222' }));
    expect(res.status).toBe(429);
    expect((await login('boss', '111111')).status).toBe(200);
  });

  it('logs only "setup code redeemed (recovery, <env>)", never the username', async () => {
    await createTestUser('boss', '111111', { role: 'admin' });
    await addCode(CODE, 'recovery');
    logs.length = 0;
    expect((await redeem(good({ username: 'boss', pin: '222222' }))).status).toBe(201);
    expect(logs).toEqual(['setup code redeemed (recovery, local)']);
  });
});

describe('POST /api/setup parallel redeems', () => {
  it('two parallel valid redeems of the same code create exactly one admin', async () => {
    await addCode();
    const [a, b] = await Promise.all([
      redeem(good({ username: 'mamma' })),
      redeem(good({ username: 'pappa' })),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 400]);
    expect(await admins()).toBe(1);
    expect(await codes()).toBe(0);
  });

  it('the batch itself refuses a second admin even when the pre-checks were passed', async () => {
    await addCode();
    const first = await redeemBootstrapCode(
      env.DB,
      { codeHash: await hashSetupCode(CODE), username: 'mamma', pinHash: FAKE_PIN_HASH },
      T0,
    );
    expect(first.status).toBe('created');

    // A second live code (e.g. a race with a new code), and the first admin already exists.
    await addCode(WRONG);
    const second = await redeemBootstrapCode(
      env.DB,
      { codeHash: await hashSetupCode(WRONG), username: 'pappa', pinHash: FAKE_PIN_HASH },
      T0,
    );
    expect(second).toEqual({ status: 'invalid' });
    expect(await admins()).toBe(1);
    expect(await codes()).toBe(1);
  });
});

describe('POST /api/setup validation', () => {
  beforeEach(() => addCode());

  it.each([
    ['5 digits', '12345'],
    ['9 digits', '123456789'],
    ['letters', '12345a'],
    ['spaces', '123 456'],
    ['a number', 123456],
  ])('an admin PIN with %s is 400 VALIDATION [pin]', async (_name, pin) => {
    const res = await redeem(good({ pin }));
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toEqual({ code: 'VALIDATION', details: { fields: ['pin'] } });
    expect(await users()).toBe(0);
    expect(await codes()).toBe(1);
  });

  it('accepts 6 and 8 digit PINs', async () => {
    expect((await redeem(good({ pin: '12345678' }))).status).toBe(201);
  });

  it('lists every invalid field', async () => {
    const res = await redeem({ code: 'nope', username: 'x', pin: '1', language: 'de' });
    expect(await errorOf(res)).toEqual({
      code: 'VALIDATION',
      details: { fields: ['code', 'username', 'pin', 'language'] },
    });
  });

  it('a body that is not JSON is 400 VALIDATION', async () => {
    const raw = await postJson(app, '/api/setup', '{not json', {
      headers: { 'cf-connecting-ip': IP },
    });
    expect(raw.status).toBe(400);
    expect(await errorOf(raw)).toMatchObject({ code: 'VALIDATION' });
  });

  it('a username used by a user is 409 USERNAME_TAKEN, and the code still works', async () => {
    await createTestUser('ola', '1234');
    const res = await redeem(good({ username: 'OLA' }));
    expect(res.status).toBe(409);
    expect(await errorOf(res)).toEqual({ code: 'USERNAME_TAKEN' });
    expect(await codes()).toBe(1);
    expect((await redeem(good())).status).toBe(201);
  });

  it('a username of a pending account request is 409 USERNAME_TAKEN', async () => {
    await createAccountRequest(env.DB, { username: 'mamma', pinHash: FAKE_PIN_HASH });
    const res = await redeem(good());
    expect(res.status).toBe(409);
    expect(await codes()).toBe(1);
  });

  it('the batch reports a taken username (users and account requests) and changes nothing', async () => {
    await createTestUser('ola', '1234');
    await createAccountRequest(env.DB, { username: 'kari', pinHash: FAKE_PIN_HASH });
    const codeHash = await hashSetupCode(CODE);
    for (const username of ['ola', 'kari']) {
      expect(
        await redeemBootstrapCode(env.DB, { codeHash, username, pinHash: FAKE_PIN_HASH }, T0),
      ).toEqual({ status: 'username-taken' });
    }
    expect(await admins()).toBe(0);
    expect(await codes()).toBe(1);
  });

  it('needs JSON and the own Origin (CSRF guard)', async () => {
    expect((await redeem(good(), IP, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await redeem(good(), IP, { contentType: 'text/plain' })).status).toBe(403);
    expect(await users()).toBe(0);
  });

  it('refuses to work without PIN_PEPPER', async () => {
    const res = await redeem(good(), IP, { bindings: testEnv({ PIN_PEPPER: '' }) });
    expect(res.status).toBe(500);
    expect(await users()).toBe(0);
  });
});

describe('POST /api/setup rate limit (s:<client>)', () => {
  beforeEach(() => addCode());

  it('matches the decision: 5 wrong codes per 15 minutes, 15 minute lock', () => {
    expect(SETUP_POLICY).toEqual({ limit: 5, windowMs: 15 * MIN, lockMs: 15 * MIN });
  });

  it('after 5 wrong codes even the right code answers 429 RATE_LIMITED', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await redeem(good({ code: WRONG }))).status, `try ${i + 1}`).toBe(400);
    }
    clock.advance(MIN);
    const res = await redeem(good());
    expect(res.status).toBe(429);
    expect(await errorOf(res)).toEqual({
      code: 'RATE_LIMITED',
      details: { retryAfter: 14 * 60 },
    });
    expect(res.headers.get('retry-after')).toBe(String(14 * 60));
    expect(await users()).toBe(0);
    expect(await codes()).toBe(1);
  });

  it('uses the key s:<hmac(ip+date)>, never the raw IP', async () => {
    await redeem(good({ code: WRONG }));
    const key = await clientKey('s', TEST_PEPPER, IP, T0);
    expect(key).toMatch(/^s:[0-9a-f]{64}$/);
    expect((await getAttempts(env.DB, key))?.count).toBe(1);
    const all = await env.DB.prepare('SELECT key FROM login_attempts').all<{ key: string }>();
    expect(all.results.map((r) => r.key)).toEqual([key]);
  });

  it('malformed codes count as wrong codes; other validation errors do not', async () => {
    await redeem(good({ pin: '1' }));
    await redeem(good({ username: '!' }));
    const key = await clientKey('s', TEST_PEPPER, IP, T0);
    expect(await getAttempts(env.DB, key)).toBeNull();
    for (let i = 0; i < 5; i++) await redeem(good({ code: 'hello' }));
    expect((await redeem(good())).status).toBe(429);
  });

  it('is per client: another client can still redeem', async () => {
    for (let i = 0; i < 5; i++) await redeem(good({ code: WRONG }));
    expect((await redeem(good(), '198.51.100.1')).status).toBe(201);
  });

  it('spends no PBKDF2 for a wrong code or while locked', async () => {
    const spy = vi.spyOn(crypto.subtle, 'deriveBits');
    for (let i = 0; i < 6; i++) await redeem(good({ code: WRONG }));
    expect(spy).not.toHaveBeenCalled();
  });

  it('the lock ends after 15 minutes', async () => {
    for (let i = 0; i < 5; i++) await redeem(good({ code: WRONG }));
    clock.advance(15 * MIN);
    expect((await redeem(good())).status).toBe(201);
  });
});

describe('POST /api/setup logs', () => {
  it('never contain the code, the PIN or the IP', async () => {
    await addCode();
    await redeem(good({ code: WRONG }));
    await redeem(good({ pin: '1' }));
    await redeem(good());
    const all = logs.join('\n');
    for (const secret of [CODE, CODE.replaceAll('-', ''), WRONG, '246810', IP]) {
      expect(all).not.toContain(secret);
    }
  });
});
