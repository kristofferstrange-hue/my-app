import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoCounter } from '../../apps/__fixtures__/demo-counter/manifest';
import { MAX_OPEN_REPORTS, type AdminReportsResponse } from '../../shared/reports';
import { createApp } from '../app';
import { getAttempts } from '../db/loginAttempts';
import { resetDb } from '../db/test-helpers';
import {
  createTestUser,
  deleteJson,
  get,
  postJson,
  sidCookie,
  testClock,
  type TestApp,
} from '../test/api';

// ENH-0057: "Tell us" reports. POST /api/reports (signed in) and the admin list/delete.
// The test messages are made-up strings, never real kid text.

const T0 = new Date('2026-12-17T10:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const ADMIN_PIN = '246810';
const KID_PIN = '1234';

let clock: ReturnType<typeof testClock>;
let app: TestApp;
let kidId: number;
let kid: string;
let adminCookie: string;

const GOOD = {
  kind: 'bug',
  message: 'The clock hand is hidden behind Otto',
  path: '/apps/demo-counter',
  appId: 'demo-counter',
  lang: 'nb',
  version: 'abc1234',
  screenWidth: 390,
  screenHeight: 844,
  textScale: 200,
};

async function signIn(username: string, pin: string): Promise<string> {
  const res = await postJson(app, '/api/auth/login', { username, pin });
  expect(res.status).toBe(200);
  return sidCookie(res);
}

async function errorOf(res: Response): Promise<{ code: string; details?: unknown }> {
  return ((await res.json()) as { error: { code: string; details?: unknown } }).error;
}

const send = (body: unknown, cookie = kid) => postJson(app, '/api/reports', body, { cookie });

async function rows() {
  const { results } = await env.DB.prepare('SELECT * FROM feedback_reports ORDER BY id').all<
    Record<string, unknown>
  >();
  return results;
}

async function fillBox(n: number, userId = kidId) {
  const stmt = env.DB.prepare(
    `INSERT INTO feedback_reports
       (user_id, kind, message, path, app_id, lang, app_version, screen, text_scale, created_at)
     VALUES (?, 'idea', 'filler', '/', NULL, 'en', 'dev', '400x800', 100, ?)`,
  );
  await env.DB.batch(Array.from({ length: n }, () => stmt.bind(userId, T0.toISOString())));
}

beforeEach(async () => {
  await resetDb();
  await env.DB.prepare('DELETE FROM feedback_reports').run();
  clock = testClock(T0);
  app = createApp({ now: clock.now, apps: [demoCounter] });
  kidId = (await createTestUser('ola', KID_PIN)).id;
  await createTestUser('mamma', ADMIN_PIN, { role: 'admin' });
  kid = await signIn('ola', KID_PIN);
  adminCookie = await signIn('mamma', ADMIN_PIN);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/reports', () => {
  it('stores one row with the user from the session and the server time', async () => {
    const res = await send({ ...GOOD, userId: 999, user_id: 999, createdAt: '2020-01-01' });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { report: { id: number } };
    const stored = await rows();
    expect(stored).toEqual([
      {
        id: body.report.id,
        user_id: kidId,
        kind: 'bug',
        message: GOOD.message,
        path: '/apps/demo-counter',
        app_id: 'demo-counter',
        lang: 'nb',
        app_version: 'abc1234',
        screen: '390x844',
        text_scale: 200,
        created_at: T0.toISOString(),
      },
    ]);
  });

  it('accepts an idea from a page that is not a game (appId null)', async () => {
    const res = await send({ ...GOOD, kind: 'idea', path: '/rewards', appId: null });
    expect(res.status).toBe(201);
    expect((await rows())[0]).toMatchObject({ kind: 'idea', path: '/rewards', app_id: null });
  });

  it('cleans the text: trims, keeps newlines (also from \\r\\n), removes other control characters', async () => {
    const res = await send({ ...GOOD, message: '  \tLine one\r\nLine\u0000 two\u0007\u009b\n  ' });
    expect(res.status).toBe(201);
    expect((await rows())[0]!.message).toBe('Line one\nLine two');
  });

  it('accepts exactly 500 characters and refuses 501', async () => {
    expect((await send({ ...GOOD, message: 'a'.repeat(500) })).status).toBe(201);
    const res = await send({ ...GOOD, message: 'a'.repeat(501) });
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toEqual({ code: 'VALIDATION', details: { fields: ['message'] } });
  });

  it.each([
    ['kind', { kind: 'other' }],
    ['kind', { kind: undefined }],
    ['message', { message: '' }],
    ['message', { message: '   \n\t  ' }],
    ['message', { message: '\u0000\u0001' }],
    ['message', { message: 42 }],
    ['path', { path: 'apps/math' }],
    ['path', { path: '/Apps/Math' }],
    ['path', { path: '/apps/math?x=1' }],
    ['path', { path: `/${'a'.repeat(81)}` }],
    ['appId', { appId: 'not-installed' }],
    ['appId', { appId: undefined }],
    ['lang', { lang: 'de' }],
    ['version', { version: '' }],
    ['version', { version: 'a'.repeat(33) }],
    ['version', { version: 'v1 2' }],
    ['screenWidth', { screenWidth: 99 }],
    ['screenWidth', { screenWidth: 10001 }],
    ['screenWidth', { screenWidth: 390.5 }],
    ['screenHeight', { screenHeight: '844' }],
    ['textScale', { textScale: 49 }],
    ['textScale', { textScale: 401 }],
  ])('400 VALIDATION {fields: [%s]} for %j, nothing stored', async (field, patch) => {
    const res = await send({ ...GOOD, ...patch });
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toEqual({ code: 'VALIDATION', details: { fields: [field] } });
    expect(await rows()).toEqual([]);
  });

  it('accepts the bounds: path of 81 characters, version of 32, screen 100/10000, text 50/400', async () => {
    const res = await send({
      ...GOOD,
      path: `/${'a'.repeat(80)}`,
      version: 'a'.repeat(32),
      screenWidth: 100,
      screenHeight: 10000,
      textScale: 50,
    });
    expect(res.status).toBe(201);
    expect((await send({ ...GOOD, textScale: 400, version: '0.14.0+abc-1' })).status).toBe(201);
  });

  it('a body that is not JSON, or is too big, lists every field', async () => {
    const all = [
      'kind',
      'message',
      'path',
      'appId',
      'lang',
      'version',
      'screenWidth',
      'screenHeight',
      'textScale',
    ];
    const res = await send('not json');
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toEqual({ code: 'VALIDATION', details: { fields: all } });
    const big = await send({ ...GOOD, padding: 'x'.repeat(9000) });
    expect(big.status).toBe(400);
    expect(await errorOf(big)).toEqual({ code: 'VALIDATION', details: { fields: all } });
    expect(await rows()).toEqual([]);
  });

  it('error answers never echo the text back', async () => {
    const res = await send({ ...GOOD, message: 'SECRET-WORDS '.repeat(50) });
    expect(res.status).toBe(400);
    expect(await res.text()).not.toContain('SECRET-WORDS');
  });

  it('never logs the text', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    await send({ ...GOOD, message: 'PRIVATE-MARKER ok' });
    await send({ ...GOOD, message: 'PRIVATE-MARKER '.repeat(40) });
    await get(app, '/api/admin/reports', { cookie: adminCookie });
    for (const spy of spies) {
      for (const call of spy.mock.calls) expect(JSON.stringify(call)).not.toContain('PRIVATE');
    }
  });

  it('signed out: 401 AUTH_REQUIRED, nothing stored', async () => {
    const res = await postJson(app, '/api/reports', GOOD);
    expect(res.status).toBe(401);
    expect((await errorOf(res)).code).toBe('AUTH_REQUIRED');
    expect(await rows()).toEqual([]);
  });

  it('CSRF guard: a foreign Origin or a non-JSON content type is 403, nothing stored', async () => {
    const foreign = await postJson(app, '/api/reports', GOOD, {
      cookie: kid,
      origin: 'https://evil.example',
    });
    expect(foreign.status).toBe(403);
    const form = await postJson(app, '/api/reports', JSON.stringify(GOOD), {
      cookie: kid,
      contentType: 'text/plain',
    });
    expect(form.status).toBe(403);
    expect(await rows()).toEqual([]);
  });

  it('an admin can report too', async () => {
    expect((await send({ ...GOOD, path: '/admin', appId: null }, adminCookie)).status).toBe(201);
  });
});

describe('POST /api/reports: 5 per user per hour (f:<userId>)', () => {
  it('the 6th within an hour is 429 RATE_LIMITED with Retry-After, nothing stored', async () => {
    for (let i = 0; i < 5; i++) {
      clock.advance(60_000);
      expect((await send(GOOD)).status).toBe(201);
    }
    clock.advance(60_000);
    const res = await send(GOOD);
    expect(res.status).toBe(429);
    const error = await errorOf(res);
    expect(error.code).toBe('RATE_LIMITED');
    // Locked at the 5th (T0 + 5 min) for an hour; now is T0 + 6 min.
    expect(error.details).toEqual({ retryAfter: 59 * 60 });
    expect(res.headers.get('Retry-After')).toBe(String(59 * 60));
    expect(await rows()).toHaveLength(5);
    expect((await getAttempts(env.DB, `f:${kidId}`))?.count).toBe(5);
  });

  it('counts only accepted reports: refused ones do not use up the limit', async () => {
    for (let i = 0; i < 10; i++) expect((await send({ ...GOOD, kind: 'x' })).status).toBe(400);
    for (let i = 0; i < 5; i++) expect((await send(GOOD)).status).toBe(201);
    expect((await send(GOOD)).status).toBe(429);
  });

  it('is per user: another user can still report', async () => {
    for (let i = 0; i < 5; i++) expect((await send(GOOD)).status).toBe(201);
    expect((await send(GOOD)).status).toBe(429);
    expect((await send(GOOD, adminCookie)).status).toBe(201);
  });

  it('deleting the user clears f:<id>, so a new user who gets the same id is not locked', async () => {
    for (let i = 0; i < 5; i++) expect((await send(GOOD)).status).toBe(201);
    expect(
      (await deleteJson(app, `/api/admin/users/${kidId}`, { cookie: adminCookie })).status,
    ).toBe(204);
    expect(await getAttempts(env.DB, `f:${kidId}`)).toBeNull();
  });

  it('works again after the hour', async () => {
    for (let i = 0; i < 5; i++) expect((await send(GOOD)).status).toBe(201);
    clock.advance(HOUR + 1000);
    expect((await send(GOOD)).status).toBe(201);
  });
});

describe('POST /api/reports: at most 200 stored', () => {
  it('with 200 stored a new one is 429 {reason: full}, and it does not count for the user', async () => {
    await fillBox(MAX_OPEN_REPORTS);
    const res = await send(GOOD);
    expect(res.status).toBe(429);
    expect(await errorOf(res)).toEqual({
      code: 'RATE_LIMITED',
      details: { retryAfter: 3600, reason: 'full' },
    });
    expect(res.headers.get('Retry-After')).toBe('3600');
    expect(await rows()).toHaveLength(MAX_OPEN_REPORTS);
    expect(await getAttempts(env.DB, `f:${kidId}`)).toBeNull();
  });

  it('with 199 stored one more fits; "Done" frees a place again', async () => {
    await fillBox(MAX_OPEN_REPORTS - 1);
    expect((await send(GOOD)).status).toBe(201);
    expect((await send(GOOD)).status).toBe(429);
    const first = (await rows())[0]!.id as number;
    expect(
      (await deleteJson(app, `/api/admin/reports/${first}`, { cookie: adminCookie })).status,
    ).toBe(204);
    expect((await send(GOOD)).status).toBe(201);
  });
});

describe('/api/admin/reports', () => {
  it('lists every report newest first with the username', async () => {
    expect((await send({ ...GOOD, message: 'first' })).status).toBe(201);
    clock.advance(60_000);
    expect(
      (await send({ ...GOOD, message: 'second', kind: 'idea', appId: null, path: '/' })).status,
    ).toBe(201);
    const res = await get(app, '/api/admin/reports', { cookie: adminCookie });
    expect(res.status).toBe(200);
    const { reports } = (await res.json()) as AdminReportsResponse;
    expect(reports).toEqual([
      {
        id: expect.any(Number),
        username: 'ola',
        kind: 'idea',
        message: 'second',
        path: '/',
        appId: null,
        lang: 'nb',
        version: 'abc1234',
        screen: '390x844',
        textScale: 200,
        createdAt: new Date(T0.getTime() + 60_000).toISOString(),
      },
      expect.objectContaining({ username: 'ola', message: 'first', appId: 'demo-counter' }),
    ]);
  });

  it('an empty box lists nothing', async () => {
    const res = await get(app, '/api/admin/reports', { cookie: adminCookie });
    expect(await res.json()).toEqual({ reports: [] });
  });

  it('DELETE /:id ("Done") deletes one: 204, then 404', async () => {
    await send(GOOD);
    await send({ ...GOOD, message: 'keep me' });
    const [one, two] = (await rows()).map((r) => r.id as number);
    const del = () => deleteJson(app, `/api/admin/reports/${one}`, { cookie: adminCookie });
    expect((await del()).status).toBe(204);
    const again = await del();
    expect(again.status).toBe(404);
    expect((await errorOf(again)).code).toBe('NOT_FOUND');
    expect((await rows()).map((r) => r.id)).toEqual([two]);
  });

  it.each(['0', '-1', 'abc', '1.5', '01'])('DELETE /%s is 404 NOT_FOUND', async (id) => {
    const res = await deleteJson(app, `/api/admin/reports/${id}`, { cookie: adminCookie });
    expect(res.status).toBe(404);
  });

  it('a learner gets 403 FORBIDDEN for the list and for Done; nothing deleted', async () => {
    await send(GOOD);
    const id = (await rows())[0]!.id as number;
    const list = await get(app, '/api/admin/reports', { cookie: kid });
    expect(list.status).toBe(403);
    expect((await errorOf(list)).code).toBe('FORBIDDEN');
    const del = await deleteJson(app, `/api/admin/reports/${id}`, { cookie: kid });
    expect(del.status).toBe(403);
    expect(await rows()).toHaveLength(1);
  });

  it('signed out: 401 AUTH_REQUIRED', async () => {
    expect((await get(app, '/api/admin/reports')).status).toBe(401);
    expect((await deleteJson(app, '/api/admin/reports/1')).status).toBe(401);
  });

  it("deleting a kid deletes the kid's reports (ON DELETE CASCADE)", async () => {
    await send(GOOD);
    await send(GOOD, adminCookie);
    const res = await deleteJson(app, `/api/admin/users/${kidId}`, { cookie: adminCookie });
    expect(res.status).toBe(204);
    const left = await rows();
    expect(left).toHaveLength(1);
    expect(left[0]!.user_id).not.toBe(kidId);
  });
});
