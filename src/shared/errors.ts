/**
 * Stable API error codes (docs/architecture.md section 2). The API returns only these codes,
 * never prose: `{ "error": { "code": "AUTH_INVALID", "details"?: ... } }`. The client shows
 * the text from `common.errors.<CODE>` in the active language. Add a code here and the i18n
 * unit tests fail until both `en` and `nb` have text for it.
 */
export const API_ERROR_CODES = [
  'NOT_FOUND',
  'VALIDATION',
  'AUTH_REQUIRED',
  'AUTH_INVALID',
  'FORBIDDEN',
  'RATE_LIMITED',
  'CONFLICT',
  'SETUP_INVALID',
  /** A non-GET request over plain http on staging/production (BUG-0002). */
  'HTTPS_REQUIRED',
  'INTERNAL',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export interface ApiErrorBody {
  error: { code: ApiErrorCode; details?: unknown };
}

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && (API_ERROR_CODES as readonly string[]).includes(value);
}
