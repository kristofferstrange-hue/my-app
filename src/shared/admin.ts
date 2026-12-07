import { pinSchema, usernameSchema, type MeUser } from './auth';
import { LOCALES, type Locale } from './i18n/locales';
import { adminPinSchema } from './setup';
import { validateBody, type Validation } from './validation';
import { z } from './zod';

/**
 * Input rules for the admin console (ENH-0007), shared by the `/admin` page (UX) and
 * `POST /api/admin/users` (the real check). Zod schemas (ADR-0001 Amendment 1).
 *
 * - username: the normal rules (3 to 20 of `a-z 0-9 _ -`, any case, stored lowercase).
 * - role: `learner` (a kid) or `admin` (a grown-up).
 * - pin: depends on the role. Learners 4 to 8 ASCII digits, admins 6 to 8 (ADR-0001/0003).
 * - language: `en` or `nb`.
 */
export const ROLES = ['learner', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const roleSchema = z.enum(ROLES);

export function isRole(value: unknown): value is Role {
  return roleSchema.safeParse(value).success;
}

/** Shortest PIN allowed for a role. */
export function pinMinLength(role: Role): number {
  return role === 'admin' ? 6 : 4;
}

/** True if `pin` is a valid PIN for `role` (admins need 6 to 8 digits, learners 4 to 8). */
export function isValidPinFor(role: Role, pin: unknown): pin is string {
  return (role === 'admin' ? adminPinSchema : pinSchema).safeParse(pin).success;
}

export type CreateUserField = 'username' | 'pin' | 'role' | 'language';
const CREATE_USER_FIELDS: readonly CreateUserField[] = ['username', 'pin', 'role', 'language'];

export interface CreateUserInput {
  /** Lowercased. */
  username: string;
  pin: string;
  role: Role;
  language: Locale;
}

export type CreateUserValidation = Validation<CreateUserInput, CreateUserField>;

/** Field-by-field shape. The role-aware PIN rule is applied in `validateCreateUser`. */
export const createUserSchema = z.object({
  username: usernameSchema,
  pin: pinSchema,
  role: roleSchema,
  language: z.enum(LOCALES),
});

/**
 * Validates a create-user body `{ username, pin, role, language }`. Lists every invalid field.
 * The PIN rule depends on the role, so it is checked outside the object schema (a Zod object
 * refinement would not run when another field is already invalid). With an invalid role, the
 * PIN is checked against the strictest rule (admin), so a bad role can never let a short PIN
 * through.
 */
export function validateCreateUser(body: unknown): CreateUserValidation {
  const result = validateBody(createUserSchema, CREATE_USER_FIELDS, body);
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const pinOk = isValidPinFor(isRole(record.role) ? record.role : 'admin', record.pin);
  if (result.ok && pinOk) return result;
  const bad = new Set<CreateUserField>(result.ok ? [] : result.fields);
  if (!pinOk) bad.add('pin');
  return { ok: false, fields: CREATE_USER_FIELDS.filter((field) => bad.has(field)) };
}

export type UpdateUserField = CreateUserField;

/** `PATCH /api/admin/users/:id` (ENH-0008). Every key is optional; only the given ones change. */
export interface UpdateUserInput {
  /** Lowercased. */
  username?: string;
  /** A new PIN. Changing it ends all of the user's sessions and clears their login lock. */
  pin?: string;
  role?: Role;
  language?: Locale;
}

export type UpdateUserValidation = Validation<UpdateUserInput, UpdateUserField>;

/** Field-by-field shape of an edit. The role-aware PIN rules are applied in `validateUpdateUser`. */
export const updateUserSchema = z.object({
  username: usernameSchema.optional(),
  pin: pinSchema.optional(),
  role: roleSchema.optional(),
  language: z.enum(LOCALES).optional(),
});

/**
 * Validates an edit body `{ username?, pin?, role?, language? }` for a user whose role is now
 * `currentRole`. Unknown keys are dropped; an empty edit is valid (nothing changes).
 *
 * - A new PIN must fit the role the user will have after the save (with an invalid role: the
 *   admin rule, as in `validateCreateUser`).
 * - Promoting a learner to admin always needs a new 6 to 8 digit PIN in the same save, because a
 *   kid's PIN may be only 4 digits (ENH-0008, "simplest rule"). Without it, `pin` is listed.
 */
export function validateUpdateUser(body: unknown, currentRole: Role): UpdateUserValidation {
  const result = validateBody(updateUserSchema, CREATE_USER_FIELDS, body);
  const record =
    body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  const nextRole: Role =
    record.role === undefined ? currentRole : isRole(record.role) ? record.role : 'admin';
  const promotion = nextRole === 'admin' && currentRole !== 'admin';
  const pinOk = record.pin === undefined ? !promotion : isValidPinFor(nextRole, record.pin);
  if (result.ok && pinOk) {
    // Zod keeps optional keys that were sent as `undefined`; drop them so the value is clean.
    const value = Object.fromEntries(
      Object.entries(result.value).filter(([, v]) => v !== undefined),
    ) as UpdateUserInput;
    return { ok: true, value };
  }
  const bad = new Set<UpdateUserField>(result.ok ? [] : result.fields);
  if (!pinOk) bad.add('pin');
  return { ok: false, fields: CREATE_USER_FIELDS.filter((field) => bad.has(field)) };
}

/**
 * A user as the admin API returns it. Same shape as `MeUser` (never a PIN or hash), plus
 * `lockedUntil`: the end of the sign-in lock after too many wrong PINs (ISO 8601 UTC), or
 * `null` when the user is not locked (ENH-0008). Optional so older answers and test fakes fit.
 */
export interface AdminUser extends MeUser {
  lockedUntil?: string | null;
}

/** `GET /api/admin/users`: every user, sorted by username. */
export interface AdminUsersResponse {
  users: AdminUser[];
}

/** `POST /api/admin/users` (201). */
export interface CreateUserResponse {
  user: AdminUser;
}

/** `PATCH /api/admin/users/:id` and `POST /api/admin/users/:id/unlock` (200). */
export interface UpdateUserResponse {
  user: AdminUser;
}

/** One game a user has played (ENH-0018). Never the raw progress `data`. */
export interface AdminAppProgress {
  appId: string;
  level: number;
  xp: number;
  /** Time of the latest saved round (ISO 8601 UTC): `app_progress.updated_at`. */
  lastPlayedAt: string;
}

export interface AdminUserProgress {
  userId: number;
  /** Only games the user has played, most recently played first. Empty: not played yet. */
  apps: AdminAppProgress[];
}

/** `GET /api/admin/progress` (ENH-0018): every user's games, in one request for the page. */
export interface AdminProgressResponse {
  users: AdminUserProgress[];
}
