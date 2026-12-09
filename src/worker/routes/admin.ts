import { Hono } from 'hono';
import type { Context } from 'hono';
import {
  validateCreateUser,
  validateUpdateUser,
  type AdminProgressResponse,
  type AdminUser,
  type AdminUsersResponse,
  type CreateUserResponse,
  type UpdateUserResponse,
} from '../../shared/admin';
import { hashPin, pinIterations } from '../auth/pin';
import {
  deleteUserAsAdmin,
  findUserWithLock,
  listUsersWithLocks,
  lockKeys,
  updateUserAsAdmin,
  type UserPatch,
  type UserWithLock,
} from '../db/adminUsers';
import {
  REQUEST_MAX_AGE_MS,
  type PendingRequest,
  type PendingRequestsResponse,
} from '../../shared/requests';
import {
  approveAccountRequest,
  deleteAccountRequest,
  listAccountRequestsSince,
  purgeAccountRequestsBefore,
} from '../db/accountRequests';
import { listProgressForAdmin } from '../db/adminProgress';
import { UsernameTakenError } from '../db/common';
import { clearAttempts } from '../db/loginAttempts';
import { createUser, findUserById, isUsernameTaken, toPublicUser, type User } from '../db/users';
import { apiError } from '../http/errors';
import { requireAdmin } from '../middleware/require-admin';
import type { AppEnv } from '../types';

/**
 * Admin console API (ENH-0007), mounted at `/api/admin`. Every route is admin-only:
 * `401 AUTH_REQUIRED` signed out, `403 FORBIDDEN` for learners. The CSRF guard (JSON + same
 * Origin) and the session loader run before this router.
 *
 * - `GET /users` -> `200 {users: [{id, username, role, language, createdAt}]}`, sorted by
 *   username. Never a PIN or a hash.
 * - `POST /users {username, pin, role, language}` -> `201 {user}`. The PIN is hashed here with
 *   `hashPin` (the pepper never leaves the Worker). `400 VALIDATION {fields}`;
 *   `409 USERNAME_TAKEN` if a user or a pending account request uses the name (any case);
 *   `500 INTERNAL` if `PIN_PEPPER` is missing.
 *
 * - `PATCH /users/:id {username?, pin?, role?, language?}` -> `200 {user}` (ENH-0008). A new PIN
 *   is re-hashed, ends ALL the user's sessions and clears their login lock. Promoting a learner
 *   needs a new 6 to 8 digit PIN in the same body. `400 VALIDATION {fields}`; `404 NOT_FOUND`;
 *   `409 USERNAME_TAKEN`; `409 LAST_ADMIN` when demoting the last admin.
 * - `DELETE /users/:id` -> `204`. Cascades sessions, progress and results; clears the lock.
 *   `409 CANNOT_DELETE_SELF`, `409 LAST_ADMIN`, `404 NOT_FOUND`.
 * - `POST /users/:id/unlock` -> `200 {user}`: clears the `u:<username>` sign-in lock (ENH-0003)
 *   and the daily `d:<username>` lock (BUG-0038).
 *
 * - `GET /progress` -> `200 {users: [{userId, apps}]}` (ENH-0018): games played, level, XP,
 *   last played. Read-only.
 *
 * - `GET /requests`, `POST /requests/:id/approve`, `POST /requests/:id/reject` (ENH-0009):
 *   pending account requests (see the handlers below).
 *
 * Users in the answers carry `lockedUntil` (ISO time or null).
 *
 * Logs only "admin created a user (<role>)", "admin updated a user (<fields>)", "admin deleted
 * a user", "admin unlocked a user": never the username, the PIN or the hash.
 */
export const admin = new Hono<AppEnv>();

admin.use('*', requireAdmin());

function toAdminUser({ user, lockedUntil }: UserWithLock): AdminUser {
  return { ...toPublicUser(user), lockedUntil };
}

/** `:id` as a positive integer, or null (any other value is answered with 404). */
function userIdParam(c: Context<AppEnv>): number | null {
  const raw = c.req.param('id') ?? '';
  if (!/^[1-9][0-9]{0,14}$/.test(raw)) return null;
  return Number(raw);
}

/** Loads the `:id` user, or null. */
async function targetUser(c: Context<AppEnv>): Promise<User | null> {
  const id = userIdParam(c);
  return id === null ? null : findUserById(c.env.DB, id);
}

async function userAnswer(c: Context<AppEnv>, id: number) {
  const found = await findUserWithLock(c.env.DB, id, c.var.now());
  if (!found) return apiError(c, 404, 'NOT_FOUND');
  return c.json<UpdateUserResponse>({ user: toAdminUser(found) });
}

admin.get('/users', async (c) => {
  const users = await listUsersWithLocks(c.env.DB, c.var.now());
  return c.json<AdminUsersResponse>({ users: users.map(toAdminUser) });
});

/**
 * `GET /progress` (ENH-0018) -> `200 {users: [{userId, apps: [{appId, level, xp, lastPlayedAt}]}]}`.
 * Read-only, one request for the whole page. Never the raw game `data`.
 */
admin.get('/progress', async (c) => {
  const users = await listProgressForAdmin(c.env.DB);
  return c.json<AdminProgressResponse>({ users });
});

admin.post('/users', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return apiError(c, 400, 'VALIDATION', { fields: ['username', 'pin', 'role', 'language'] });
  }

  const input = validateCreateUser(body);
  if (!input.ok) return apiError(c, 400, 'VALIDATION', { fields: input.fields });
  const { username, pin, role, language } = input.value;

  const pepper = c.env.PIN_PEPPER;
  if (!pepper) {
    console.error('admin: PIN_PEPPER is not set; refusing to store PINs');
    return apiError(c, 500, 'INTERNAL');
  }

  const db = c.env.DB;
  // An expired account request (30 days, ENH-0006) never blocks a name.
  await purgeAccountRequestsBefore(db, requestCutoff(c));
  // Cheap check before PBKDF2. The conditional insert below is the authoritative one.
  if (await isUsernameTaken(db, username)) return apiError(c, 409, 'USERNAME_TAKEN');

  const pinHash = await hashPin(pin, pepper, pinIterations(c.env));
  try {
    const user = await createUser(db, { username, pinHash, role, language }, c.var.now());
    console.log(`admin created a user (${role})`);
    return c.json<CreateUserResponse>({ user: toPublicUser(user) }, 201);
  } catch (err) {
    if (err instanceof UsernameTakenError) return apiError(c, 409, 'USERNAME_TAKEN');
    throw err;
  }
});

admin.patch('/users/:id', async (c) => {
  const target = await targetUser(c);
  if (!target) return apiError(c, 404, 'NOT_FOUND');

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return apiError(c, 400, 'VALIDATION', { fields: ['username', 'pin', 'role', 'language'] });
  }
  const input = validateUpdateUser(body, target.role);
  if (!input.ok) return apiError(c, 400, 'VALIDATION', { fields: input.fields });
  const { pin, ...rest } = input.value;

  const db = c.env.DB;
  const patch: UserPatch = { ...rest };
  if (patch.username !== undefined && patch.username !== target.username) {
    await purgeAccountRequestsBefore(db, requestCutoff(c));
    // Cheap check before PBKDF2. The batch's conditions and UNIQUE index are authoritative.
    if (await isUsernameTaken(db, patch.username)) return apiError(c, 409, 'USERNAME_TAKEN');
  }
  if (pin !== undefined) {
    const pepper = c.env.PIN_PEPPER;
    if (!pepper) {
      console.error('admin: PIN_PEPPER is not set; refusing to store PINs');
      return apiError(c, 500, 'INTERNAL');
    }
    patch.pinHash = await hashPin(pin, pepper, pinIterations(c.env));
  }

  const result = await updateUserAsAdmin(db, target, patch, c.var.now());
  if (!result.ok) return apiError(c, result.reason === 'NOT_FOUND' ? 404 : 409, result.reason);
  const fields = Object.keys(input.value).sort().join(', ');
  console.log(`admin updated a user (${fields || 'nothing'})`);
  return userAnswer(c, target.id);
});

admin.delete('/users/:id', async (c) => {
  const id = userIdParam(c);
  if (id !== null && id === c.var.user?.id) return apiError(c, 409, 'CANNOT_DELETE_SELF');
  const target = await targetUser(c);
  if (!target) return apiError(c, 404, 'NOT_FOUND');

  const result = await deleteUserAsAdmin(c.env.DB, target, c.var.user?.id ?? 0);
  if (!result.ok) return apiError(c, result.reason === 'NOT_FOUND' ? 404 : 409, result.reason);
  console.log('admin deleted a user');
  return c.body(null, 204);
});

admin.post('/users/:id/unlock', async (c) => {
  const target = await targetUser(c);
  if (!target) return apiError(c, 404, 'NOT_FOUND');
  // BUG-0038: both the 15-minute and the daily lock, so the kid can sign in at once.
  await Promise.all(lockKeys(target.username).map((key) => clearAttempts(c.env.DB, key)));
  console.log('admin unlocked a user');
  return userAnswer(c, target.id);
});

/** Requests created before this are expired (30 days, ENH-0006) and never shown or approved. */
function requestCutoff(c: Context<AppEnv>): Date {
  return new Date(c.var.now().getTime() - REQUEST_MAX_AGE_MS);
}

/**
 * `GET /requests` (ENH-0009) -> `200 {requests: [{id, username, language, createdAt}]}`, oldest
 * first, only requests younger than 30 days. Never the PIN hash.
 */
admin.get('/requests', async (c) => {
  const rows = await listAccountRequestsSince(c.env.DB, requestCutoff(c));
  const requests: PendingRequest[] = rows.map(({ id, username, language, createdAt }) => ({
    id,
    username,
    language,
    createdAt,
  }));
  return c.json<PendingRequestsResponse>({ requests });
});

/**
 * `POST /requests/:id/approve` (ENH-0009) -> `201 {user}`: a learner with the request's name,
 * PIN hash and language (one D1 batch: insert user + delete request). `404 NOT_FOUND` if the
 * request is gone or expired; `409 USERNAME_TAKEN` if a user took the name meanwhile (the
 * request stays so it can be rejected).
 */
admin.post('/requests/:id/approve', async (c) => {
  const id = userIdParam(c);
  if (id === null) return apiError(c, 404, 'NOT_FOUND');
  const result = await approveAccountRequest(c.env.DB, id, requestCutoff(c), c.var.now());
  if (!result.ok) return apiError(c, result.reason === 'NOT_FOUND' ? 404 : 409, result.reason);
  const user = await findUserById(c.env.DB, result.userId);
  if (!user) return apiError(c, 404, 'NOT_FOUND');
  console.log('admin approved an account request');
  return c.json<CreateUserResponse>({ user: toPublicUser(user) }, 201);
});

/** `POST /requests/:id/reject` (ENH-0009) -> `204`: deletes the request. `404 NOT_FOUND`. */
admin.post('/requests/:id/reject', async (c) => {
  const id = userIdParam(c);
  if (id === null) return apiError(c, 404, 'NOT_FOUND');
  if (!(await deleteAccountRequest(c.env.DB, id))) return apiError(c, 404, 'NOT_FOUND');
  console.log('admin rejected an account request');
  return c.body(null, 204);
});
