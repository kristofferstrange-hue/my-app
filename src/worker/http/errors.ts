import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ApiErrorBody, ApiErrorCode } from '../../shared/errors';

/**
 * Every worker error response goes through here, so the body is always the typed
 * `{ "error": { "code", "details"? } }` from src/shared/errors.ts and never prose.
 */
export function apiError(
  c: Context,
  status: ContentfulStatusCode,
  code: ApiErrorCode,
  details?: unknown,
): Response {
  const body: ApiErrorBody =
    details === undefined ? { error: { code } } : { error: { code, details } };
  return c.json(body, status);
}
