/**
 * Expected security headers (TASK-0008). The single source is
 * `src/worker/middleware/security-headers.ts`; the values are repeated here on purpose, because
 * the smoke suite must check what is actually deployed, not what the code says.
 */
export const EXPECTED_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests";

/** Sent on every response in every environment (header names in lower case). */
export const EXPECTED_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'x-frame-options': 'DENY',
  'cross-origin-opener-policy': 'same-origin',
};

/** The Vite dev server port (vite.config.ts, strictPort). `vite preview` uses 4173. */
const VITE_DEV_PORT = '5173';

/**
 * True when the target is the Vite dev server (`npm run dev`). It omits the CSP header on
 * purpose (HMR injects inline scripts); every built bundle, including `vite preview`, sends it.
 *
 * When Playwright starts the server itself (no BASE_URL), playwright.config.ts runs `npm run dev`
 * outside CI and `vite preview` in CI, on any `E2E_PORT`. So the port only matters for an
 * explicit local BASE_URL.
 */
export function isViteDevServer(baseURL: string | undefined): boolean {
  if (!baseURL) return false;
  const url = new URL(baseURL);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (!local) return false;
  if (!process.env.BASE_URL) return !process.env.CI;
  return url.port === VITE_DEV_PORT;
}
