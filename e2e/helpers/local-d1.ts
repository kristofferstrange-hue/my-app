import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import {
  generateSetupCode,
  hashSetupCode,
  setupCodeExpiry,
  type SetupCodePurpose,
} from '../../src/shared/setup-code';
import { isLocalTarget } from './env';

/**
 * Direct access to the LOCAL D1 for e2e fixtures (TASK-0013). Runs
 * `wrangler d1 execute DB --local --config wrangler.jsonc`, the same database the Playwright
 * webServer migrates and seeds and `npm run dev` / `vite preview` serve. Refuses to run against
 * any non-local target, so a spec can never write to staging or production through this.
 */

function wranglerBin(): string {
  // The wrangler package `exports` hide bin/, so resolve it next to its package.json.
  const pkg = createRequire(import.meta.url).resolve('wrangler/package.json');
  return join(dirname(pkg), 'bin', 'wrangler.js');
}

function assertLocal(): void {
  if (!isLocalTarget()) throw new Error('local-d1 helpers only run against a local target');
}

/** Runs SQL against the local D1. Values must be inlined (use `sqlText`). */
export function localD1(sql: string): void {
  assertLocal();
  const result = spawnSync(
    process.execPath,
    [
      wranglerBin(),
      'd1',
      'execute',
      'DB',
      '--local',
      '--config',
      'wrangler.jsonc',
      '--command',
      sql,
    ],
    { encoding: 'utf8' },
  );
  if (result.status !== 0) {
    throw new Error(`wrangler d1 execute failed (${result.status}):\n${result.stderr}`);
  }
}

export const sqlText = (value: string) => `'${value.replaceAll("'", "''")}'`;

/**
 * Stores a fresh setup code in the local D1 like `npm run admin:code -- --env local
 * [--purpose recovery]` does (hash only, 24 h expiry, other unused codes deleted) and returns
 * the code in display form.
 */
export async function createLocalSetupCode(
  purpose: SetupCodePurpose = 'bootstrap',
): Promise<string> {
  const code = generateSetupCode();
  const now = new Date();
  localD1(
    `DELETE FROM admin_setup_codes; ` +
      `INSERT INTO admin_setup_codes (code_hash, purpose, created_at, expires_at) VALUES (` +
      `${sqlText(await hashSetupCode(code))}, ${sqlText(purpose)}, ${sqlText(now.toISOString())}, ` +
      `${sqlText(setupCodeExpiry(now))});`,
  );
  return code;
}

/** Re-runs `npm run db:seed:local` (scripts/seed-local.mjs): recreates the seed accounts. */
export function reseedLocal(): void {
  assertLocal();
  const result = spawnSync(
    process.execPath,
    ['--experimental-strip-types', '--no-warnings', 'scripts/seed-local.mjs'],
    { encoding: 'utf8' },
  );
  if (result.status !== 0) throw new Error(`db:seed:local failed:\n${result.stderr}`);
}
