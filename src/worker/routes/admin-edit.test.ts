import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminUsersResponse, UpdateUserResponse } from '../../shared/admin';
import { createApp } from '../app';
import { USERNAME_POLICY } from '../auth/rate-limit';
import { createAccountRequest } from '../db/accountRequests';
import { deleteUserAsAdmin, lockKey, updateUserAsAdmin } from '../db/adminUsers';
import { getAttempts, recordFailure } from '../db/loginAttempts';
import { saveResult } from '../db/progress';
import { FAKE_PIN_HASH, resetDb } from '../db/test-helpers';
import { countAdmins, findUserById, findUserByUsername, type User } from '../db/users';
import {
  createTestUser,
  deleteJson,
  get,
  patchJson,
  postJson,
  sidCookie,
  testClock,
  testEnv,
  type TestApp,
} from '../test/api';

// ENH-0008: admin edit / PIN reset / unlock / delete. One test per rule in the item's AC.

const T0 = new Date('2026-12-07T10:00:00.000Z');
const ADMIN_PIN = '246810';
const KID_PIN = '1234';

let app: TestApp;
let clock: ReturnType<typeof testClock>;
let logs: string[];

async function signIn(username: string, pin: string): Promise<string> {
  const res = await postJson(app, '/api/auth/login', { username, pin });
  expect(res.status, `sign in ${username}`).toBe(200);
  return sidCookie(res);
}

async function loginStatus(username: string, pin: string): Promise<number> {
  return (await postJson(app, '/api/auth/login', { username, pin })).status;
}

async function errorOf(res: Response) {
  return ((await res.json()) as { error: { code: string; details?: unknown } }).error;
}

async function count(sql: string, ...binds: unknown[]): Promise<number> {
  return (
    (
      await env.DB.prepare(sql)
        .bind(...binds)
        .first<{ n: number }>()
    )?.n ?? 0
  );
}

const sessionsOf = (id: number) =>
  count('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?', id);

async function lockUser(username: string) {
  for (let i = 0; i < USERNAME_POLICY.limit; i++) {
    await recordFailure(env.DB, lockKey(username), USERNAME_POLICY, clock.now());
  }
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

describe('access to PATCH/DELETE /api/admin/users/:id and unlock', () => {
  let kid: User;
  beforeEach(async () => {
    kid = await createTestUser('kari', KID_PIN);
  });

  const calls = (id: number | string, cookie?: string) =>
    [
      ['PATCH', () => patchJson(app, `/api/admin/users/${id}`, { language: 'nb' }, { cookie })],
      ['DELETE', () => deleteJson(app, `/api/admin/users/${id}`, { cookie })],
      ['unlock', () => postJson(app, `/api/admin/users/${id}/unlock`, {}, { cookie })],
    ] as const;

  it('signed out: 401 AUTH_REQUIRED and nothing changes', async () => {
    for (const [name, call] of calls(kid.id)) {
      const res = await call();
      expect(res.status, name).toBe(401);
      expect((await errorOf(res)).code).toBe('AUTH_REQUIRED');
    }
    expect(await findUserById(env.DB, kid.id)).toMatchObject({ language: 'en' });
  });

  it('a learner: 403 FORBIDDEN and nothing changes', async () => {
    await createTestUser('ola', '4321');
    const cookie = await signIn('ola', '4321');
    for (const [name, call] of calls(kid.id, cookie)) {
      const res = await call();
      expect(res.status, name).toBe(403);
      expect((await errorOf(res)).code).toBe('FORBIDDEN');
    }
    expect(await findUserById(env.DB, kid.id)).toMatchObject({ language: 'en' });
  });

  it.each(['999', '0', 'abc', '-1', '1.5', '99999999999999999999'])(
    'an unknown or malformed id (%s): 404 NOT_FOUND',
    async (id) => {
      await createTestUser('mamma', ADMIN_PIN, { role: 'admin' });
      const cookie = await signIn('mamma', ADMIN_PIN);
      for (const [name, call] of calls(id, cookie)) {
        const res = await call();
        expect(res.status, name).toBe(404);
        expect((await errorOf(res)).code).toBe('NOT_FOUND');
      }
    },
  );

  it('a foreign Origin is refused by the CSRF guard', async () => {
    await createTestUser('mamma', ADMIN_PIN, { role: 'admin' });
    const cookie = await signIn('mamma', ADMIN_PIN);
    const origin = 'https://evil.example';
    const patch = await patchJson(
      app,
      `/api/admin/users/${kid.id}`,
      { pin: '9999' },
      {
        cookie,
        origin,
      },
    );
    expect(patch.status).toBe(403);
    const del = await deleteJson(app, `/api/admin/users/${kid.id}`, { cookie, origin });
    expect(del.status).toBe(403);
    expect(await findUserById(env.DB, kid.id)).not.toBeNull();
    expect(await loginStatus('kari', KID_PIN)).toBe(200);
  });
});

describe('as an admin', () => {
  let admin: User;
  let kid: User;
  let cookie: string;

  beforeEach(async () => {
    admin = await createTestUser('mamma', ADMIN_PIN, { role: 'admin' });
    kid = await createTestUser('kari', KID_PIN, { language: 'nb' });
    cookie = await signIn('mamma', ADMIN_PIN);
  });

  const patch = (id: number, body: unknown, c = cookie) =>
    patchJson(app, `/api/admin/users/${id}`, body, { cookie: c });

  async function listed(username: string) {
    const res = await get(app, '/api/admin/users', { cookie });
    const { users } = (await res.json()) as AdminUsersResponse;
    return users.find((u) => u.username === username);
  }

  describe('PIN reset', () => {
    it('re-hashes, deletes ALL the user’s sessions, clears the lock; old PIN fails, new works', async () => {
      const kidTablet = await signIn('kari', KID_PIN);
      const kidPhone = await signIn('kari', KID_PIN);
      expect(await sessionsOf(kid.id)).toBe(2);
      // Lock the kid: 5 wrong PINs (ENH-0003).
      for (let i = 0; i < 5; i++) expect(await loginStatus('kari', '0000')).toBe(401);
      expect(await loginStatus('kari', KID_PIN)).toBe(429);
      expect((await listed('kari'))?.lockedUntil).toBe(
        new Date(T0.getTime() + USERNAME_POLICY.lockMs).toISOString(),
      );
      const oldHash = (await findUserById(env.DB, kid.id))?.pinHash;

      const res = await patch(kid.id, { pin: '5678' });
      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).not.toMatch(/pbkdf2|pin_?hash|5678/i);
      expect((JSON.parse(text) as UpdateUserResponse).user).toEqual({
        id: kid.id,
        username: 'kari',
        role: 'learner',
        language: 'nb',
        createdAt: kid.createdAt,
        lockedUntil: null,
      });

      expect((await findUserById(env.DB, kid.id))?.pinHash).not.toBe(oldHash);
      expect(await sessionsOf(kid.id)).toBe(0);
      for (const c of [kidTablet, kidPhone]) {
        const me = await get(app, '/api/me', { cookie: c });
        expect(me.status).toBe(401);
      }
      expect(await getAttempts(env.DB, 'u:kari')).toBeNull();
      expect(await loginStatus('kari', KID_PIN)).toBe(401);
      expect(await loginStatus('kari', '5678')).toBe(200);
      // The admin's own session is untouched.
      expect((await get(app, '/api/me', { cookie })).status).toBe(200);
      expect(logs).toContain('admin updated a user (pin)');
      expect(logs.join('\n')).not.toMatch(/kari|5678|pbkdf2/);
    });

    it('a learner PIN must be 4 to 8 digits; an admin PIN 6 to 8', async () => {
      for (const pin of ['123', '123456789', '12a4', 1234]) {
        const res = await patch(kid.id, { pin });
        expect(res.status).toBe(400);
        expect(await errorOf(res)).toEqual({ code: 'VALIDATION', details: { fields: ['pin'] } });
      }
      const other = await createTestUser('pappa', '13579246', { role: 'admin' });
      const res = await patch(other.id, { pin: '12345' });
      expect(res.status).toBe(400);
      expect(await loginStatus('pappa', '13579246')).toBe(200);
      expect(await loginStatus('kari', KID_PIN)).toBe(200);
    });

    it('refuses to store a PIN without a pepper (500) and changes nothing', async () => {
      const kidCookie = await signIn('kari', KID_PIN);
      const res = await patchJson(
        app,
        `/api/admin/users/${kid.id}`,
        { pin: '5678' },
        { cookie, bindings: testEnv({ PIN_PEPPER: '' }) },
      );
      expect(res.status).toBe(500);
      expect((await get(app, '/api/me', { cookie: kidCookie })).status).toBe(200);
    });
  });

  describe('username, language and role', () => {
    it('renames (stored lowercase), changes language; shown in the list; sessions kept', async () => {
      const kidCookie = await signIn('kari', KID_PIN);
      const res = await patch(kid.id, { username: 'Kari_2', language: 'en' });
      expect(res.status).toBe(200);
      expect(((await res.json()) as UpdateUserResponse).user).toMatchObject({
        username: 'kari_2',
        language: 'en',
      });
      expect(await listed('kari_2')).toMatchObject({ id: kid.id, language: 'en' });
      expect(await listed('kari')).toBeUndefined();
      expect((await get(app, '/api/me', { cookie: kidCookie })).status).toBe(200);
      expect(await loginStatus('kari_2', KID_PIN)).toBe(200);
    });

    it('a rename clears the lock of the old name', async () => {
      await lockUser('kari');
      expect(await getAttempts(env.DB, 'u:kari')).not.toBeNull();
      expect((await patch(kid.id, { username: 'kari2' })).status).toBe(200);
      expect(await getAttempts(env.DB, 'u:kari')).toBeNull();
    });

    it('the same name in another case is a no-op rename, not "taken"', async () => {
      const res = await patch(kid.id, { username: 'KARI' });
      expect(res.status).toBe(200);
      expect(((await res.json()) as UpdateUserResponse).user.username).toBe('kari');
    });

    it.each(['mamma', 'MAMMA'])(
      'a username of another user (%s) -> 409 USERNAME_TAKEN, nothing changes',
      async (username) => {
        const res = await patch(kid.id, { username, language: 'en' });
        expect(res.status).toBe(409);
        expect((await errorOf(res)).code).toBe('USERNAME_TAKEN');
        expect(await findUserById(env.DB, kid.id)).toMatchObject({
          username: 'kari',
          language: 'nb',
        });
      },
    );

    it('a username of a pending account request -> 409 USERNAME_TAKEN', async () => {
      await createAccountRequest(env.DB, { username: 'nora', pinHash: FAKE_PIN_HASH });
      const res = await patch(kid.id, { username: 'Nora' });
      expect(res.status).toBe(409);
      expect((await errorOf(res)).code).toBe('USERNAME_TAKEN');
      // Also when the cheap pre-check is skipped (race): the batch condition refuses it.
      const result = await updateUserAsAdmin(env.DB, kid, { username: 'nora' });
      expect(result).toEqual({ ok: false, reason: 'USERNAME_TAKEN' });
      expect((await findUserById(env.DB, kid.id))?.username).toBe('kari');
    });

    it.each([
      ['a bad username', { username: 'k!' }, ['username']],
      ['an unknown language', { language: 'de' }, ['language']],
      ['an unknown role', { role: 'root' }, ['pin', 'role']],
      ['null values', { username: null, language: null }, ['username', 'language']],
    ])('rejects %s with 400 VALIDATION', async (_name, body, fields) => {
      const res = await patch(kid.id, body);
      expect(res.status).toBe(400);
      expect(await errorOf(res)).toEqual({ code: 'VALIDATION', details: { fields } });
    });

    it('rejects a body that is not JSON with 400 VALIDATION', async () => {
      const res = await patch(kid.id, '{nope');
      expect(res.status).toBe(400);
      expect((await errorOf(res)).code).toBe('VALIDATION');
    });

    it('promoting a learner always needs a new 6 to 8 digit admin PIN in the same save', async () => {
      for (const body of [{ role: 'admin' }, { role: 'admin', pin: '1234' }]) {
        const res = await patch(kid.id, body);
        expect(res.status).toBe(400);
        expect(await errorOf(res)).toEqual({ code: 'VALIDATION', details: { fields: ['pin'] } });
      }
      expect((await findUserById(env.DB, kid.id))?.role).toBe('learner');
      // The batch refuses it too, even if the route check were bypassed.
      expect(await updateUserAsAdmin(env.DB, kid, { role: 'admin' })).toEqual({
        ok: false,
        reason: 'CONFLICT',
      });

      const kidCookie = await signIn('kari', KID_PIN);
      const res = await patch(kid.id, { role: 'admin', pin: '135792' });
      expect(res.status).toBe(200);
      expect(((await res.json()) as UpdateUserResponse).user.role).toBe('admin');
      expect(await sessionsOf(kid.id)).toBe(0);
      expect((await get(app, '/api/me', { cookie: kidCookie })).status).toBe(401);
      expect(await loginStatus('kari', '135792')).toBe(200);
    });

    it('demoting an admin works while another admin remains', async () => {
      const other = await createTestUser('pappa', '13579246', { role: 'admin' });
      const res = await patch(other.id, { role: 'learner' });
      expect(res.status).toBe(200);
      expect(await countAdmins(env.DB)).toBe(1);
      // An admin who keeps their PIN after demotion is fine: 6 to 8 digits is a valid kid PIN.
      expect(await loginStatus('pappa', '13579246')).toBe(200);
    });

    it('demoting the last admin -> 409 LAST_ADMIN and nothing changes (not even the rest)', async () => {
      const res = await patch(admin.id, { role: 'learner', language: 'nb', username: 'mor' });
      expect(res.status).toBe(409);
      expect((await errorOf(res)).code).toBe('LAST_ADMIN');
      expect(await findUserById(env.DB, admin.id)).toMatchObject({
        username: 'mamma',
        role: 'admin',
        language: 'en',
      });
    });

    it('two admins demoting each other at the same time leave exactly one admin', async () => {
      const other = await createTestUser('pappa', '13579246', { role: 'admin' });
      const otherCookie = await signIn('pappa', '13579246');
      const [a, b] = await Promise.all([
        patch(other.id, { role: 'learner' }),
        patch(admin.id, { role: 'learner' }, otherCookie),
      ]);
      // The loser gets 409 LAST_ADMIN, or 403 if its admin was already demoted when it ran.
      const statuses = [a.status, b.status];
      expect(statuses.filter((s) => s === 200)).toHaveLength(1);
      expect(statuses.filter((s) => s !== 200)[0]).toBeOneOf([403, 409]);
      expect(await countAdmins(env.DB)).toBe(1);
    });
  });

  describe('unlock', () => {
    it('the list shows the lock; Unlock clears it and the kid can sign in again', async () => {
      expect((await listed('kari'))?.lockedUntil).toBeNull();
      await lockUser('kari');
      const until = (await listed('kari'))?.lockedUntil;
      expect(until).toBe(new Date(T0.getTime() + USERNAME_POLICY.lockMs).toISOString());
      expect(await loginStatus('kari', KID_PIN)).toBe(429);

      const res = await postJson(app, `/api/admin/users/${kid.id}/unlock`, {}, { cookie });
      expect(res.status).toBe(200);
      expect(((await res.json()) as UpdateUserResponse).user.lockedUntil).toBeNull();
      expect(await getAttempts(env.DB, 'u:kari')).toBeNull();
      expect(await loginStatus('kari', KID_PIN)).toBe(200);
      expect(logs).toContain('admin unlocked a user');
    });

    it('an expired lock is not shown', async () => {
      await lockUser('kari');
      clock.advance(USERNAME_POLICY.lockMs + 1000);
      expect((await listed('kari'))?.lockedUntil).toBeNull();
    });
  });

  describe('DELETE', () => {
    it('cascades sessions, progress and results and clears the lock', async () => {
      const kidCookie = await signIn('kari', KID_PIN);
      await saveResult(env.DB, {
        userId: kid.id,
        appId: 'tell-time',
        schemaVersion: 1,
        progress: { xp: 10, level: 1, data: {} },
        result: { score: 1 },
        xpAwarded: 10,
      });
      await lockUser('kari');

      const res = await deleteJson(app, `/api/admin/users/${kid.id}`, { cookie });
      expect(res.status).toBe(204);
      expect(await findUserByUsername(env.DB, 'kari')).toBeNull();
      expect(await sessionsOf(kid.id)).toBe(0);
      expect(await count('SELECT COUNT(*) AS n FROM app_progress WHERE user_id = ?', kid.id)).toBe(
        0,
      );
      expect(await count('SELECT COUNT(*) AS n FROM app_results WHERE user_id = ?', kid.id)).toBe(
        0,
      );
      expect(await getAttempts(env.DB, 'u:kari')).toBeNull();
      expect((await get(app, '/api/me', { cookie: kidCookie })).status).toBe(401);
      expect(await listed('kari')).toBeUndefined();
      expect(logs).toContain('admin deleted a user');
      expect(logs.join('\n')).not.toMatch(/kari/);

      const again = await deleteJson(app, `/api/admin/users/${kid.id}`, { cookie });
      expect(again.status).toBe(404);
    });

    it('deleting yourself -> 409 CANNOT_DELETE_SELF, also when another admin exists', async () => {
      await createTestUser('pappa', '13579246', { role: 'admin' });
      const res = await deleteJson(app, `/api/admin/users/${admin.id}`, { cookie });
      expect(res.status).toBe(409);
      expect((await errorOf(res)).code).toBe('CANNOT_DELETE_SELF');
      expect(await findUserById(env.DB, admin.id)).not.toBeNull();
      expect((await get(app, '/api/me', { cookie })).status).toBe(200);
    });

    it('another admin can be deleted while one remains', async () => {
      const other = await createTestUser('pappa', '13579246', { role: 'admin' });
      const res = await deleteJson(app, `/api/admin/users/${other.id}`, { cookie });
      expect(res.status).toBe(204);
      expect(await countAdmins(env.DB)).toBe(1);
    });

    it('the last admin is never deleted (batch guard), whoever asks', async () => {
      expect(await deleteUserAsAdmin(env.DB, admin, kid.id)).toEqual({
        ok: false,
        reason: 'LAST_ADMIN',
      });
      expect(await countAdmins(env.DB)).toBe(1);
    });

    it('two admins deleting each other at the same time leave exactly one admin', async () => {
      const other = await createTestUser('pappa', '13579246', { role: 'admin' });
      const results = await Promise.all([
        deleteUserAsAdmin(env.DB, other, admin.id),
        deleteUserAsAdmin(env.DB, admin, other.id),
      ]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(await countAdmins(env.DB)).toBe(1);
    });
  });
});
