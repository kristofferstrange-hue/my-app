/**
 * Stable API error codes (docs/architecture.md section 2). The API returns only these codes,
 * never prose: `{ "error": { "code": "AUTH_INVALID", "details"?: ... } }`. The client shows
 * the text from `common.errors.<CODE>` in the active language. Add a code here and the i18n
 * unit tests fail until both `en` and `nb` have text for it.
 */
export const API_ERROR_CODES = [
  'NOT_FOUND',
  /** `/api/apps/<id>/*` for an app id that is not installed (TASK-0007). */
  'APP_NOT_FOUND',
  'VALIDATION',
  'AUTH_REQUIRED',
  'AUTH_INVALID',
  'FORBIDDEN',
  'RATE_LIMITED',
  'CONFLICT',
  /** The username is used by a user or a pending account request (TASK-0013 `/api/setup`). */
  'USERNAME_TAKEN',
  /** Wrong, expired or used setup code, or a bootstrap code while an admin exists (ADR-0003). */
  'SETUP_INVALID',
  /** A non-GET request over plain http on staging/production (BUG-0002). */
  'HTTPS_REQUIRED',
  /** An admin tried to delete their own account (ENH-0008). */
  'CANNOT_DELETE_SELF',
  /** The change would leave no admin: deleting or demoting the last one (ENH-0008). */
  'LAST_ADMIN',
  /** 20 account requests are already waiting for a grown-up (ENH-0006). */
  'REQUESTS_FULL',
  /** Choosing an Otto outfit that the kid's reward XP has not unlocked yet (ENH-0040). */
  'NOT_UNLOCKED',
  'INTERNAL',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export interface ApiErrorBody {
  error: { code: ApiErrorCode; details?: unknown };
}

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && (API_ERROR_CODES as readonly string[]).includes(value);
}
