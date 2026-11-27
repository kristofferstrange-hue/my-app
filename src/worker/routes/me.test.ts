import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeResponse } from '../../shared/auth';
import { createApp } from '../app';
import { resetDb } from '../db/test-helpers';
import { deleteUser, findUserByUsername } from '../db/users';
import {
  ORIGIN,
  createTestUser,
  get,
  postJson,
  sidCookie,
  testClock,
  testEnv,
  type CallOptions,
  type TestApp,
} from '../test/api';

const T0 = new Date('2026-11-27T10:00:00.000Z');
const T1 = new Date('2026-11-27T11:00:00.000Z');
const KID_PIN = '1234';

let app: TestApp;
let clock: ReturnType<typeof testClock>;

/** PATCH like the SPA: JSON content type and the deployment's own Origin. */
function patchJson(
  path: string,
  body: unknown,
  { cookie, origin = ORIGIN, contentType = 'application/json' }: CallOptions = {},
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (origin !== null) headers.origin = origin;
  if (contentType !== null) headers['content-type'] = contentType;
  if (cookie) headers.cookie = cookie;
  return Promise.resolve(
    app.request(
      `${ORIGIN}${path}`,
      { method: 'PATCH', headers, body: typeof body === 'string' ? body : JSON.stringify(body) },
      testEnv(),
    ),
  );
}

async function signIn(username: string, pin: string): Promise<string> {
  const res = await postJson(app, '/api/auth/login', { username, pin });
  expect(res.status).toBe(200);
  return sidCookie(res);
}

async function errorOf(res: Response) {
  return ((await res.json()) as { error: { code: string; details?: unknown } }).error;
}

beforeEach(async () => {
  await resetDb();
  clock = testClock(T0);
  app = createApp({ now: clock.now });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PATCH /api/me (ENH-0005)', () => {
  it('stores the language and answers with the updated user', async () => {
    const kid = await createTestUser('ola', KID_PIN, { language: 'en' });
    const cookie = await signIn('ola', KID_PIN);
    clock.set(T1);

    const res = await patchJson('/api/me', { language: 'nb' }, { cookie });

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = (await res.json()) as MeResponse;
    expect(body).toEqual({
      user: {
        id: kid.id,
        username: 'ola',
        role: 'learner',
        language: 'nb',
        createdAt: kid.createdAt,
      },
    });
    const stored = await findUserByUsername(env.DB, 'ola');
    expect(stored?.language).toBe('nb');
    expect(stored?.updatedAt).toBe(T1.toISOString());

    // The next GET /api/me (another browser, a reload) sees the stored language.
    const me = await get(app, '/api/me', { cookie });
    expect(((await me.json()) as MeResponse).user.language).toBe('nb');
  });

  it('can switch back, and the same language again is a 200 without a write', async () => {
    await createTestUser('ola', KID_PIN, { language: 'nb' });
    const cookie = await signIn('ola', KID_PIN);
    const before = await findUserByUsername(env.DB, 'ola');
    clock.set(T1);

    const same = await patchJson('/api/me', { language: 'nb' }, { cookie });
    expect(same.status).toBe(200);
    expect(((await same.json()) as MeResponse).user.language).toBe('nb');
    expect((await findUserByUsername(env.DB, 'ola'))?.updatedAt).toBe(before?.updatedAt);

    const back = await patchJson('/api/me', { language: 'en' }, { cookie });
    expect(back.status).toBe(200);
    expect((await findUserByUsername(env.DB, 'ola'))?.language).toBe('en');
  });

  it('only changes the signed-in user', async () => {
    await createTestUser('ola', KID_PIN, { language: 'en' });
    await createTestUser('kari', KID_PIN, { language: 'en' });
    const cookie = await signIn('ola', KID_PIN);

    await patchJson('/api/me', { language: 'nb' }, { cookie });

    expect((await findUserByUsername(env.DB, 'kari'))?.language).toBe('en');
  });

  it.each([
    ['an unsupported language', { language: 'de' }],
    ['a browser tag', { language: 'nb-NO' }],
    ['a non-string', { language: 7 }],
    ['no language', {}],
    ['an array body', ['nb']],
  ])('%s -> 400 VALIDATION {fields: [language]}, nothing stored', async (_name, body) => {
    await createTestUser('ola', KID_PIN, { language: 'en' });
    const cookie = await signIn('ola', KID_PIN);

    const res = await patchJson('/api/me', body, { cookie });

    expect(res.status).toBe(400);
    expect(await errorOf(res)).toEqual({ code: 'VALIDATION', details: { fields: ['language'] } });
    expect((await findUserByUsername(env.DB, 'ola'))?.language).toBe('en');
  });

  it('a body that is not JSON -> 400 VALIDATION', async () => {
    await createTestUser('ola', KID_PIN);
    const cookie = await signIn('ola', KID_PIN);

    const res = await patchJson('/api/me', '{language: nb', { cookie });

    expect(res.status).toBe(400);
    expect(await errorOf(res)).toEqual({ code: 'VALIDATION', details: { fields: ['language'] } });
  });

  it('ignores role, username and pin: a learner cannot promote or rename themselves', async () => {
    const kid = await createTestUser('ola', KID_PIN, { language: 'en' });
    const cookie = await signIn('ola', KID_PIN);

    const res = await patchJson(
      '/api/me',
      { language: 'nb', role: 'admin', username: 'boss', pin: '0000', id: 99 },
      { cookie },
    );

    expect(res.status).toBe(200);
    expect(((await res.json()) as MeResponse).user).toMatchObject({
      id: kid.id,
      username: 'ola',
      role: 'learner',
      language: 'nb',
    });
    const stored = await findUserByUsername(env.DB, 'ola');
    expect(stored).toMatchObject({ role: 'learner', pinHash: kid.pinHash, language: 'nb' });
    expect(await findUserByUsername(env.DB, 'boss')).toBeNull();
  });

  it('never returns the PIN hash', async () => {
    await createTestUser('ola', KID_PIN);
    const cookie = await signIn('ola', KID_PIN);

    const text = await (await patchJson('/api/me', { language: 'nb' }, { cookie })).text();

    expect(text).not.toMatch(/pbkdf2|pin_?hash|pinHash/i);
  });

  it('signed out -> 401 AUTH_REQUIRED', async () => {
    const res = await patchJson('/api/me', { language: 'nb' });
    expect(res.status).toBe(401);
    expect((await errorOf(res)).code).toBe('AUTH_REQUIRED');
  });

  it('a user deleted after sign-in -> 401 AUTH_REQUIRED', async () => {
    const kid = await createTestUser('ola', KID_PIN);
    const cookie = await signIn('ola', KID_PIN);
    await deleteUser(env.DB, kid.id);

    const res = await patchJson('/api/me', { language: 'nb' }, { cookie });

    expect(res.status).toBe(401);
    expect((await errorOf(res)).code).toBe('AUTH_REQUIRED');
  });

  it.each([
    ['another Origin', { origin: 'https://evil.example' }],
    ['no Origin', { origin: null }],
    ['a form content type', { contentType: 'application/x-www-form-urlencoded' }],
  ] as const)('CSRF guard: %s -> 403 FORBIDDEN, nothing stored', async (_name, options) => {
    await createTestUser('ola', KID_PIN, { language: 'en' });
    const cookie = await signIn('ola', KID_PIN);

    const res = await patchJson('/api/me', { language: 'nb' }, { cookie, ...options });

    expect(res.status).toBe(403);
    expect((await errorOf(res)).code).toBe('FORBIDDEN');
    expect((await findUserByUsername(env.DB, 'ola'))?.language).toBe('en');
  });

  it('the next sign-in answers with the stored language', async () => {
    await createTestUser('ola', KID_PIN, { language: 'en' });
    const cookie = await signIn('ola', KID_PIN);
    await patchJson('/api/me', { language: 'nb' }, { cookie });

    const login = await postJson(app, '/api/auth/login', { username: 'ola', pin: KID_PIN });

    expect(((await login.json()) as MeResponse).user.language).toBe('nb');
  });
});
