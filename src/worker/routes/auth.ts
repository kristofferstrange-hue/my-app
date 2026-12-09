import { Hono } from 'hono';
import { validateLogin, type MeResponse } from '../../shared/auth';
import { dummyVerify, hashPin, pinIterations, verifyPin } from '../auth/pin';
import {
  CLIENT_POLICY,
  DAILY_USERNAME_POLICY,
  PROBE_CLIENT_POLICY,
  PROBE_GLOBAL_KEY,
  PROBE_GLOBAL_POLICY,
  REQUEST_POLICY,
  USERNAME_POLICY,
  clearAttempts,
  clientIp,
  clientKey,
  dailyUsernameKey,
  lockedUntilAny,
  rateLimited,
  recordFailures,
  usernameKey,
} from '../auth/rate-limit';
import {
  clearSessionCookie,
  hashSessionToken,
  newSessionToken,
  sessionExpiry,
  setSessionCookie,
} from '../auth/session';
import {
  MAX_PENDING_REQUESTS,
  REQUEST_MAX_AGE_MS,
  validateAccountRequest,
} from '../../shared/requests';
import {
  countAccountRequests,
  createAccountRequest,
  purgeAccountRequestsBefore,
} from '../db/accountRequests';
import { UsernameTakenError } from '../db/common';
import { getEquipped } from '../db/rewards';
import { createSession, deleteSession } from '../db/sessions';
import { findUserByUsername, isUsernameTaken, rehashUserPin, toPublicUser } from '../db/users';
import { apiError } from '../http/errors';
import type { AppEnv } from '../types';

/**
 * `POST /api/auth/login` and `POST /api/auth/logout` (ENH-0002, ADR-0001).
 * The CSRF guard (JSON + same Origin) and the session loader run before these routes.
 */
export const auth = new Hono<AppEnv>();

auth.post('/login', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return apiError(c, 400, 'VALIDATION', { fields: ['username', 'pin'] });
  }
  const input = validateLogin(body);
  if (!input.ok) return apiError(c, 400, 'VALIDATION', { fields: input.fields });

  // Fail closed: without the pepper no PIN can be checked or stored safely.
  const pepper = c.env.PIN_PEPPER;
  if (!pepper) {
    console.error('login: PIN_PEPPER is not set; refusing to check PINs');
    return apiError(c, 500, 'INTERNAL');
  }

  const now = c.var.now();
  const iterations = pinIterations(c.env);
  const { username, pin } = input.value;

  // ENH-0003: check all locks BEFORE any PIN work, so a locked caller costs no PBKDF2 CPU.
  // The keys depend only on the typed username, so a locked unknown username gets exactly the
  // same 429 as a locked real one. BUG-0038 adds the daily `d:<username>` cap.
  const userKey = usernameKey(username);
  const dayKey = dailyUsernameKey(username);
  const cKey = await clientKey('c', pepper, clientIp(c), now);
  const locked = await lockedUntilAny(c.env.DB, [userKey, dayKey, cKey], now);
  if (locked) return rateLimited(c, locked, now);

  const user = await findUserByUsername(c.env.DB, username);
  // Unknown username: the same PBKDF2 work and the same answer as a wrong PIN.
  const result = user
    ? await verifyPin(pin, pepper, user.pinHash, iterations)
    : { ok: await dummyVerify(pin, pepper, iterations), needsRehash: false };
  if (!user || !result.ok) {
    await recordFailures(
      c.env.DB,
      [
        [userKey, USERNAME_POLICY],
        [dayKey, DAILY_USERNAME_POLICY],
        [cKey, CLIENT_POLICY],
      ],
      now,
    );
    return apiError(c, 401, 'AUTH_INVALID');
  }

  // Success forgets the username's failures (15-minute and daily). Never the client key:
  // otherwise an attacker could reset their client limit by signing in to their own account
  // between guesses.
  await Promise.all([clearAttempts(c.env.DB, userKey), clearAttempts(c.env.DB, dayKey)]);

  if (result.needsRehash) {
    await rehashUserPin(
      c.env.DB,
      user.id,
      user.pinHash,
      await hashPin(pin, pepper, iterations),
      now,
    );
  }

  // Signing in again replaces the session this browser already had.
  const previous = c.var.sessionTokenHash;
  if (previous) await deleteSession(c.env.DB, previous);

  const token = newSessionToken();
  await createSession(
    c.env.DB,
    { tokenHash: await hashSessionToken(token), userId: user.id, expiresAt: sessionExpiry(now) },
    now,
  );
  setSessionCookie(c, token);
  // ENH-0040: the chosen Otto outfit, so Otto wears it right after signing in.
  return c.json<MeResponse>({
    user: toPublicUser(user),
    equipped: await getEquipped(c.env.DB, user.id),
  });
});

/**
 * `POST /api/auth/requests` (ENH-0006): a kid without an account asks for one. Public, no
 * session; the CSRF guard (JSON + same Origin) runs before it. Body `{username, pin, language}`.
 *
 * Order matters: validate; `r:<client>`, `q:<client>` and `q:all` lock check BEFORE any
 * username lookup or hashing; purge requests older than 30 days; `409 REQUESTS_FULL` at 20
 * pending; cheap `409 USERNAME_TAKEN` check; hash; the conditional insert (authoritative for
 * "taken"); then one hit on `r:<client>` (3 per hour). Every `USERNAME_TAKEN` answer counts one
 * hit on `q:<client>` (10 per hour) and `q:all` (100 per 24 h) so nobody can list which
 * usernames exist (BUG-0038).
 * Answers `201 {}` without any data. A request can never sign in: login only reads `users`.
 * Logs only "account request received": never the name, PIN, hash or IP.
 */
auth.post('/requests', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return apiError(c, 400, 'VALIDATION', { fields: ['username', 'pin', 'language'] });
  }
  const input = validateAccountRequest(body);
  if (!input.ok) return apiError(c, 400, 'VALIDATION', { fields: input.fields });

  const pepper = c.env.PIN_PEPPER;
  if (!pepper) {
    console.error('requests: PIN_PEPPER is not set; refusing to store PINs');
    return apiError(c, 500, 'INTERNAL');
  }

  const db = c.env.DB;
  const now = c.var.now();
  const ip = clientIp(c);
  const rKey = await clientKey('r', pepper, ip, now);
  const qKey = await clientKey('q', pepper, ip, now);
  const locked = await lockedUntilAny(db, [rKey, qKey, PROBE_GLOBAL_KEY], now);
  if (locked) return rateLimited(c, locked, now);

  // BUG-0038: every "taken" answer is a probe hit, whichever check found it.
  const taken = async () => {
    await recordFailures(
      db,
      [
        [qKey, PROBE_CLIENT_POLICY],
        [PROBE_GLOBAL_KEY, PROBE_GLOBAL_POLICY],
      ],
      now,
    );
    return apiError(c, 409, 'USERNAME_TAKEN');
  };

  await purgeAccountRequestsBefore(db, new Date(now.getTime() - REQUEST_MAX_AGE_MS));
  if ((await countAccountRequests(db)) >= MAX_PENDING_REQUESTS) {
    return apiError(c, 409, 'REQUESTS_FULL');
  }

  const { username, pin, language } = input.value;
  // Cheap check before PBKDF2. The conditional insert below is the authoritative one.
  if (await isUsernameTaken(db, username)) return taken();

  const pinHash = await hashPin(pin, pepper, pinIterations(c.env));
  try {
    await createAccountRequest(db, { username, pinHash, language }, now);
  } catch (err) {
    if (err instanceof UsernameTakenError) return taken();
    throw err;
  }
  await recordFailures(db, [[rKey, REQUEST_POLICY]], now);
  console.log('account request received');
  return c.json({}, 201);
});

/** Always succeeds (204) and clears the cookie; deletes the session row when there is one. */
auth.post('/logout', async (c) => {
  const tokenHash = c.var.sessionTokenHash;
  if (tokenHash) await deleteSession(c.env.DB, tokenHash);
  clearSessionCookie(c);
  return c.body(null, 204);
});
