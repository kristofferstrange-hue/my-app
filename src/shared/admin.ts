import { PIN_PATTERN, isValidUsername, type MeUser } from './auth';
import { isLocale, type Locale } from './i18n/locales';
import { ADMIN_PIN_PATTERN } from './setup';

/**
 * Input rules for the admin console (ENH-0007), shared by the `/admin` page (UX) and
 * `POST /api/admin/users` (the real check). Pure functions, no dependencies
 * (ADR-0001 Amendment 1).
 *
 * - username: the normal rules (3 to 20 of `a-z 0-9 _ -`, any case, stored lowercase).
 * - role: `learner` (a kid) or `admin` (a grown-up).
 * - pin: depends on the role. Learners 4 to 8 ASCII digits, admins 6 to 8 (ADR-0001/0003).
 * - language: `en` or `nb`.
 */
export const ROLES = ['learner', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

/** Shortest PIN allowed for a role. */
export function pinMinLength(role: Role): number {
  return role === 'admin' ? 6 : 4;
}

/** True if `pin` is a valid PIN for `role` (admins need 6 to 8 digits, learners 4 to 8). */
export function isValidPinFor(role: Role, pin: unknown): pin is string {
  if (typeof pin !== 'string') return false;
  return (role === 'admin' ? ADMIN_PIN_PATTERN : PIN_PATTERN).test(pin);
}

export type CreateUserField = 'username' | 'pin' | 'role' | 'language';

export interface CreateUserInput {
  /** Lowercased. */
  username: string;
  pin: string;
  role: Role;
  language: Locale;
}

export type CreateUserValidation =
  { ok: true; value: CreateUserInput } | { ok: false; fields: CreateUserField[] };

/**
 * Validates a create-user body `{ username, pin, role, language }`. Lists every invalid field.
 * With an invalid role, the PIN is checked against the strictest rule (admin), so a bad role
 * can never let a short PIN through.
 */
export function validateCreateUser(body: unknown): CreateUserValidation {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const fields: CreateUserField[] = [];
  const role = isRole(record.role) ? record.role : null;
  if (!isValidUsername(record.username)) fields.push('username');
  if (!isValidPinFor(role ?? 'admin', record.pin)) fields.push('pin');
  if (!role) fields.push('role');
  if (!isLocale(record.language)) fields.push('language');
  if (fields.length > 0 || !role) return { ok: false, fields };
  return {
    ok: true,
    value: {
      username: (record.username as string).toLowerCase(),
      pin: record.pin as string,
      role,
      language: record.language as Locale,
    },
  };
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
