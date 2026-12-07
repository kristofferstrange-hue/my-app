import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminUsersResponse, CreateUserResponse } from '../../shared/admin';
import { createApp } from '../app';
import { verifyPin } from '../auth/pin';
import { createAccountRequest } from '../db/accountRequests';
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

const T0 = new Date('2026-11-26T10:00:00.000Z');
const ADMIN_PIN = '246810';
const KID_PIN = '1234';

let app: TestApp;
let logs: string[];

async function signIn(username: string, pin: string): Promise<string> {
  const res = await postJson(app, '/api/auth/login', { username, pin });
  expect(res.status).toBe(200);
  return sidCookie(res);
}

async function errorOf(res: Response) {
  return ((await res.json()) as { error: { code: string; details?: unknown } }).error;
}

async function userCount(): Promise<number> {
  return (await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>())?.n ?? 0;
}

const newKid = (overrides: Record<string, unknown> = {}) => ({
  username: 'ola',
  pin: '4321',
  role: 'learner',
  language: 'nb',
  ...overrides,
});

beforeEach(async () => {
  await resetDb();
  app = createApp({ now: testClock(T0).now });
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

describe('admin API access (ENH-0007)', () => {
  it.each([
    ['GET', () => get(app, '/api/admin/users')],
    ['POST', () => postJson(app, '/api/admin/users', newKid())],
  ])('%s /api/admin/users signed out -> 401 AUTH_REQUIRED', async (_m, call) => {
    const res = await call();
    expect(res.status).toBe(401);
    expect((await errorOf(res)).code).toBe('AUTH_REQUIRED');
    expect(await userCount()).toBe(0);
  });

  it('a learner gets 403 FORBIDDEN for GET and POST, and nothing is stored', async () => {
    await createTestUser('learner', KID_PIN);
    const cookie = await signIn('learner', KID_PIN);

    const list = await get(app, '/api/admin/users', { cookie });
    expect(list.status).toBe(403);
    expect((await errorOf(list)).code).toBe('FORBIDDEN');

    const create = await postJson(app, '/api/admin/users', newKid(), { cookie });
    expect(create.status).toBe(403);
    expect((await errorOf(create)).code).toBe('FORBIDDEN');
    expect(await findUserByUsername(env.DB, 'ola')).toBeNull();
  });

  it('POST with a foreign Origin is refused by the CSRF guard before the route', async () => {
    await createTestUser('mamma', ADMIN_PIN, { role: 'admin' });
    const cookie = await signIn('mamma', ADMIN_PIN);
    const res = await postJson(app, '/api/admin/users', newKid(), {
      cookie,
      origin: 'https://evil.example',
    });
    expect(res.status).toBe(403);
    expect(await findUserByUsername(env.DB, 'ola')).toBeNull();
  });
});

describe('as an admin', () => {
  let cookie: string;

  beforeEach(async () => {
    await createTestUser('mamma', ADMIN_PIN, { role: 'admin', language: 'nb' });
    cookie = await signIn('mamma', ADMIN_PIN);
  });

  describe('GET /api/admin/users', () => {
    it('lists every user sorted by username, without PINs or hashes', async () => {
      await createTestUser('zara', '5555');
      await createTestUser('bob_2', '7777', { language: 'nb' });

      const res = await get(app, '/api/admin/users', { cookie });
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
      const text = await res.text();
      expect(text).not.toMatch(/pbkdf2|pin_?hash|"pin"/i);

      const body = JSON.parse(text) as AdminUsersResponse;
      expect(body.users.map((u) => u.username)).toEqual(['bob_2', 'mamma', 'zara']);
      for (const user of body.users) {
        expect(Object.keys(user).sort()).toEqual(
          ['createdAt', 'id', 'language', 'lockedUntil', 'role', 'username'].sort(),
        );
      }
      expect(body.users[0]).toMatchObject({ username: 'bob_2', role: 'learner', language: 'nb' });
      expect(body.users[1]).toMatchObject({ username: 'mamma', role: 'admin' });
    });
  });

  describe('POST /api/admin/users', () => {
    it('creates a learner with a hashed PIN; the kid can sign in with it', async () => {
      const res = await postJson(app, '/api/admin/users', newKid({ username: 'Ola' }), {
        cookie,
      });
      expect(res.status).toBe(201);
      const text = await res.text();
      expect(text).not.toMatch(/pbkdf2|pin_?hash|4321/i);
      const { user } = JSON.parse(text) as CreateUserResponse;
      expect(user).toEqual({
        id: expect.any(Number),
        username: 'ola',
        role: 'learner',
        language: 'nb',
        createdAt: T0.toISOString(),
      });

      const stored = await findUserByUsername(env.DB, 'ola');
      expect(stored?.pinHash).toMatch(/^pbkdf2-sha256\$/);
      expect(stored?.pinHash).not.toContain('4321');
      expect((await verifyPin('4321', TEST_PEPPER, stored!.pinHash, TEST_ITERATIONS)).ok).toBe(
        true,
      );

      const login = await postJson(app, '/api/auth/login', { username: 'ola', pin: '4321' });
      expect(login.status).toBe(200);

      // It shows up in the list straight away.
      const list = (await (
        await get(app, '/api/admin/users', { cookie })
      ).json()) as AdminUsersResponse;
      expect(list.users.map((u) => u.username)).toEqual(['mamma', 'ola']);
      expect(logs).toContain('admin created a user (learner)');
      expect(logs.join('\n')).not.toMatch(/ola|4321|pbkdf2/);
    });

    it('hashes with the configured iteration count', async () => {
      const res = await postJson(app, '/api/admin/users', newKid(), {
        cookie,
        bindings: testEnv({ PBKDF2_ITERATIONS: '2000' }),
      });
      expect(res.status).toBe(201);
      expect((await findUserByUsername(env.DB, 'ola'))?.pinHash).toMatch(/^pbkdf2-sha256\$2000\$/);
    });

    it('creates an admin with a 6 to 8 digit PIN', async () => {
      const res = await postJson(
        app,
        '/api/admin/users',
        newKid({ username: 'pappa', role: 'admin', pin: '13579246', language: 'en' }),
        { cookie },
      );
      expect(res.status).toBe(201);
      expect(((await res.json()) as CreateUserResponse).user).toMatchObject({
        username: 'pappa',
        role: 'admin',
        language: 'en',
      });
      const login = await postJson(app, '/api/auth/login', { username: 'pappa', pin: '13579246' });
      expect(login.status).toBe(200);
    });

    it.each([
      ['a 5-digit admin PIN', newKid({ role: 'admin', pin: '12345' }), ['pin']],
      ['a 3-digit learner PIN', newKid({ pin: '123' }), ['pin']],
      ['a 9-digit PIN', newKid({ pin: '123456789' }), ['pin']],
      ['a bad username', newKid({ username: 'o!' }), ['username']],
      ['an unknown role', newKid({ role: 'root', pin: '123456' }), ['role']],
      ['an unknown language', newKid({ language: 'de' }), ['language']],
      ['an empty body', {}, ['username', 'pin', 'role', 'language']],
    ])('rejects %s with 400 VALIDATION and stores nothing', async (_name, body, fields) => {
      const res = await postJson(app, '/api/admin/users', body, { cookie });
      expect(res.status).toBe(400);
      expect(await errorOf(res)).toEqual({ code: 'VALIDATION', details: { fields } });
      expect(await userCount()).toBe(1);
    });

    it('rejects a body that is not JSON with 400 VALIDATION', async () => {
      const res = await postJson(app, '/api/admin/users', '{not json', { cookie });
      expect(res.status).toBe(400);
      expect((await errorOf(res)).code).toBe('VALIDATION');
    });

    it.each(['mamma', 'MAMMA', 'Mamma'])(
      'a username used by a user (%s) -> 409 USERNAME_TAKEN, nothing stored',
      async (username) => {
        const res = await postJson(app, '/api/admin/users', newKid({ username }), { cookie });
        expect(res.status).toBe(409);
        expect((await errorOf(res)).code).toBe('USERNAME_TAKEN');
        expect(await userCount()).toBe(1);
      },
    );

    it('a username used by a pending account request -> 409 USERNAME_TAKEN', async () => {
      await createAccountRequest(env.DB, { username: 'kari', pinHash: FAKE_PIN_HASH });
      const res = await postJson(app, '/api/admin/users', newKid({ username: 'KARI' }), {
        cookie,
      });
      expect(res.status).toBe(409);
      expect((await errorOf(res)).code).toBe('USERNAME_TAKEN');
      expect(await findUserByUsername(env.DB, 'kari')).toBeNull();
    });

    it('creating the same user twice: the second answer is 409', async () => {
      expect((await postJson(app, '/api/admin/users', newKid(), { cookie })).status).toBe(201);
      const again = await postJson(app, '/api/admin/users', newKid({ username: 'OLA' }), {
        cookie,
      });
      expect(again.status).toBe(409);
      expect(await userCount()).toBe(2);
    });

    it('refuses to store PINs without a pepper (500 INTERNAL)', async () => {
      const res = await postJson(app, '/api/admin/users', newKid(), {
        cookie,
        bindings: testEnv({ PIN_PEPPER: '' }),
      });
      expect(res.status).toBe(500);
      expect((await errorOf(res)).code).toBe('INTERNAL');
      expect(await findUserByUsername(env.DB, 'ola')).toBeNull();
    });
  });
});
