import type { MiddlewareHandler } from 'hono';
import { apiError } from '../http/errors';

/**
 * BUG-0002: never serve anything over plain `http://` on staging or production.
 *
 * - `GET` / `HEAD` over http: `301` to the same URL with `https:` (host, path and query kept),
 *   empty body. Nothing else runs, so D1 is never touched.
 * - Any other method over http: `403 {"error":{"code":"HTTPS_REQUIRED"}}`. No redirect, because
 *   the browser would resend the body (e.g. a PIN) that was already sent unencrypted.
 * - Skipped when `ENVIRONMENT === 'local'` (`npm run dev`, `vite preview`, Vitest), which run on
 *   `http://localhost`.
 *
 * Register it FIRST, before every other middleware and route.
 */
export function httpsOnly(): MiddlewareHandler<{ Bindings: Env }> {
  return async (c, next) => {
    if (c.env.ENVIRONMENT === 'local') return next();

    const url = new URL(c.req.url);
    if (url.protocol !== 'http:') return next();

    const method = c.req.method;
    if (method === 'GET' || method === 'HEAD') {
      url.protocol = 'https:';
      return new Response(null, { status: 301, headers: { Location: url.toString() } });
    }
    return apiError(c, 403, 'HTTPS_REQUIRED');
  };
}
