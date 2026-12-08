import type { Locale } from './i18n/locales';
import { z } from './zod';
import { validateBody, type Validation } from './validation';

/**
 * Login input rules (ADR-0001), shared by the login form (UX) and the API (the real check).
 * Zod schemas (ADR-0001 Amendment 1, migrated in TASK-0007).
 *
 * - Username: 3 to 20 of `a-z 0-9 _ -`, any case (stored and compared lowercase).
 * - PIN: 4 to 8 ASCII digits. No spaces, no other digit scripts.
 */
export const USERNAME_PATTERN = /^[a-z0-9_-]{3,20}$/i;
export const PIN_PATTERN = /^[0-9]{4,8}$/;
export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 8;
export const USERNAME_MAX_LENGTH = 20;

/** A valid username, lowercased. */
export const usernameSchema = z
  .string()
  .regex(USERNAME_PATTERN)
  .transform((name) => name.toLowerCase());
export const pinSchema = z.string().regex(PIN_PATTERN);

export const loginSchema = z.object({ username: usernameSchema, pin: pinSchema });

export type LoginField = 'username' | 'pin';
const LOGIN_FIELDS: readonly LoginField[] = ['username', 'pin'];

export interface LoginInput {
  /** Lowercased. */
  username: string;
  pin: string;
}

export type LoginValidation = Validation<LoginInput, LoginField>;

export function isValidUsername(value: unknown): value is string {
  return usernameSchema.safeParse(value).success;
}

export function isValidPin(value: unknown): value is string {
  return pinSchema.safeParse(value).success;
}

/** Validates a login body `{ username, pin }`. Lists every invalid field. */
export function validateLogin(body: unknown): LoginValidation {
  return validateBody(loginSchema, LOGIN_FIELDS, body);
}

/** The user as the API returns it (`GET /api/me`, `POST /api/auth/login`). Never a PIN hash. */
export interface MeUser {
  id: number;
  username: string;
  role: 'learner' | 'admin';
  language: Locale;
  createdAt: string;
}

export interface MeResponse {
  user: MeUser;
  /**
   * The Otto outfit this user chose (ENH-0040), or null. Sent by `GET /api/me` and
   * `POST /api/auth/login`, so Otto wears it on first paint and right after signing in on any
   * device. Other answers leave it out (`/api/setup` makes admins; the next reload has it).
   */
  equipped?: string | null;
}
