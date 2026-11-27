import { Hono } from 'hono';
import type { MeResponse } from '../../shared/auth';
import { validateSetup } from '../../shared/setup';
import { hashSetupCode } from '../../shared/setup-code';
import { hashPin, pinIterations } from '../auth/pin';
import {
  SETUP_POLICY,
  clientIp,
  clientKey,
  lockedUntilAny,
  rateLimited,
  recordFailures,
} from '../auth/rate-limit';
import {
  hashSessionToken,
  newSessionToken,
  sessionExpiry,
  setSessionCookie,
} from '../auth/session';
import { createSession, deleteSession } from '../db/sessions';
import { findLiveSetupCode, redeemBootstrapCode, redeemRecoveryCode } from '../db/setupCodes';
import { countAdmins, isUsernameTaken, toPublicUser } from '../db/users';
import { apiError } from '../http/errors';
import type { AppEnv } from '../types';

/**
 * `POST /api/setup {code, username, pin, language?}` (ADR-0003, TASK-0013, TASK-0010): redeems a
 * one-time setup code with a PIN hashed here in the Worker (the pepper never leaves it), deletes
 * the code and signs the admin in. What the code does depends on its stored purpose:
 *
 * - `bootstrap`: creates the first admin, only while zero admins exist.
 * - `recovery`: for an existing admin's username, sets the new PIN, deletes all that admin's
 *   sessions and clears the username's login lock; for a free username, creates a new admin;
 *   for a learner's username, changes nothing (`SETUP_INVALID`).
 *
 * The CSRF guard (JSON + same Origin) and the session loader run before this route.
 *
 * Answers: `201 {user}` + session cookie (the same for a reset and a new admin);
 * `400 VALIDATION {fields}`; `400 SETUP_INVALID` for a wrong, expired or used code, for a
 * bootstrap code while an admin exists, and for a recovery code with a learner's username (one
 * answer, so nobody learns whether an account exists); `409 USERNAME_TAKEN` (only once the code
 * is known to work); `429 RATE_LIMITED` after 5 failed redeems per client per 15 minutes.
 *
 * Logs only "setup code redeemed (<purpose>, <env>)": never the code, the PIN, the username or
 * the IP.
 */
export const setup = new Hono<AppEnv>();

setup.post('/', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return apiError(c, 400, 'VALIDATION', { fields: ['code', 'username', 'pin'] });
  }

  const pepper = c.env.PIN_PEPPER;
  if (!pepper) {
    console.error('setup: PIN_PEPPER is not set; refusing to store PINs');
    return apiError(c, 500, 'INTERNAL');
  }

  const now = c.var.now();
  const db = c.env.DB;

  // Lock check first: a locked client costs no hashing and learns nothing.
  const sKey = await clientKey('s', pepper, clientIp(c), now);
  const locked = await lockedUntilAny(db, [sKey], now);
  if (locked) return rateLimited(c, locked, now);

  const wrongCode = () => recordFailures(db, [[sKey, SETUP_POLICY]], now);

  const input = validateSetup(body);
  if (!input.ok) {
    // A code that cannot even be a code counts as a wrong code.
    if (input.fields.includes('code')) await wrongCode();
    return apiError(c, 400, 'VALIDATION', { fields: input.fields });
  }
  const { code, username, pin, language } = input.value;

  // Cheap read-only check before PBKDF2. The batch below is the authoritative one. The purpose
  // comes from the code row, never from the request.
  const codeHash = await hashSetupCode(code);
  const live = await findLiveSetupCode(db, codeHash, now);
  const purpose = live?.purpose;
  if (!purpose || (purpose === 'bootstrap' && (await countAdmins(db)) > 0)) {
    await wrongCode();
    return apiError(c, 400, 'SETUP_INVALID');
  }
  // Recovery may target an existing admin, so only bootstrap pre-checks the username.
  if (purpose === 'bootstrap' && (await isUsernameTaken(db, username))) {
    return apiError(c, 409, 'USERNAME_TAKEN');
  }

  const pinHash = await hashPin(pin, pepper, pinIterations(c.env));
  const redeem = { codeHash, username, pinHash, language };
  const result =
    purpose === 'recovery'
      ? await redeemRecoveryCode(db, redeem, now)
      : await redeemBootstrapCode(db, redeem, now);
  if (result.status === 'username-taken') return apiError(c, 409, 'USERNAME_TAKEN');
  if (result.status === 'invalid') {
    // Lost a race (another redeem won, or the code just expired), or a recovery code was used
    // with a learner's username. Same answer as a wrong code.
    await wrongCode();
    return apiError(c, 400, 'SETUP_INVALID');
  }

  console.log(`setup code redeemed (${purpose}, ${String(c.env.ENVIRONMENT)})`);

  // Like signing in: replaces the session this browser already had.
  const previous = c.var.sessionTokenHash;
  if (previous) await deleteSession(db, previous);
  const token = newSessionToken();
  await createSession(
    db,
    {
      tokenHash: await hashSessionToken(token),
      userId: result.user.id,
      expiresAt: sessionExpiry(now),
    },
    now,
  );
  setSessionCookie(c, token);
  return c.json<MeResponse>({ user: toPublicUser(result.user) }, 201);
});
