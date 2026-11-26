/**
 * Environment helpers for the e2e and smoke suites.
 *
 * Every spec must work against any target: local dev server, CI, staging or production.
 * The target is chosen with the BASE_URL environment variable (see docs/testing.md).
 */

/** Default target when BASE_URL is not set: the local Vite dev server. */
export const DEFAULT_BASE_URL = 'http://localhost:5173';

/**
 * The base URL under test, without a trailing slash. Without BASE_URL it is the server that
 * playwright.config.ts starts: `E2E_PORT`, else 4173 in CI (vite preview) or 5173 (vite dev).
 * The API helpers send this origin in the `Origin` header, so it must match exactly.
 */
export function baseUrl(): string {
  const explicit = process.env.BASE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  if (process.env.E2E_PORT || process.env.CI) {
    return `http://localhost:${process.env.E2E_PORT ?? 4173}`;
  }
  return DEFAULT_BASE_URL;
}

/** The origin (scheme + host + port) of the target, used for the API's Origin/CSRF check. */
export function baseOrigin(): string {
  return new URL(baseUrl()).origin;
}

/** True when the target is a local server (localhost / 127.0.0.1). */
export function isLocalTarget(): boolean {
  const { hostname } = new URL(baseUrl());
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

/**
 * True when the target is production. Specs that write data (create users, play rounds,
 * trigger rate limits) must skip themselves when this is true. Production smoke is read-only.
 *
 * Set E2E_ENV=production explicitly in the production smoke job; we also treat any
 * non-local URL without "staging" in the host as production, to fail safe.
 */
export function isProductionTarget(): boolean {
  if (process.env.E2E_ENV) return process.env.E2E_ENV === 'production';
  if (isLocalTarget()) return false;
  return !new URL(baseUrl()).hostname.includes('staging');
}

/**
 * Expected deployed version (git SHA). When set, the smoke suite asserts that
 * /api/health reports this version, which proves the deploy actually went out.
 */
export function expectedVersion(): string | undefined {
  return process.env.EXPECTED_VERSION?.trim() || undefined;
}

export interface TestCredentials {
  username: string;
  pin: string;
}

/**
 * Test account credentials, read from E2E_ADMIN_USERNAME / E2E_ADMIN_PIN and
 * E2E_LEARNER_USERNAME / E2E_LEARNER_PIN. Locally these are the seed users from
 * `npm run db:seed:local` (TASK-0005). On staging they come from CI secrets.
 * Never point these at real family accounts. Returns undefined when not configured,
 * so specs can `test.skip()` with a clear reason instead of failing.
 *
 * On a LOCAL target without the variables, the documented seed accounts of
 * `npm run db:seed:local` are used (SEED_USERS in src/worker/db/seed.ts; Playwright's webServer
 * runs the seed). Never for staging/production.
 */
export function credentials(role: 'admin' | 'learner'): TestCredentials | undefined {
  const prefix = role === 'admin' ? 'E2E_ADMIN' : 'E2E_LEARNER';
  const username = process.env[`${prefix}_USERNAME`];
  const pin = process.env[`${prefix}_PIN`];
  if (username && pin) return { username, pin };
  if (isLocalTarget()) return LOCAL_SEED_CREDENTIALS[role];
  return undefined;
}

/** Same values as SEED_USERS in src/worker/db/seed.ts (local D1 only, not secrets). */
export const LOCAL_SEED_CREDENTIALS: Readonly<Record<'admin' | 'learner', TestCredentials>> = {
  admin: { username: 'admin', pin: '123456' },
  learner: { username: 'learner', pin: '1234' },
};

/** A unique, valid username (`[a-z0-9_-]{3,20}`) for tests that create users or requests. */
export function uniqueUsername(prefix = 'e2e'): string {
  const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  return `${prefix}-${suffix}`.slice(0, 20).toLowerCase();
}
