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
import { findLiveSetupCode, redeemBootstrapCode } from '../db/setupCodes';
import { countAdmins, isUsernameTaken, toPublicUser } from '../db/users';
import { apiError } from '../http/errors';
import type { AppEnv } from '../types';

/**
 * `POST /api/setup {code, username, pin, language?}` (ADR-0003, TASK-0013): redeems a one-time
 * bootstrap code, creates the first admin with a PIN hashed here in the Worker (the pepper never
 * leaves it), deletes the code and signs the new admin in.
 *
 * The CSRF guard (JSON + same Origin) and the session loader run before this route.
 *
 * Answers: `201 {user}` + session cookie; `400 VALIDATION {fields}`; `400 SETUP_INVALID` for a
 * wrong, expired, used or non-bootstrap code AND for a bootstrap code while an admin exists
 * (one answer, so nobody learns whether an admin exists); `409 USERNAME_TAKEN` (only once the
 * code is known to work); `429 RATE_LIMITED` after 5 wrong codes per client per 15 minutes.
 *
 * Logs only "setup code redeemed (bootstrap, <env>)": never the code, the PIN or the IP.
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

  // Cheap read-only check before PBKDF2. The batch below is the authoritative one.
  const codeHash = await hashSetupCode(code);
  const live = await findLiveSetupCode(db, codeHash, now);
  if (!live || live.purpose !== 'bootstrap' || (await countAdmins(db)) > 0) {
    await wrongCode();
    return apiError(c, 400, 'SETUP_INVALID');
  }
  if (await isUsernameTaken(db, username)) return apiError(c, 409, 'USERNAME_TAKEN');

  const pinHash = await hashPin(pin, pepper, pinIterations(c.env));
  const result = await redeemBootstrapCode(db, { codeHash, username, pinHash, language }, now);
  if (result.status === 'username-taken') return apiError(c, 409, 'USERNAME_TAKEN');
  if (result.status === 'invalid') {
    // Lost a race (another redeem won, or the code just expired).
    await wrongCode();
    return apiError(c, 400, 'SETUP_INVALID');
  }

  console.log(`setup code redeemed (bootstrap, ${String(c.env.ENVIRONMENT)})`);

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
