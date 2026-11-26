import { API_ERROR_CODES, isApiErrorCode, type ApiErrorCode } from '../../shared/errors';

/**
 * Turning error codes into text (docs/architecture.md section 5): the API sends a code, the UI
 * shows `common.errors.<CODE>` in the active language. Two extra codes exist only in the
 * client: `NETWORK` (fetch failed, no response) and `UNKNOWN` (a code we do not know).
 */
export const CLIENT_ERROR_CODES = ['NETWORK', 'UNKNOWN'] as const;
export type ClientErrorCode = (typeof CLIENT_ERROR_CODES)[number];
export type UiErrorCode = ApiErrorCode | ClientErrorCode;

export const UI_ERROR_CODES: readonly UiErrorCode[] = [...API_ERROR_CODES, ...CLIENT_ERROR_CODES];

/** Translation key (namespace `common`) for any error code. Unknown codes get `UNKNOWN`. */
export function errorKey(code: unknown): `errors.${UiErrorCode}` {
  if (isApiErrorCode(code) || code === 'NETWORK') return `errors.${code}`;
  return 'errors.UNKNOWN';
}

/** Extracts the code from an API error body `{ error: { code } }`; anything else is `UNKNOWN`. */
export function errorCodeFromBody(body: unknown): UiErrorCode {
  if (body && typeof body === 'object' && 'error' in body) {
    const error = (body as { error: unknown }).error;
    if (error && typeof error === 'object' && 'code' in error) {
      const code = (error as { code: unknown }).code;
      if (isApiErrorCode(code)) return code;
    }
  }
  return 'UNKNOWN';
}
