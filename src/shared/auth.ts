/**
 * Login input rules (ADR-0001), shared by the login form (UX) and the API (the real check).
 * Pure functions, no dependencies.
 *
 * - Username: 3 to 20 of `a-z 0-9 _ -`, any case (stored and compared lowercase).
 * - PIN: 4 to 8 ASCII digits. No spaces, no other digit scripts.
 */
export const USERNAME_PATTERN = /^[a-z0-9_-]{3,20}$/i;
export const PIN_PATTERN = /^[0-9]{4,8}$/;
export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 8;
export const USERNAME_MAX_LENGTH = 20;

export type LoginField = 'username' | 'pin';

export interface LoginInput {
  /** Lowercased. */
  username: string;
  pin: string;
}

export type LoginValidation = { ok: true; value: LoginInput } | { ok: false; fields: LoginField[] };

export function isValidUsername(value: unknown): value is string {
  return typeof value === 'string' && USERNAME_PATTERN.test(value);
}

export function isValidPin(value: unknown): value is string {
  return typeof value === 'string' && PIN_PATTERN.test(value);
}

/** Validates a login body `{ username, pin }`. Lists every invalid field. */
export function validateLogin(body: unknown): LoginValidation {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const fields: LoginField[] = [];
  if (!isValidUsername(record.username)) fields.push('username');
  if (!isValidPin(record.pin)) fields.push('pin');
  if (fields.length > 0) return { ok: false, fields };
  return {
    ok: true,
    value: { username: (record.username as string).toLowerCase(), pin: record.pin as string },
  };
}

/** The user as the API returns it (`GET /api/me`, `POST /api/auth/login`). Never a PIN hash. */
export interface MeUser {
  id: number;
  username: string;
  role: 'learner' | 'admin';
  language: 'en' | 'nb';
  createdAt: string;
}

export interface MeResponse {
  user: MeUser;
}
