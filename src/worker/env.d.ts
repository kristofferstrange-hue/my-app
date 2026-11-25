// Worker secrets are not in wrangler.jsonc, so `wrangler types` cannot see them in CI.
// Declare them here (values: .dev.vars locally, `wrangler secret put` remotely).
declare namespace Cloudflare {
  interface Env {
    /** Server-side pepper for PIN hashing (ADR-0001). Different per environment. */
    PIN_PEPPER: string;
  }
}
