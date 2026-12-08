import { pinSchema, usernameSchema } from './auth';
import { LOCALES, type Locale } from './i18n/locales';
import { validateBody, type Validation } from './validation';
import { z } from './zod';

/**
 * Account requests (ENH-0006, ENH-0009): a kid without an account asks for one on `/request`;
 * an admin approves or rejects it on `/admin`. Shared by the page (UX) and the API (the real
 * check). Same username / kid-PIN / language rules as the admin "New user" form (a request
 * always becomes a learner, so the learner PIN rule applies: 4 to 8 digits).
 */

/** Requests older than this are ignored, never shown and purged on the next submit. */
export const REQUEST_MAX_AGE_DAYS = 30;
export const REQUEST_MAX_AGE_MS = REQUEST_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
/** At most this many requests may wait at once (`409 REQUESTS_FULL`). */
export const MAX_PENDING_REQUESTS = 20;

export type AccountRequestField = 'username' | 'pin' | 'language';
const FIELDS: readonly AccountRequestField[] = ['username', 'pin', 'language'];

export interface AccountRequestInput {
  /** Lowercased. */
  username: string;
  pin: string;
  language: Locale;
}

export const accountRequestSchema = z.object({
  username: usernameSchema,
  pin: pinSchema,
  language: z.enum(LOCALES),
});

/** Validates `POST /api/auth/requests` `{username, pin, language}`. Lists every invalid field. */
export function validateAccountRequest(
  body: unknown,
): Validation<AccountRequestInput, AccountRequestField> {
  return validateBody(accountRequestSchema, FIELDS, body);
}

/** A pending request as the admin API returns it. Never the PIN hash. */
export interface PendingRequest {
  id: number;
  username: string;
  language: Locale;
  createdAt: string;
}

/** `GET /api/admin/requests`: pending requests younger than 30 days, oldest first. */
export interface PendingRequestsResponse {
  requests: PendingRequest[];
}
