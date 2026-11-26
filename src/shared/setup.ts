import { z } from './zod';
import { pinSchema, usernameSchema } from './auth';
import { LOCALES, type Locale } from './i18n/locales';
import { normalizeSetupCode } from './setup-code';
import { validateBody, type Validation } from './validation';

/**
 * Input rules for `POST /api/setup` (ADR-0003, TASK-0013), shared by the `/setup` page (UX)
 * and the API (the real check). Zod schemas (ADR-0001 Amendment 1, migrated in TASK-0007).
 *
 * - code: a well-formed setup code in any accepted form (see `normalizeSetupCode`).
 * - username: the normal rules (3 to 20 of `a-z 0-9 _ -`, stored lowercase).
 * - pin: admin PINs are 6 to 8 ASCII digits (learners: 4 to 8).
 * - language: optional, `en` or `nb`; the language the page was shown in.
 */
export const ADMIN_PIN_PATTERN = /^[0-9]{6,8}$/;
export const ADMIN_PIN_MIN_LENGTH = 6;

export type SetupField = 'code' | 'username' | 'pin' | 'language';
const SETUP_FIELDS: readonly SetupField[] = ['code', 'username', 'pin', 'language'];

export interface SetupInput {
  /** Normalised: 12 upper-case Crockford characters, no dashes. */
  code: string;
  /** Lowercased. */
  username: string;
  pin: string;
  language?: Locale;
}

export type SetupValidation = Validation<SetupInput, SetupField>;

/** A setup code in any accepted form, normalised. */
export const setupCodeSchema = z.unknown().transform((input, ctx) => {
  const code = normalizeSetupCode(input);
  if (code) return code;
  ctx.addIssue({ code: 'custom', message: 'not a setup code' });
  return z.NEVER;
});

export const adminPinSchema = pinSchema.regex(ADMIN_PIN_PATTERN);

export const setupSchema = z.object({
  code: setupCodeSchema,
  username: usernameSchema,
  pin: adminPinSchema,
  language: z.enum(LOCALES).optional(),
});

export function isValidAdminPin(value: unknown): value is string {
  return adminPinSchema.safeParse(value).success;
}

/** Validates a setup body `{ code, username, pin, language? }`. Lists every invalid field. */
export function validateSetup(body: unknown): SetupValidation {
  const result = validateBody(setupSchema, SETUP_FIELDS, body);
  if (!result.ok) return result;
  // Leave `language` out entirely when it was not sent (not `language: undefined`).
  const { language, ...rest } = result.value;
  return { ok: true, value: language ? { ...rest, language } : rest };
}
