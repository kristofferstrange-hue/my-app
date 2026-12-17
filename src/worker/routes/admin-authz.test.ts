import { env } from 'cloudflare:workers';
import { Hono } from 'hono';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { createAccountRequest } from '../db/accountRequests';
import { insertReport } from '../db/reports';
import { FAKE_PIN_HASH, resetDb } from '../db/test-helpers';
import { ORIGIN, createTestUser, postJson, sidCookie, testClock, testEnv } from '../test/api';

/**
 * TASK-0035: the admin authorization matrix, driven by the app's real route list. Every route
 * registered under `/api/admin/` (Hono `app.routes`, not a hand-written list) must refuse:
 *
 * - signed out              -> `401 AUTH_REQUIRED`
 * - a signed-in learner     -> `403 FORBIDDEN`
 * - writes from a foreign `Origin`, even by an admin -> `403 FORBIDDEN` (CSRF guard)
 *
 * and nothing in D1 may change. Path params (`:id`) are filled with ids that exist (a user, an
 * account request for `/requests/:id`, or a "Tell us" report for `/reports/:id`), so a missing guard would act on a real row instead of
 * answering 404. A new admin route is covered automatically. The hand-written cases in
 * admin.test.ts, admin-progress.test.ts and account-requests.test.ts stay as they are.
 */

const T0 = new Date('2026-12-17T10:00:00.000Z');
const ADMIN_PIN = '246810';
const KID_PIN = '1234';
const FOREIGN_ORIGIN = 'https://evil.example';
/** A body that would succeed on the write routes (create, edit), if a guard were missing. */
const WRITE_BODY = { username: 'mallory', pin: '13579', role: 'admin', language: 'en' };

interface RouteEntry {
  method: string;
  path: string;
}

/** The real app or a test-only Hono app: anything that answers `request(url, init, env)`. */
interface AnyApp {
  request(url: string, init: RequestInit, env: Env): Response | Promise<Response>;
}

interface Ids {
  userId: number;
  requestId: number;
  /** ENH-0057: a stored "Tell us" report, for `/api/admin/reports/:id`. */
  reportId: number;
}

/** Every method + path under `/api/admin/` that a handler answers (middleware `ALL` left out). */
function adminRoutes(app: { routes: readonly { method: string; path: string }[] }): RouteEntry[] {
  const seen = new Map<string, RouteEntry>();
  for (const r of app.routes) {
    if (r.method === 'ALL' || !r.path.startsWith('/api/admin/') || r.path.endsWith('*')) continue;
    seen.set(`${r.method} ${r.path}`, { method: r.method, path: r.path });
  }
  return [...seen.values()].sort((a, b) =>
    `${a.path} ${a.method}`.localeCompare(`${b.path} ${b.method}`),
  );
}

/**
 * The path with every `:param` filled with a real id: a request id after `/requests/`, a report
 * id after `/reports/`, otherwise a user id.
 */
function fillParams(path: string, ids: Ids): string {
  return path.replace(/\/([^/]+)\/:(\w+)(\{[^}]*\})?/g, (_m, before: string) => {
    if (before === 'requests') return `/${before}/${ids.requestId}`;
    if (before === 'reports') return `/${before}/${ids.reportId}`;
    return `/${before}/${ids.userId}`;
  });
}

const isWrite = (method: string) => !['GET', 'HEAD', 'OPTIONS'].includes(method);

/** Every row of every table, as sorted JSON lines, to prove a refused call wrote nothing. */
async function snapshot(): Promise<Record<string, string[]>> {
  const { results } = await env.DB.prepare(
    `SELECT name FROM sqlite_master
     WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'
       AND name != 'd1_migrations'
     ORDER BY name`,
  ).all<{ name: string }>();
  const out: Record<string, string[]> = {};
  for (const { name } of results) {
    const rows = await env.DB.prepare(`SELECT * FROM "${name}"`).all();
    out[name] = rows.results.map((r) => JSON.stringify(r)).sort();
  }
  return out;
}

async function call(
  app: AnyApp,
  route: RouteEntry,
  path: string,
  { cookie, origin = ORIGIN }: { cookie?: string; origin?: string },
): Promise<Response> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (cookie) headers.cookie = cookie;
  const init: RequestInit = { method: route.method, headers };
  if (isWrite(route.method)) {
    headers.origin = origin;
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(route.method === 'DELETE' ? {} : WRITE_BODY);
  }
  return app.request(`${ORIGIN}${path}`, init, testEnv());
}

async function codeOf(res: Response): Promise<string | undefined> {
  try {
    return ((await res.json()) as { error?: { code?: string } }).error?.code;
  } catch {
    return undefined;
  }
}

/**
 * Runs the matrix for one route. Returns what went wrong, each message naming the route; an
 * empty list means the route refused every caller and changed nothing.
 */
async function authzProblems(
  app: AnyApp,
  route: RouteEntry,
  ids: Ids,
  cookies: { admin: string; learner: string },
): Promise<string[]> {
  const name = `${route.method} ${route.path}`;
  const path = fillParams(route.path, ids);
  const cases: { who: string; cookie?: string; origin?: string; status: number; code: string }[] = [
    { who: 'signed out', status: 401, code: 'AUTH_REQUIRED' },
    { who: 'learner', cookie: cookies.learner, status: 403, code: 'FORBIDDEN' },
  ];
  if (isWrite(route.method)) {
    cases.push(
      {
        who: 'learner, foreign Origin',
        cookie: cookies.learner,
        origin: FOREIGN_ORIGIN,
        status: 403,
        code: 'FORBIDDEN',
      },
      {
        who: 'admin, foreign Origin',
        cookie: cookies.admin,
        origin: FOREIGN_ORIGIN,
        status: 403,
        code: 'FORBIDDEN',
      },
    );
  }
  const problems: string[] = [];
  for (const c of cases) {
    const before = await snapshot();
    const res = await call(app, route, path, c);
    const code = await codeOf(res);
    if (res.status !== c.status || code !== c.code) {
      problems.push(
        `${name} (${path}), ${c.who}: answered ${res.status} ${code ?? '-'}, expected ${c.status} ${c.code}`,
      );
    }
    const after = await snapshot();
    for (const table of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (JSON.stringify(before[table]) !== JSON.stringify(after[table])) {
        problems.push(`${name} (${path}), ${c.who}: changed table ${table}`);
      }
    }
  }
  return problems;
}

describe('admin authz matrix (TASK-0035): every /api/admin route, from app.routes', () => {
  const app = createApp({ now: testClock(T0).now });
  const routes = adminRoutes(app);
  let ids: Ids;
  let cookies: { admin: string; learner: string };

  beforeAll(async () => {
    await resetDb();
    await createTestUser('ada', ADMIN_PIN, { role: 'admin' });
    const kid = await createTestUser('ola', KID_PIN);
    const request = await createAccountRequest(env.DB, {
      username: 'per',
      pinHash: FAKE_PIN_HASH,
    });
    // ENH-0057: a stored report, so a missing guard on "Done" would delete a real row.
    const reportId = await insertReport(
      env.DB,
      kid.id,
      {
        kind: 'bug',
        message: 'matrix fixture',
        path: '/',
        appId: null,
        lang: 'en',
        version: 'test',
        screenWidth: 390,
        screenHeight: 844,
        textScale: 100,
      },
      T0,
      200,
    );
    ids = { userId: kid.id, requestId: request.id, reportId: reportId! };
    const signIn = async (username: string, pin: string) =>
      sidCookie(await postJson(app, '/api/auth/login', { username, pin }));
    cookies = { admin: await signIn('ada', ADMIN_PIN), learner: await signIn('ola', KID_PIN) };
  });

  it('finds the admin routes in the app (reads and writes, with path params)', () => {
    // A floor, not the list: if enumeration broke, the matrix below would pass with nothing.
    expect(routes.length).toBeGreaterThanOrEqual(9);
    expect(routes).toContainEqual({ method: 'GET', path: '/api/admin/users' });
    // ENH-0057's report routes (own sub-app mounted before `/api/admin`).
    expect(routes).toContainEqual({ method: 'GET', path: '/api/admin/reports' });
    expect(routes).toContainEqual({ method: 'DELETE', path: '/api/admin/reports/:id' });
    expect(routes.some((r) => isWrite(r.method))).toBe(true);
    expect(routes.some((r) => r.path.includes('/:'))).toBe(true);
  });

  it('fills path params with ids that exist, so a missing guard could not hide behind a 404', () => {
    expect(fillParams('/api/admin/users/:id', ids)).toBe(`/api/admin/users/${ids.userId}`);
    expect(fillParams('/api/admin/users/:id/unlock', ids)).toBe(
      `/api/admin/users/${ids.userId}/unlock`,
    );
    expect(fillParams('/api/admin/requests/:id/approve', ids)).toBe(
      `/api/admin/requests/${ids.requestId}/approve`,
    );
    expect(fillParams('/api/admin/reports/:id', ids)).toBe(`/api/admin/reports/${ids.reportId}`);
  });

  it.each(routes.map((r) => [`${r.method} ${r.path}`, r] as const))(
    '%s refuses strangers, learners and foreign origins, and changes nothing',
    async (_name, route) => {
      expect(await authzProblems(app, route, ids, cookies)).toEqual([]);
    },
  );

  it('the admin itself is not refused (the matrix is not passing because every call fails)', async () => {
    const res = await call(app, { method: 'GET', path: '/api/admin/users' }, '/api/admin/users', {
      cookie: cookies.admin,
    });
    expect(res.status).toBe(200);
  });

  it('a route without the guard fails the matrix, with the route named', async () => {
    const leaky = new Hono();
    leaky.get('/api/admin/leak', (c) => c.json({ ok: true }));
    leaky.post('/api/admin/leak/:id', async (c) => {
      await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(c.req.param('id')).run();
      return c.json({ ok: true });
    });
    const [get, post] = adminRoutes(leaky);
    expect([get, post]).toEqual([
      { method: 'GET', path: '/api/admin/leak' },
      { method: 'POST', path: '/api/admin/leak/:id' },
    ]);
    const getProblems = await authzProblems(leaky, get!, ids, cookies);
    expect(getProblems).toContain(
      'GET /api/admin/leak (/api/admin/leak), learner: answered 200 -, expected 403 FORBIDDEN',
    );
    const postProblems = await authzProblems(leaky, post!, ids, cookies);
    expect(postProblems).toContain(
      `POST /api/admin/leak/:id (/api/admin/leak/${ids.userId}), signed out: changed table users`,
    );
  });
});
