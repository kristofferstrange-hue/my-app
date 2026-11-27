import { LOCALES, type Locale } from './i18n/locales';
import { validateBody, type Validation } from './validation';
import { z } from './zod';

/**
 * Input rules for `PATCH /api/me` (ENH-0005): a signed-in user changes their own settings.
 * Shared by the client (types) and the API (the real check). Zod (ADR-0001 Amendment 1).
 *
 * - language: required, `en` or `nb`. It is the only setting today.
 *
 * Other keys (`role`, `username`, `pin`, ...) are not settings a user may change on their own
 * account. They are dropped by the schema and never reach the database.
 */
export type UpdateMeField = 'language';
const UPDATE_ME_FIELDS: readonly UpdateMeField[] = ['language'];

export const updateMeSchema = z.object({ language: z.enum(LOCALES) });

export interface UpdateMeInput {
  language: Locale;
}

export type UpdateMeValidation = Validation<UpdateMeInput, UpdateMeField>;

/** Validates a `PATCH /api/me` body `{ language }`. Lists every invalid field. */
export function validateUpdateMe(body: unknown): UpdateMeValidation {
  return validateBody(updateMeSchema, UPDATE_ME_FIELDS, body);
}
