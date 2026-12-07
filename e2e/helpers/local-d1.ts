import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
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
 *
 * BUG-0014: all writes from these helpers are serialized across Playwright workers by ONE
 * file lock (`withLocalD1Lock` / `withLocalD1LockAsync`), so two workers never run wrangler
 * against the local D1 at once. API calls that write to the D1 while a wrangler process may
 * hold it (for example 'create kid') go through `retryOnServerError`.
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

// ---------------------------------------------------------------------------------------------
// Cross-worker lock (BUG-0014)
// ---------------------------------------------------------------------------------------------

/** Lock directory next to the local D1 state (`.wrangler/` is per worktree and gitignored). */
export const DEFAULT_LOCK_DIR = join('.wrangler', 'e2e-local-d1.lock');
/**
 * A lock whose owner process is gone is taken over. A lock without an owner file (holder died
 * between mkdir and write) is taken over once older than this. A crashed run's lock is also
 * cleared by the `local-d1` setup project (e2e/local-d1.setup.ts) before the device projects.
 */
export const LOCK_STALE_MS = 120_000;
const GUARD_STALE_MS = 10_000;
/** Longest wait for the lock before failing with a clear message. */
export const LOCK_WAIT_MS = 100_000;
const LOCK_POLL_MS = 200;

interface LockOwner {
  pid: number;
  token: string;
  at: number;
}

/** Tokens of the locks this process holds right now (to tell PID reuse from a live holder). */
const heldTokens = new Set<string>();

function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: the process exists but belongs to someone else.
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/**
 * A cross-process mutex built on `mkdir` (atomic on every OS). Re-entrant within one process:
 * a Playwright worker runs one test at a time, so a nested call from the holder just runs.
 * Exported for unit tests; specs use `withLocalD1Lock` / `withLocalD1LockAsync`.
 */
export class DirLock {
  private depth = 0;
  private token = '';
  private readonly dir: string;
  private readonly now: () => number;

  constructor(dir: string, now: () => number = Date.now) {
    this.dir = dir;
    this.now = now;
  }

  /** Takes the lock if it is free or stale. Returns true when this process holds it. */
  tryAcquire(): boolean {
    if (this.depth > 0) {
      this.depth++;
      return true;
    }
    mkdirSync(dirname(this.dir), { recursive: true });
    try {
      mkdirSync(this.dir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      return this.isStale() && this.takeOver();
    }
    this.writeOwner();
    return true;
  }

  /**
   * Replaces a stale lock. Only one waiter may do this at a time (guard directory), and the
   * staleness is checked again under the guard: without it, two waiters that both saw the old
   * lock as stale could each delete it, and the second would delete the first one's new lock.
   * The new owner file is written before the guard is released.
   */
  private takeOver(): boolean {
    const guard = `${this.dir}.takeover`;
    try {
      mkdirSync(guard);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      // Left behind only if a process died inside the guard (a few ms): clear it, retry next poll.
      try {
        if (this.now() - statSync(guard).mtimeMs > GUARD_STALE_MS) {
          rmSync(guard, { recursive: true, force: true });
        }
      } catch {
        // released meanwhile
      }
      return false;
    }
    try {
      if (existsSync(this.dir) && !this.isStale()) return false;
      rmSync(this.dir, { recursive: true, force: true });
      try {
        mkdirSync(this.dir);
      } catch {
        return false;
      }
      this.writeOwner();
      return true;
    } finally {
      rmSync(guard, { recursive: true, force: true });
    }
  }

  private writeOwner(): void {
    this.token = randomUUID();
    heldTokens.add(this.token);
    const owner: LockOwner = { pid: process.pid, token: this.token, at: this.now() };
    writeFileSync(join(this.dir, 'owner.json'), JSON.stringify(owner));
    this.depth = 1;
  }

  release(): void {
    if (this.depth === 0) return;
    if (--this.depth > 0) return;
    heldTokens.delete(this.token);
    if (this.readOwner()?.token === this.token) rmSync(this.dir, { recursive: true, force: true });
  }

  private readOwner(): LockOwner | undefined {
    try {
      return JSON.parse(readFileSync(join(this.dir, 'owner.json'), 'utf8')) as LockOwner;
    } catch {
      return undefined;
    }
  }

  private isStale(): boolean {
    const owner = this.readOwner();
    // A live owner is never taken over by age: one locked call may run up to 5 wrangler tries
    // (3-50 s each), so age alone could hand the D1 to a second writer. Our own PID with a token
    // we do not hold is a lock left by an earlier process that had this PID (PID reuse).
    if (owner) {
      if (owner.pid === process.pid) return !heldTokens.has(owner.token);
      return !processAlive(owner.pid);
    }
    // Owner file not written yet (the holder is between mkdir and write) or unreadable.
    try {
      return this.now() - statSync(this.dir).mtimeMs > LOCK_STALE_MS;
    } catch {
      return false; // released meanwhile: the next try gets it
    }
  }
}

let processLock: DirLock | undefined;
function localD1Lock(): DirLock {
  processLock ??= new DirLock(DEFAULT_LOCK_DIR);
  return processLock;
}

function lockTimeout(): Error {
  return new Error(
    `local D1 lock (${DEFAULT_LOCK_DIR}) still held after ${LOCK_WAIT_MS / 1000} s. ` +
      'Another worker is stuck in wrangler, or a stale lock: delete the directory and re-run.',
  );
}

/** Runs `fn` while holding the local D1 lock (blocks this worker while it waits). */
export function withLocalD1Lock<T>(fn: () => T): T {
  const lock = localD1Lock();
  const deadline = Date.now() + LOCK_WAIT_MS;
  while (!lock.tryAcquire()) {
    if (Date.now() > deadline) throw lockTimeout();
    sleepSync(LOCK_POLL_MS);
  }
  try {
    return fn();
  } finally {
    lock.release();
  }
}

/** Async variant of `withLocalD1Lock`, for steps that await API calls while holding it. */
export async function withLocalD1LockAsync<T>(fn: () => Promise<T>): Promise<T> {
  const lock = localD1Lock();
  const deadline = Date.now() + LOCK_WAIT_MS;
  while (!lock.tryAcquire()) {
    if (Date.now() > deadline) throw lockTimeout();
    await new Promise((resolve) => setTimeout(resolve, LOCK_POLL_MS));
  }
  try {
    return await fn();
  } finally {
    lock.release();
  }
}

// ---------------------------------------------------------------------------------------------
// API retry on a busy local D1 (BUG-0014)
// ---------------------------------------------------------------------------------------------

/** Waits between API tries on a 500/503: 5 tries, about 5 s of waiting in total. */
export const API_BUSY_BACKOFF_MS = [250, 750, 1500, 2500] as const;

/**
 * Calls `call` again with a short backoff while the server answers 500 or 503, which is how a
 * `D1_ERROR: SQLITE_BUSY` surfaces when a wrangler process holds the local D1. Other statuses
 * (including 4xx) are returned at once. Test helpers only: the product does not retry.
 */
export async function retryOnServerError<R extends { status(): number }>(
  call: () => Promise<R>,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<R> {
  for (let attempt = 0; ; attempt++) {
    const res = await call();
    const wait = API_BUSY_BACKOFF_MS[attempt];
    if (![500, 503].includes(res.status()) || wait === undefined) return res;
    await sleep(wait);
  }
}

function executeArgs(source: ['--command' | '--file', string]): string[] {
  return [wranglerBin(), 'd1', 'execute', 'DB', '--local', '--config', 'wrangler.jsonc', ...source];
}

/** Runs SQL against the local D1 in one wrangler call. Values must be inlined (use `sqlText`). */
export function localD1(sql: string): void {
  assertLocal();
  withLocalD1Lock(() => runWithBusyRetry(executeArgs(['--command', sql]), 'wrangler d1 execute'));
}

/** Like `localD1`, for long SQL (sent as a temporary file). */
function localD1File(sql: string): void {
  assertLocal();
  const dir = mkdtempSync(join(tmpdir(), 'skillquest-e2e-'));
  try {
    const file = join(dir, 'step.sql');
    writeFileSync(file, sql);
    withLocalD1Lock(() =>
      runWithBusyRetry(executeArgs(['--file', file]), 'wrangler d1 execute --file'),
    );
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
