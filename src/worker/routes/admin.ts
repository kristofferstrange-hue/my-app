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
  lockKey,
  updateUserAsAdmin,
  type UserPatch,
  type UserWithLock,
} from '../db/adminUsers';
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
 * - `POST /users/:id/unlock` -> `200 {user}`: clears the `u:<username>` sign-in lock (ENH-0003).
 *
 * - `GET /progress` -> `200 {users: [{userId, apps}]}` (ENH-0018): games played, level, XP,
 *   last played. Read-only.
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
  await clearAttempts(c.env.DB, lockKey(target.username));
  console.log('admin unlocked a user');
  return userAnswer(c, target.id);
});
