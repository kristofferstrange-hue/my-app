import { Hono } from 'hono';
import { validateLogin, type MeResponse } from '../../shared/auth';
import { dummyVerify, hashPin, pinIterations, verifyPin } from '../auth/pin';
import {
  CLIENT_POLICY,
  USERNAME_POLICY,
  clearAttempts,
  clientIp,
  clientKey,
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
import { createSession, deleteSession } from '../db/sessions';
import { findUserByUsername, rehashUserPin, toPublicUser } from '../db/users';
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

  // ENH-0003: check both locks BEFORE any PIN work, so a locked caller costs no PBKDF2 CPU.
  // The key depends only on the typed username, so a locked unknown username gets exactly the
  // same 429 as a locked real one.
  const userKey = usernameKey(username);
  const cKey = await clientKey('c', pepper, clientIp(c), now);
  const locked = await lockedUntilAny(c.env.DB, [userKey, cKey], now);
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
        [cKey, CLIENT_POLICY],
      ],
      now,
    );
    return apiError(c, 401, 'AUTH_INVALID');
  }

  // Success forgets the username's failures. Never the client key: otherwise an attacker could
  // reset their client limit by signing in to their own account between guesses.
  await clearAttempts(c.env.DB, userKey);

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
  return c.json<MeResponse>({ user: toPublicUser(user) });
});

/** Always succeeds (204) and clears the cookie; deletes the session row when there is one. */
auth.post('/logout', async (c) => {
  const tokenHash = c.var.sessionTokenHash;
  if (tokenHash) await deleteSession(c.env.DB, tokenHash);
  clearSessionCookie(c);
  return c.body(null, 204);
});
