import type { Context } from 'hono';
import {
  type AttemptPolicy,
  clearAttempts,
  getAttempts,
  lockedUntil,
  recordFailure,
} from '../db/loginAttempts';
import { apiError } from '../http/errors';

/**
 * Rate limiting on D1 counters (ADR-0001, ENH-0003). The counters live in `login_attempts`
 * (src/worker/db/loginAttempts.ts); this module decides the keys and limits and builds the 429.
 *
 * Keys (never a raw IP): `u:<username>` per username, `d:<username>` daily per username
 * (BUG-0038), `c:<hmac(ip+date)>` per client, `s:<client>` setup codes (TASK-0013),
 * `r:<client>` account requests (ENH-0006), `q:<client>` "username taken" answers on account
 * requests (BUG-0038), `f:<userId>` "Tell us" reports (ENH-0057), `p:<userId>` saved game
 * results (ENH-0024). There is deliberately no
 * global key: one person could then pause a public form for every kid (tech-lead review of
 * BUG-0038).
 *
 * Reuse for other endpoints: `clientKey(...)` for the client part, then
 * `lockedUntilAny` BEFORE doing the expensive or sensitive work, `recordFailures` when it
 * fails, `rateLimited(c, until, now)` for the response.
 */

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** 5 wrong PINs within 15 minutes lock that username for 15 minutes. */
export const USERNAME_POLICY: AttemptPolicy = {
  limit: 5,
  windowMs: 15 * MINUTE,
  lockMs: 15 * MINUTE,
};

/**
 * BUG-0038: on top of USERNAME_POLICY, 10 wrong PINs for one username within 24 h lock it for
 * 24 h (`d:<username>`). Slow guessing across 15-minute windows then gets ~10 tries a day instead
 * of ~480. A correct sign-in and the parent's Unlock clear it.
 */
export const DAILY_USERNAME_POLICY: AttemptPolicy = {
  limit: 10,
  windowMs: DAY,
  lockMs: DAY,
};

/** 20 failed sign-ins from one client within 15 minutes (any usernames) lock that client. */
export const CLIENT_POLICY: AttemptPolicy = {
  limit: 20,
  windowMs: 15 * MINUTE,
  lockMs: 15 * MINUTE,
};

/** 5 wrong setup codes from one client within 15 minutes lock `/api/setup` for it (TASK-0013). */
export const SETUP_POLICY: AttemptPolicy = {
  limit: 5,
  windowMs: 15 * MINUTE,
  lockMs: 15 * MINUTE,
};

/**
 * Account requests (ENH-0006): every ACCEPTED request counts one hit on `r:<client>`. The 3rd
 * within an hour locks the key for an hour, so the 4th gets `429 RATE_LIMITED`.
 */
export const REQUEST_POLICY: AttemptPolicy = {
  limit: 3,
  windowMs: 60 * MINUTE,
  lockMs: 60 * MINUTE,
};

/**
 * BUG-0038: every `409 USERNAME_TAKEN` answer on `POST /api/auth/requests` counts one hit on
 * `q:<client>`; the 10th within an hour locks it for an hour. This limits listing which
 * usernames exist. No global counter on purpose (tech-lead, BUG-0038 review): one person with a few
 * IPs could otherwise pause the form for every kid, and a known name buys little because login
 * answers the same for unknown names and `d:<username>` caps guesses at 10 a day.
 */
export const PROBE_CLIENT_POLICY: AttemptPolicy = {
  limit: 10,
  windowMs: 60 * MINUTE,
  lockMs: 60 * MINUTE,
};

/**
 * "Tell us" reports (ENH-0057): every ACCEPTED report counts one hit on `f:<userId>`. The 5th
 * within an hour locks the key for an hour, so the 6th gets `429 RATE_LIMITED`. Per signed-in
 * user, not per client: only signed-in users can report.
 */
export const REPORT_POLICY: AttemptPolicy = {
  limit: 5,
  windowMs: 60 * MINUTE,
  lockMs: 60 * MINUTE,
};

/**
 * Game results (ENH-0024): every round SAVED by `POST /api/apps/:appId/results` counts one hit on
 * `p:<userId>`. The 60th within a minute locks the key for a minute, so the 61st gets
 * `429 RATE_LIMITED`. A BUG-0044 replay (same `Idempotency-Key`) writes nothing and never counts.
 *
 * Why 60: every round is 10 answers and an answer under MIN_PLAUSIBLE_MS (300 ms) never counts,
 * so the fastest real round is about 3 s of tapping plus the result screen: under 20 rounds a
 * minute even for a superhuman kid. 60 leaves 3x headroom, and a looping or forged client still
 * stays far below the free D1 write budget (each round is ~4 writes).
 */
export const RESULT_POLICY: AttemptPolicy = {
  limit: 60,
  windowMs: MINUTE,
  lockMs: MINUTE,
};

/** ENH-0024: the per-user key for saved game results. Cleared in `deleteUserAsAdmin`. */
export function resultKey(userId: number): string {
  return `p:${userId}`;
}

/** ENH-0057: the per-user key for "Tell us" reports. */
export function reportKey(userId: number): string {
  return `f:${userId}`;
}

export function usernameKey(username: string): string {
  return `u:${username.toLowerCase()}`;
}

/** BUG-0038: daily per-username key. Keep in sync with `dailyLockKey` in db/adminUsers.ts. */
export function dailyUsernameKey(username: string): string {
  return `d:${username.toLowerCase()}`;
}

/**
 * The client's IP as Cloudflare reports it. Cloudflare sets `CF-Connecting-IP` on every request
 * through its edge (a client cannot forge it there). Without it (some local setups) all
 * requests share one client bucket.
 */
export function clientIp(c: Context): string {
  return c.req.header('cf-connecting-ip')?.trim() || 'unknown';
}

/**
 * Client part of a key: lowercase hex HMAC-SHA256(PIN_PEPPER, `<ip>|<YYYY-MM-DD UTC>`).
 * Rotates daily and cannot be turned back into an IP without the pepper.
 */
export async function clientHash(pepper: string, ip: string, now: Date): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(pepper),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const day = now.toISOString().slice(0, 10);
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(`${ip}|${day}`));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** `<prefix>:<hmac(ip+date)>`, e.g. `c:` for sign-in, `s:` for setup codes. */
export async function clientKey(
  prefix: 'c' | 's' | 'r' | 'q',
  pepper: string,
  ip: string,
  now: Date,
): Promise<string> {
  return `${prefix}:${await clientHash(pepper, ip, now)}`;
}

/** The latest lock end among `keys` at `now`, or null when none of them is locked. */
export async function lockedUntilAny(
  db: D1Database,
  keys: readonly string[],
  now: Date,
): Promise<Date | null> {
  const states = await Promise.all(keys.map((key) => getAttempts(db, key)));
  let latest: Date | null = null;
  for (const state of states) {
    const until = lockedUntil(state, now);
    if (until && (!latest || until > latest)) latest = until;
  }
  return latest;
}

/** Records one failure for each `[key, policy]` (each an atomic UPSERT, stale rows purged). */
export async function recordFailures(
  db: D1Database,
  entries: readonly (readonly [string, AttemptPolicy])[],
  now: Date,
): Promise<void> {
  await Promise.all(entries.map(([key, policy]) => recordFailure(db, key, policy, now)));
}

export { clearAttempts };

/** Whole seconds until `until` (at least 1). */
export function retryAfterSeconds(until: Date, now: Date): number {
  return Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 1000));
}

/** `429 RATE_LIMITED` with `details.retryAfter` (seconds) and a `Retry-After` header. */
export function rateLimited(c: Context, until: Date, now: Date): Response {
  const retryAfter = retryAfterSeconds(until, now);
  c.header('Retry-After', String(retryAfter));
  return apiError(c, 429, 'RATE_LIMITED', { retryAfter });
}
