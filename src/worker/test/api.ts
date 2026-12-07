// Test-only helpers for API integration tests (Vitest "worker" project).
import { env } from 'cloudflare:workers';
import { createApp } from '../app';
import { hashPin } from '../auth/pin';
import { createUser, type User } from '../db/users';
import type { Language, Role } from '../db/common';

export const ORIGIN = 'https://skillquest.example';
export const TEST_PEPPER = 'test-pepper-for-integration-tests';
/** Low, so the suite stays fast. Rehash tests use other values on purpose. */
export const TEST_ITERATIONS = 1000;

/** Bindings with a known pepper and iteration count, whatever .dev.vars says. */
export function testEnv(overrides: Partial<Record<keyof Env, unknown>> = {}): Env {
  return {
    ...env,
    PIN_PEPPER: TEST_PEPPER,
    PBKDF2_ITERATIONS: String(TEST_ITERATIONS),
    ...overrides,
  } as unknown as Env;
}

/** A mutable clock for `createApp({ now })`. */
export function testClock(start: Date) {
  let current = start;
  return {
    now: () => current,
    set(date: Date) {
      current = date;
    },
    advance(ms: number) {
      current = new Date(current.getTime() + ms);
    },
  };
}

export type TestApp = ReturnType<typeof createApp>;

export interface CallOptions {
  cookie?: string;
  origin?: string | null;
  contentType?: string | null;
  headers?: Record<string, string>;
  bindings?: Env;
}

/** POST JSON like the SPA does: JSON content type and the deployment's own Origin. */
export function postJson(
  app: TestApp,
  path: string,
  body: unknown,
  options: CallOptions = {},
): Promise<Response> {
  return sendJson(app, 'POST', path, body, options);
}

/** PATCH JSON like the SPA does. */
export function patchJson(
  app: TestApp,
  path: string,
  body: unknown,
  options: CallOptions = {},
): Promise<Response> {
  return sendJson(app, 'PATCH', path, body, options);
}

/** DELETE like the SPA does (it always sends a JSON body, `{}`). */
export function deleteJson(app: TestApp, path: string, options: CallOptions = {}) {
  return sendJson(app, 'DELETE', path, {}, options);
}

/** A state-changing request with a JSON body, the SPA's content type and Origin. */
export function sendJson(
  app: TestApp,
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body: unknown,
  {
    cookie,
    origin = ORIGIN,
    contentType = 'application/json',
    headers = {},
    bindings = testEnv(),
  }: CallOptions = {},
): Promise<Response> {
  const h: Record<string, string> = { ...headers };
  if (origin !== null) h.origin = origin;
  if (contentType !== null) h['content-type'] = contentType;
  if (cookie) h.cookie = cookie;
  return Promise.resolve(
    app.request(
      `${ORIGIN}${path}`,
      { method, headers: h, body: typeof body === 'string' ? body : JSON.stringify(body) },
      bindings,
    ),
  );
}

export function get(
  app: TestApp,
  path: string,
  { cookie, headers = {}, bindings = testEnv() }: CallOptions = {},
): Promise<Response> {
  const h: Record<string, string> = { ...headers };
  if (cookie) h.cookie = cookie;
  return Promise.resolve(app.request(`${ORIGIN}${path}`, { headers: h }, bindings));
}

/** Every Set-Cookie header of a response. */
export function setCookies(res: Response): string[] {
  return res.headers.getSetCookie();
}

/** `sid=<token>` from the response's Set-Cookie, ready to send back as a Cookie header. */
export function sidCookie(res: Response): string {
  const sid = setCookies(res).find((c) => c.startsWith('sid=') && !c.startsWith('sid=;'));
  if (!sid) throw new Error('no sid cookie set');
  return sid.split(';')[0] as string;
}

export async function createTestUser(
  username: string,
  pin: string,
  {
    role = 'learner',
    language = 'en',
    iterations = TEST_ITERATIONS,
  }: { role?: Role; language?: Language; iterations?: number } = {},
): Promise<User> {
  return createUser(env.DB, {
    username,
    pinHash: await hashPin(pin, TEST_PEPPER, iterations),
    role,
    language,
  });
}
