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

/** A user as the admin API returns it. Same shape as `MeUser`: never a PIN or hash. */
export type AdminUser = MeUser;

/** `GET /api/admin/users`: every user, sorted by username. */
export interface AdminUsersResponse {
  users: AdminUser[];
}

/** `POST /api/admin/users` (201). */
export interface CreateUserResponse {
  user: AdminUser;
}
