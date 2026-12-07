import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AdminProgressResponse } from '../../shared/admin';
import { createApp } from '../app';
import { saveResult } from '../db/progress';
import { resetDb } from '../db/test-helpers';
import {
  createTestUser,
  get,
  postJson,
  sidCookie,
  testClock,
  type TestApp,
} from '../test/api';

/** ENH-0018: `GET /api/admin/progress`, the per-user games overview for the admin console. */

const T0 = new Date('2026-12-07T10:00:00.000Z');
const ADMIN_PIN = '246810';
const KID_PIN = '1234';
const SECRET_DATA = { trickyTimes: ['7:45'], secretMarker: 'do-not-leak' };

let app: TestApp;

async function signIn(username: string, pin: string): Promise<string> {
  const res = await postJson(app, '/api/auth/login', { username, pin });
  expect(res.status).toBe(200);
  return sidCookie(res);
}

async function errorCode(res: Response): Promise<string> {
  return ((await res.json()) as { error: { code: string } }).error.code;
}

function play(userId: number, appId: string, xp: number, level: number, at: Date) {
  return saveResult(
    env.DB,
    {
      userId,
      appId,
      schemaVersion: 1,
      progress: { xp, level, data: SECRET_DATA },
      result: { answers: [] },
      xpAwarded: xp,
    },
    at,
  );
}

beforeEach(async () => {
  await resetDb();
  app = createApp({ now: testClock(T0).now });
});

describe('GET /api/admin/progress access', () => {
  it('signed out -> 401 AUTH_REQUIRED', async () => {
    const res = await get(app, '/api/admin/progress');
    expect(res.status).toBe(401);
    expect(await errorCode(res)).toBe('AUTH_REQUIRED');
  });

  it('a learner -> 403 FORBIDDEN, without any progress in the body', async () => {
    const kid = await createTestUser('kari', KID_PIN);
    await play(kid.id, 'math', 42, 2, T0);
    const cookie = await signIn('kari', KID_PIN);
    const res = await get(app, '/api/admin/progress', { cookie });
    expect(res.status).toBe(403);
    const text = await res.text();
    expect(text).toContain('FORBIDDEN');
    expect(text).not.toContain('math');
  });
});

describe('GET /api/admin/progress as an admin', () => {
  let cookie: string;
  let adminId: number;

  beforeEach(async () => {
    adminId = (await createTestUser('mamma', ADMIN_PIN, { role: 'admin' })).id;
    cookie = await signIn('mamma', ADMIN_PIN);
  });

  it("lists every user's played games: level, XP and last played, newest first", async () => {
    const kari = await createTestUser('kari', KID_PIN);
    const ola = await createTestUser('ola', '4321');
    await play(kari.id, 'tell-time', 10, 1, new Date('2026-12-01T08:00:00.000Z'));
    await play(kari.id, 'math', 30, 2, new Date('2026-12-05T08:00:00.000Z'));
    // A later round overwrites the same row: still one entry per game.
    await play(kari.id, 'tell-time', 120, 3, new Date('2026-12-06T18:30:00.000Z'));

    const res = await get(app, '/api/admin/progress', { cookie });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const text = await res.text();
    expect(text).not.toMatch(/pbkdf2|pin_?hash|"pin"|secretMarker|trickyTimes|"data"/i);

    const body = JSON.parse(text) as AdminProgressResponse;
    expect(body).toEqual({
      users: [
        { userId: adminId, apps: [] },
        {
          userId: kari.id,
          apps: [
            {
              appId: 'tell-time',
              level: 3,
              xp: 120,
              lastPlayedAt: '2026-12-06T18:30:00.000Z',
            },
            { appId: 'math', level: 2, xp: 30, lastPlayedAt: '2026-12-05T08:00:00.000Z' },
          ],
        },
        // Has not played: listed with no games (a game never opened is never listed).
        { userId: ola.id, apps: [] },
      ],
    });
  });

  it('is read-only: POST is not a route', async () => {
    const res = await postJson(app, '/api/admin/progress', {}, { cookie });
    expect(res.status).toBe(404);
  });
});
