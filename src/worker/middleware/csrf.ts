import type { MiddlewareHandler } from 'hono';
import { apiError } from '../http/errors';
import type { AppEnv } from '../types';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** True for `application/json`, with or without parameters such as `; charset=utf-8`. */
export function isJsonContentType(value: string | null | undefined): boolean {
  if (!value) return false;
  return value.split(';')[0]?.trim().toLowerCase() === 'application/json';
}

/**
 * CSRF guard for the API (ADR-0001), on top of the `SameSite=Lax` cookie: every state-changing
 * request must be `Content-Type: application/json` AND carry an `Origin` header equal to the
 * deployment's own origin. Anything else gets `403 FORBIDDEN` before the route runs.
 * A JSON content type cannot be sent cross-site without a CORS preflight, which we never allow.
 */
export function csrfGuard(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (SAFE_METHODS.has(c.req.method)) return next();
    const origin = c.req.header('origin');
    const ownOrigin = new URL(c.req.url).origin;
    if (!origin || origin !== ownOrigin || !isJsonContentType(c.req.header('content-type'))) {
      return apiError(c, 403, 'FORBIDDEN');
    }
    return next();
  };
}
