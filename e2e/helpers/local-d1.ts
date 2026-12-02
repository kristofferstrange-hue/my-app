import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  generateSetupCode,
  hashSetupCode,
  setupCodeExpiry,
  type SetupCodePurpose,
} from '../../src/shared/setup-code';
import { buildSeedStatements } from '../../src/worker/db/seed.ts';
import { isLocalTarget } from './env';

/**
 * Direct access to the LOCAL D1 for e2e fixtures (TASK-0013). Runs
 * `wrangler d1 execute DB --local --config wrangler.jsonc`, the same database the Playwright
 * webServer migrates and seeds and `npm run dev` / `vite preview` serve. Refuses to run against
 * any non-local target, so a spec can never write to staging or production through this.
 *
 * Each call spawns wrangler (3 to 50 s on Windows), so put all the SQL of one step into ONE call.
 * The running server holds the same SQLite file open. When wrangler gets `SQLITE_BUSY`
 * ("database is locked"), the call is tried again with backoff (BUG-0004). Any other error
 * fails at once.
 */

function wranglerBin(): string {
  // The wrangler package `exports` hide bin/, so resolve it next to its package.json.
  const pkg = createRequire(import.meta.url).resolve('wrangler/package.json');
  return join(dirname(pkg), 'bin', 'wrangler.js');
}

function assertLocal(): void {
  if (!isLocalTarget()) throw new Error('local-d1 helpers only run against a local target');
}

/** Waits after each SQLITE_BUSY attempt: 5 tries, about 5 s of waiting in total. */
export const BUSY_BACKOFF_MS = [250, 750, 1500, 2500] as const;

/** True when wrangler's output says another connection holds the SQLite lock. */
export function isSqliteBusy(output: string): boolean {
  return /SQLITE_BUSY|database is locked/i.test(output);
}

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Runs `node <args>` and retries it while the output reports SQLITE_BUSY.
 * `run` is injectable for unit tests.
 */
export function runWithBusyRetry(
  args: string[],
  what: string,
  run: (args: string[]) => { status: number | null; stdout: string; stderr: string } = (a) =>
    spawnSync(process.execPath, a, { encoding: 'utf8' }),
  sleep: (ms: number) => void = sleepSync,
): void {
  for (let attempt = 0; ; attempt++) {
    const result = run(args);
    if (result.status === 0) return;
    const output = `${result.stderr ?? ''}\n${result.stdout ?? ''}`;
    const wait = BUSY_BACKOFF_MS[attempt];
    if (isSqliteBusy(output) && wait !== undefined) {
      sleep(wait);
      continue;
    }
    throw new Error(`${what} failed (${result.status}, attempt ${attempt + 1}):\n${output.trim()}`);
  }
}

function executeArgs(source: ['--command' | '--file', string]): string[] {
  return [wranglerBin(), 'd1', 'execute', 'DB', '--local', '--config', 'wrangler.jsonc', ...source];
}

/** Runs SQL against the local D1 in one wrangler call. Values must be inlined (use `sqlText`). */
export function localD1(sql: string): void {
  assertLocal();
  runWithBusyRetry(executeArgs(['--command', sql]), 'wrangler d1 execute');
}

/** Like `localD1`, for long SQL (sent as a temporary file). */
function localD1File(sql: string): void {
  assertLocal();
  const dir = mkdtempSync(join(tmpdir(), 'skillquest-e2e-'));
  try {
    const file = join(dir, 'step.sql');
    writeFileSync(file, sql);
    runWithBusyRetry(executeArgs(['--file', file]), 'wrangler d1 execute --file');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export const sqlText = (value: string) => `'${value.replaceAll("'", "''")}'`;

/**
 * SQL that stores a fresh setup code like `npm run admin:code -- --env local
 * [--purpose recovery]` does (hash only, 24 h expiry, other unused codes deleted).
 */
async function setupCodeSql(code: string, purpose: SetupCodePurpose): Promise<string> {
  const now = new Date();
  return (
    `DELETE FROM admin_setup_codes; ` +
    `INSERT INTO admin_setup_codes (code_hash, purpose, created_at, expires_at) VALUES (` +
    `${sqlText(await hashSetupCode(code))}, ${sqlText(purpose)}, ${sqlText(now.toISOString())}, ` +
    `${sqlText(setupCodeExpiry(now))});`
  );
}

/**
 * Stores a fresh setup code in the local D1 and returns the code in display form.
 * `beforeSql` runs first in the SAME wrangler call (for example deleting the admins).
 */
export async function createLocalSetupCode(
  purpose: SetupCodePurpose = 'bootstrap',
  { beforeSql = '' }: { beforeSql?: string } = {},
): Promise<string> {
  const code = generateSetupCode();
  localD1(`${beforeSql} ${await setupCodeSql(code, purpose)}`.trim());
  return code;
}

/** PIN_PEPPER from .dev.vars, as `scripts/seed-local.mjs` reads it. */
function localPepper(): string {
  if (existsSync('.dev.vars')) {
    for (const line of readFileSync('.dev.vars', 'utf8').split(/\r?\n/)) {
      const match = /^\s*PIN_PEPPER\s*=\s*(.*?)\s*$/.exec(line);
      if (match?.[1]) return match[1].replace(/^(["'])(.*)\1$/, '$2');
    }
  }
  throw new Error('PIN_PEPPER is missing in .dev.vars (the webServer creates it)');
}

/**
 * Back to the documented local state in ONE wrangler call: no setup codes, no admins except the
 * seed admin, and the seed accounts as `npm run db:seed:local` leaves them (same statements).
 */
export async function resetLocalToSeed(): Promise<void> {
  const seed = await buildSeedStatements(localPepper());
  localD1File(
    ['DELETE FROM admin_setup_codes;', "DELETE FROM users WHERE role = 'admin';", ...seed].join(
      '\n',
    ) + '\n',
  );
}
