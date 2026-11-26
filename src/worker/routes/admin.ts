import { Hono } from 'hono';
import {
  validateCreateUser,
  type AdminUsersResponse,
  type CreateUserResponse,
} from '../../shared/admin';
import { hashPin, pinIterations } from '../auth/pin';
import { UsernameTakenError } from '../db/common';
import { createUser, isUsernameTaken, listUsers, toPublicUser } from '../db/users';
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
 * Logs only "admin created a user (<role>)": never the username, the PIN or the hash.
 */
export const admin = new Hono<AppEnv>();

admin.use('*', requireAdmin());

admin.get('/users', async (c) => {
  const users = await listUsers(c.env.DB);
  return c.json<AdminUsersResponse>({ users: users.map(toPublicUser) });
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
