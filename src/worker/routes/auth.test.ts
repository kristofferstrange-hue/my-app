import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import { parsePinHash } from '../auth/pin-hash';
import { verifyPin } from '../auth/pin';
import { hashSessionToken, SESSION_TTL_MS } from '../auth/session';
import { createAccountRequest } from '../db/accountRequests';
import { deleteUser, findUserByUsername, updateUserPin } from '../db/users';
import { resetDb } from '../db/test-helpers';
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

const T0 = new Date('2026-11-26T10:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

let clock: ReturnType<typeof testClock>;
let app: TestApp;

beforeEach(async () => {
  await resetDb();
  clock = testClock(T0);
  app = createApp({ now: clock.now });
  await createTestUser('ola', '1234', { language: 'nb' });
});

const login = (username: string, pin: string, opts = {}) =>
  postJson(app, '/api/auth/login', { username, pin }, opts);

async function sessionRows() {
  const { results } = await env.DB.prepare(
    'SELECT token_hash, user_id, expires_at, refreshed_at FROM sessions',
  ).all<{ token_hash: string; user_id: number; expires_at: string; refreshed_at: string }>();
  return results;
}

/** Asserts that a response body has no trace of a PIN hash. */
async function expectNoPinHash(res: Response) {
  const text = await res.clone().text();
  expect(text).not.toMatch(/pbkdf2|pinHash|pin_hash/i);
}

describe('POST /api/auth/login', () => {
  it('signs in with the right PIN: 200, public user, session cookie', async () => {
    const res = await login('Ola', '1234');

    expect(res.status).toBe(200);
    await expectNoPinHash(res);
    const body = (await res.json()) as { user: Record<string, unknown> };
    expect(body).toEqual({
      user: {
        id: expect.any(Number),
        username: 'ola',
        role: 'learner',
        language: 'nb',
        createdAt: expect.any(String),
      },
      // ENH-0040: no Otto outfit chosen.
      equipped: null,
    });
  });

  it('sets sid with HttpOnly; Secure; SameSite=Lax; Path=/ and a 30-day lifetime', async () => {
    const res = await login('ola', '1234');

    const cookies = setCookies(res).filter((c) => c.startsWith('sid='));
    expect(cookies).toHaveLength(1);
    const cookie = cookies[0] as string;
    expect(cookie).toMatch(/^sid=[A-Za-z0-9_-]{43};/);
    const attrs = cookie
      .split(';')
      .slice(1)
      .map((a) => a.trim());
    expect(attrs).toEqual(
      expect.arrayContaining([
        'HttpOnly',
        'Secure',
        'SameSite=Lax',
        'Path=/',
        `Max-Age=${SESSION_TTL_MS / 1000}`,
      ]),
    );
  });

  it('stores only sha256(token) in the sessions table', async () => {
    const res = await login('ola', '1234');
    const token = sidCookie(res).slice('sid='.length);

    const rows = await sessionRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.token_hash).toBe(await hashSessionToken(token));
    expect(rows[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]?.token_hash).not.toContain(token);
    expect(rows[0]?.expires_at).toBe(new Date(T0.getTime() + SESSION_TTL_MS).toISOString());
  });

  it('never stores a plain PIN', async () => {
    await login('ola', '1234');
    const { results } = await env.DB.prepare('SELECT * FROM users').all<Record<string, unknown>>();
    for (const row of results) {
      expect(JSON.stringify(row)).not.toMatch(/"1234"/);
      expect(String(row.pin_hash)).toMatch(/^pbkdf2-sha256\$\d+\$[^$]+\$[^$]+$/);
      expect(String(row.pin_hash)).not.toContain('1234');
    }
  });

  it('wrong PIN: 401 AUTH_INVALID and no session cookie', async () => {
    const res = await login('ola', '9999');

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: { code: 'AUTH_INVALID' } });
    expect(setCookies(res)).toEqual([]);
    expect(await sessionRows()).toEqual([]);
  });

  it('unknown username: the identical response as a wrong PIN', async () => {
    const wrongPin = await login('ola', '9999');
    const unknown = await login('nobody', '9999');

    expect(unknown.status).toBe(wrongPin.status);
    expect(await unknown.text()).toBe(await wrongPin.text());
    expect([...unknown.headers.entries()]).toEqual([...wrongPin.headers.entries()]);
    expect(setCookies(unknown)).toEqual([]);
  });

  it('unknown username still runs one PBKDF2 at the current iterations (no timing shortcut)', async () => {
    const spy = vi.spyOn(crypto.subtle, 'deriveBits');
    await login('nobody', '1234');
    expect(spy).toHaveBeenCalledTimes(1);
    expect((spy.mock.calls[0]?.[0] as { iterations: number }).iterations).toBe(TEST_ITERATIONS);
    spy.mockRestore();
  });

  it('a pending account request cannot sign in', async () => {
    const { hashPin } = await import('../auth/pin');
    await createAccountRequest(env.DB, {
      username: 'waiting',
      pinHash: await hashPin('1234', TEST_PEPPER, TEST_ITERATIONS),
    });
    const res = await login('waiting', '1234');
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: { code: 'AUTH_INVALID' } });
  });

  it.each([
    [{ username: 'ola', pin: '123' }, ['pin']],
    [{ username: 'ola', pin: '123456789' }, ['pin']],
    [{ username: 'ola', pin: '12a4' }, ['pin']],
    [{ username: 'ola', pin: ' 1234' }, ['pin']],
    [{ username: 'ola', pin: '١٢٣٤' }, ['pin']],
    [{ username: 'ola', pin: 1234 }, ['pin']],
    [{ username: 'ol', pin: '1234' }, ['username']],
    [{ username: 'ola!', pin: '1234' }, ['username']],
    [{ username: 'åse', pin: '1234' }, ['username']],
    [{}, ['username', 'pin']],
  ])('400 VALIDATION for %j', async (body, fields) => {
    const res = await postJson(app, '/api/auth/login', body);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: { code: 'VALIDATION', details: { fields } } });
    expect(setCookies(res)).toEqual([]);
  });

  it('400 VALIDATION for a body that is not JSON', async () => {
    const res = await postJson(app, '/api/auth/login', 'username=ola&pin=1234');
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('VALIDATION');
  });

  it('fails closed with 500 INTERNAL when PIN_PEPPER is missing', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await login('ola', '1234', { bindings: testEnv({ PIN_PEPPER: '' }) });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: { code: 'INTERNAL' } });
    expect(setCookies(res)).toEqual([]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('PIN_PEPPER'));
    log.mockRestore();
  });

  it('rehashes at the current iteration count after a successful login, keeping sessions', async () => {
    await createTestUser('oldhash', '4321', { iterations: 500 });
    const first = await login('oldhash', '4321');
    expect(first.status).toBe(200);
    const firstCookie = sidCookie(first);

    const stored = (await findUserByUsername(env.DB, 'oldhash'))!.pinHash;
    expect(parsePinHash(stored)?.iterations).toBe(TEST_ITERATIONS);
    expect((await verifyPin('4321', TEST_PEPPER, stored, TEST_ITERATIONS)).ok).toBe(true);
    // The session created in the same login is still valid.
    expect((await get(app, '/api/me', { cookie: firstCookie })).status).toBe(200);

    // Already current: no further rewrite.
    await login('oldhash', '4321');
    expect((await findUserByUsername(env.DB, 'oldhash'))!.pinHash).toBe(stored);
  });

  it('does not rehash after a failed login', async () => {
    const user = await createTestUser('oldhash', '4321', { iterations: 500 });
    await login('oldhash', '0000');
    expect((await findUserByUsername(env.DB, 'oldhash'))!.pinHash).toBe(user.pinHash);
  });

  it('signing in again from the same browser replaces its old session', async () => {
    const first = sidCookie(await login('ola', '1234'));
    const second = await login('ola', '1234', { cookie: first });
    expect(second.status).toBe(200);
    expect(await sessionRows()).toHaveLength(1);
    expect((await get(app, '/api/me', { cookie: first })).status).toBe(401);
    expect((await get(app, '/api/me', { cookie: sidCookie(second) })).status).toBe(200);
  });
});

describe('CSRF guard on state-changing API requests', () => {
  it('rejects a foreign Origin with 403 FORBIDDEN', async () => {
    const res = await login('ola', '1234', { origin: 'https://evil.example' });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: { code: 'FORBIDDEN' } });
    expect(setCookies(res)).toEqual([]);
  });

  it('rejects a missing Origin', async () => {
    const res = await login('ola', '1234', { origin: null });
    expect(res.status).toBe(403);
  });

  it.each([null, 'text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data'])(
    'rejects Content-Type %s',
    async (contentType) => {
      const res = await login('ola', '1234', { contentType });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: { code: 'FORBIDDEN' } });
    },
  );

  it('accepts application/json with a charset', async () => {
    const res = await login('ola', '1234', { contentType: 'application/json; charset=utf-8' });
    expect(res.status).toBe(200);
  });

  it('guards logout too', async () => {
    const cookie = sidCookie(await login('ola', '1234'));
    const res = await postJson(
      app,
      '/api/auth/logout',
      {},
      { cookie, origin: 'https://evil.example' },
    );
    expect(res.status).toBe(403);
    expect(await sessionRows()).toHaveLength(1);
  });
});

describe('GET /api/me and sessions', () => {
  it('401 AUTH_REQUIRED without a cookie', async () => {
    const res = await get(app, '/api/me');
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: { code: 'AUTH_REQUIRED' } });
  });

  it('returns the signed-in user (username, role, language) and no PIN hash', async () => {
    const cookie = sidCookie(await login('ola', '1234'));
    const res = await get(app, '/api/me', { cookie });
    expect(res.status).toBe(200);
    await expectNoPinHash(res);
    expect(await res.json()).toMatchObject({
      user: { username: 'ola', role: 'learner', language: 'nb' },
    });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('stays signed in across requests (reload)', async () => {
    const cookie = sidCookie(await login('ola', '1234'));
    clock.advance(60 * 60 * 1000);
    expect((await get(app, '/api/me', { cookie })).status).toBe(200);
    expect((await get(app, '/api/me', { cookie })).status).toBe(200);
  });

  it('a made-up or malformed cookie is 401 and gets cleared', async () => {
    for (const cookie of ['sid=' + 'A'.repeat(43), 'sid=short', 'sid=']) {
      const res = await get(app, '/api/me', { cookie });
      expect(res.status, cookie).toBe(401);
    }
    const res = await get(app, '/api/me', { cookie: 'sid=' + 'A'.repeat(43) });
    expect(setCookies(res).some((c) => c.startsWith('sid=;') && /Max-Age=0/.test(c))).toBe(true);
  });

  it('an expired session is 401', async () => {
    const cookie = sidCookie(await login('ola', '1234'));
    clock.advance(SESSION_TTL_MS + 1);
    expect((await get(app, '/api/me', { cookie })).status).toBe(401);
  });

  it('sliding expiry: refreshed at most once a day', async () => {
    const cookie = sidCookie(await login('ola', '1234'));

    clock.advance(DAY - 1000);
    const early = await get(app, '/api/me', { cookie });
    expect(setCookies(early)).toEqual([]);
    expect((await sessionRows())[0]?.refreshed_at).toBe(T0.toISOString());

    clock.advance(2000);
    const later = await get(app, '/api/me', { cookie });
    expect(later.status).toBe(200);
    expect(setCookies(later).some((c) => c.startsWith('sid='))).toBe(true);
    const row = (await sessionRows())[0];
    expect(row?.refreshed_at).toBe(clock.now().toISOString());
    expect(row?.expires_at).toBe(new Date(clock.now().getTime() + SESSION_TTL_MS).toISOString());
  });

  it('deleting the user ends the session', async () => {
    const cookie = sidCookie(await login('ola', '1234'));
    const user = await findUserByUsername(env.DB, 'ola');
    await deleteUser(env.DB, user!.id);
    expect((await get(app, '/api/me', { cookie })).status).toBe(401);
  });

  it('changing the PIN ends the session', async () => {
    const cookie = sidCookie(await login('ola', '1234'));
    const user = await findUserByUsername(env.DB, 'ola');
    await updateUserPin(env.DB, user!.id, user!.pinHash);
    expect((await get(app, '/api/me', { cookie })).status).toBe(401);
  });
});

describe('POST /api/auth/logout', () => {
  it('deletes the session row and clears the cookie', async () => {
    const cookie = sidCookie(await login('ola', '1234'));
    expect(await sessionRows()).toHaveLength(1);

    const res = await postJson(app, '/api/auth/logout', {}, { cookie });

    expect(res.status).toBe(204);
    expect(await sessionRows()).toEqual([]);
    const cleared = setCookies(res).find((c) => c.startsWith('sid='));
    expect(cleared).toMatch(/^sid=;/);
    expect(cleared).toMatch(/Max-Age=0/);
    expect((await get(app, '/api/me', { cookie })).status).toBe(401);
  });

  it('is harmless when not signed in', async () => {
    const res = await postJson(app, '/api/auth/logout', {});
    expect(res.status).toBe(204);
  });
});

describe('other API routes', () => {
  it('unknown API routes still give JSON 404 NOT_FOUND', async () => {
    expect((await get(app, '/api/nope')).status).toBe(404);
    const res = await postJson(app, '/api/nope', {});
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'NOT_FOUND' } });
  });

  it('health needs no cookie, Origin or JSON', async () => {
    const res = await get(app, '/api/health');
    expect(res.status).toBe(200);
  });
});
