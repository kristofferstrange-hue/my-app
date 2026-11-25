import type { MiddlewareHandler } from 'hono';

/**
 * TASK-0008: security headers on every response (docs/architecture.md section 6).
 *
 * This file is the single source of the exact values. Keep docs/architecture.md section 6 and the
 * smoke spec (e2e/smoke/security-headers.spec.ts) in step when you change one.
 *
 * Do not add 'unsafe-inline' or third-party origins. React `style={{...}}` uses the CSSOM and is
 * allowed under `style-src 'self'`; inline `style=""` attributes and inline scripts are not.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests',
].join('; ');

/** Sent on every response, in every environment (also under `vite dev`). */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  // No `preload`: workers.dev is a shared domain.
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  // frame-ancestors 'none' in the CSP covers modern browsers; this covers older ones.
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

/** Extra header on every `/api/*` response: API answers are per user and never cached. */
export const API_CACHE_CONTROL = 'no-store';

export interface SecurityHeadersOptions {
  /**
   * Send the Content-Security-Policy header. Default: on, except under the Vite dev server
   * (`import.meta.env.DEV`), whose HMR client injects inline scripts. Every built bundle,
   * including the local `vite preview`, gets the full CSP.
   */
  csp?: boolean;
}

/**
 * Hono middleware that sets the headers on the FINAL response after `next()`, including responses
 * from `env.ASSETS.fetch` (immutable headers, so the response is copied first) and error
 * responses produced by `app.onError`. Register it before every route.
 */
export function securityHeaders(
  options: SecurityHeadersOptions = {},
): MiddlewareHandler<{ Bindings: Env }> {
  return async (c, next) => {
    await next();

    // Read per request (not once at start-up), so tests can stub `import.meta.env.DEV`. In a
    // build Vite replaces it with a constant anyway.
    const csp = options.csp ?? !import.meta.env.DEV;

    // Re-assigning copies the response into a fresh, mutable instance (Hono `c.res` setter).
    c.res = new Response(c.res.body, c.res);
    const headers = c.res.headers;

    for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
    if (csp) headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    else headers.delete('Content-Security-Policy');

    const { pathname } = new URL(c.req.url);
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      headers.set('Cache-Control', API_CACHE_CONTROL);
    }
  };
}
