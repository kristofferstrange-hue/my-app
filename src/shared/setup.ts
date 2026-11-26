import { isValidUsername } from './auth';
import { isLocale, type Locale } from './i18n/locales';
import { normalizeSetupCode } from './setup-code';

/**
 * Input rules for `POST /api/setup` (ADR-0003, TASK-0013), shared by the `/setup` page (UX)
 * and the API (the real check). Pure functions, no dependencies (ADR-0001 Amendment 1).
 *
 * - code: a well-formed setup code in any accepted form (see `normalizeSetupCode`).
 * - username: the normal rules (3 to 20 of `a-z 0-9 _ -`, stored lowercase).
 * - pin: admin PINs are 6 to 8 ASCII digits (learners: 4 to 8).
 * - language: optional, `en` or `nb`; the language the page was shown in.
 */
export const ADMIN_PIN_PATTERN = /^[0-9]{6,8}$/;
export const ADMIN_PIN_MIN_LENGTH = 6;

export type SetupField = 'code' | 'username' | 'pin' | 'language';

export interface SetupInput {
  /** Normalised: 12 upper-case Crockford characters, no dashes. */
  code: string;
  /** Lowercased. */
  username: string;
  pin: string;
  language?: Locale;
}

export type SetupValidation = { ok: true; value: SetupInput } | { ok: false; fields: SetupField[] };

export function isValidAdminPin(value: unknown): value is string {
  return typeof value === 'string' && ADMIN_PIN_PATTERN.test(value);
}

/** Validates a setup body `{ code, username, pin, language? }`. Lists every invalid field. */
export function validateSetup(body: unknown): SetupValidation {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const fields: SetupField[] = [];
  const code = normalizeSetupCode(record.code);
  if (!code) fields.push('code');
  if (!isValidUsername(record.username)) fields.push('username');
  if (!isValidAdminPin(record.pin)) fields.push('pin');
  if (record.language !== undefined && !isLocale(record.language)) fields.push('language');
  if (fields.length > 0 || !code) return { ok: false, fields };
  const value: SetupInput = {
    code,
    username: (record.username as string).toLowerCase(),
    pin: record.pin as string,
  };
  if (isLocale(record.language)) value.language = record.language;
  return { ok: true, value };
}
