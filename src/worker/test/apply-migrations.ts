import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';

// Vitest setup file for the "worker" project: applies migrations/ to the per-test local D1.
// TEST_MIGRATIONS is provided by vitest.config.ts (readD1Migrations).
declare global {
  namespace Cloudflare {
    interface Env {
      TEST_MIGRATIONS: import('cloudflare:test').D1Migration[];
    }
  }
}

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
