import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  API_BUSY_BACKOFF_MS,
  BUSY_BACKOFF_MS,
  DirLock,
  LOCK_STALE_MS,
  isSqliteBusy,
  retryOnServerError,
  runWithBusyRetry,
} from './local-d1';

/**
 * Unit tests for the SQLITE_BUSY retry of the local D1 helpers (BUG-0004). Pure logic, no
 * browser and no wrangler: they run once, in the `local-d1` setup project (playwright.config.ts).
 */

type Result = { status: number | null; stdout: string; stderr: string };
const ok: Result = { status: 0, stdout: '', stderr: '' };
const busy: Result = { status: 1, stdout: '', stderr: 'D1_ERROR: database is locked: SQLITE_BUSY' };

function fakeRun(results: Result[]) {
  const calls: string[][] = [];
  const run = (args: string[]) => {
    calls.push(args);
    return results[Math.min(calls.length - 1, results.length - 1)] as Result;
  };
  return { run, calls };
}

test.describe('local D1 helpers: SQLITE_BUSY retry', () => {
  test('recognises the lock errors wrangler prints', () => {
    expect(isSqliteBusy('database is locked: SQLITE_BUSY')).toBe(true);
    expect(isSqliteBusy('Error: SQLITE_BUSY')).toBe(true);
    expect(isSqliteBusy('no such table: users')).toBe(false);
  });

  test('tries again with backoff until the lock is gone', () => {
    const { run, calls } = fakeRun([busy, busy, ok]);
    const waits: number[] = [];
    runWithBusyRetry(['x'], 'step', run, (ms) => waits.push(ms));
    expect(calls).toHaveLength(3);
    expect(waits).toEqual([BUSY_BACKOFF_MS[0], BUSY_BACKOFF_MS[1]]);
  });

  test('gives up after 5 tries and about 5 s of waiting', () => {
    const { run, calls } = fakeRun([busy]);
    const waits: number[] = [];
    expect(() => runWithBusyRetry(['x'], 'step', run, (ms) => waits.push(ms))).toThrow(
      /step failed \(1, attempt 5\)[\s\S]*SQLITE_BUSY/,
    );
    expect(calls).toHaveLength(5);
    const total = waits.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThanOrEqual(4000);
    expect(total).toBeLessThanOrEqual(6000);
  });

  test('fails at once on any other error', () => {
    const { run, calls } = fakeRun([{ status: 1, stdout: 'no such table: users', stderr: '' }]);
    expect(() => runWithBusyRetry(['x'], 'step', run, () => {})).toThrow(/no such table/);
    expect(calls).toHaveLength(1);
  });

  test('stdout counts too (wrangler prints some errors there)', () => {
    const { run, calls } = fakeRun([{ status: 1, stdout: 'SQLITE_BUSY', stderr: '' }, ok]);
    runWithBusyRetry(['x'], 'step', run, () => {});
    expect(calls).toHaveLength(2);
  });
});

test.describe('local D1 helpers: cross-worker lock (BUG-0014)', () => {
  let root: string;
  test.beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'skillquest-lock-test-'));
  });
  test.afterEach(() => rmSync(root, { recursive: true, force: true }));

  test('only one holder at a time; free again after release', () => {
    const dir = join(root, 'd1.lock');
    const a = new DirLock(dir);
    const b = new DirLock(dir);
    expect(a.tryAcquire()).toBe(true);
    expect(b.tryAcquire()).toBe(false);
    a.release();
    expect(existsSync(dir)).toBe(false);
    expect(b.tryAcquire()).toBe(true);
    b.release();
  });

  test('re-entrant for the holder: released only by the outermost release', () => {
    const dir = join(root, 'd1.lock');
    const a = new DirLock(dir);
    expect(a.tryAcquire()).toBe(true);
    expect(a.tryAcquire()).toBe(true);
    a.release();
    expect(new DirLock(dir).tryAcquire()).toBe(false);
    a.release();
    expect(existsSync(dir)).toBe(false);
  });

  test('takes over a lock whose owner process is gone', () => {
    const dir = join(root, 'd1.lock');
    mkdirSync(dir);
    // PIDs above the Linux/Windows maximum never belong to a live process.
    writeFileSync(join(dir, 'owner.json'), JSON.stringify({ pid: 2 ** 30, token: 'x', at: 0 }));
    const a = new DirLock(dir, () => 1000);
    expect(a.tryAcquire()).toBe(true);
    a.release();
  });

  test('never takes over a live owner by age (a slow wrangler call keeps its lock)', () => {
    const dir = join(root, 'd1.lock');
    mkdirSync(dir);
    // The parent process (the test runner) is alive and is not this process.
    writeFileSync(
      join(dir, 'owner.json'),
      JSON.stringify({ pid: process.ppid, token: 'x', at: 0 }),
    );
    expect(new DirLock(dir, () => 10 * LOCK_STALE_MS).tryAcquire()).toBe(false);
    expect(existsSync(join(dir, 'owner.json'))).toBe(true);
  });

  test('takes over a lock with our PID but a token we do not hold (PID reuse)', () => {
    const dir = join(root, 'd1.lock');
    mkdirSync(dir);
    writeFileSync(join(dir, 'owner.json'), JSON.stringify({ pid: process.pid, token: 'x', at: 0 }));
    const a = new DirLock(dir);
    expect(a.tryAcquire()).toBe(true);
    a.release();
  });

  test('takes over a lock without owner file only after the stale limit', () => {
    const dir = join(root, 'd1.lock');
    mkdirSync(dir);
    expect(new DirLock(dir, () => Date.now()).tryAcquire()).toBe(false);
    const late = new DirLock(dir, () => Date.now() + LOCK_STALE_MS + 1_000);
    expect(late.tryAcquire()).toBe(true);
    late.release();
  });

  test('two waiters that both saw a stale lock: only one takes it over', () => {
    const dir = join(root, 'd1.lock');
    mkdirSync(dir);
    writeFileSync(join(dir, 'owner.json'), JSON.stringify({ pid: 2 ** 30, token: 'x', at: 0 }));
    const a = new DirLock(dir);
    const b = new DirLock(dir);
    expect(a.tryAcquire()).toBe(true);
    // b now finds a's fresh lock (live owner): it must neither take it nor delete it.
    expect(b.tryAcquire()).toBe(false);
    expect(existsSync(join(dir, 'owner.json'))).toBe(true);
    // A waiter inside the takeover guard blocks every other takeover.
    a.release();
    mkdirSync(dir);
    writeFileSync(join(dir, 'owner.json'), JSON.stringify({ pid: 2 ** 30, token: 'y', at: 0 }));
    mkdirSync(`${dir}.takeover`);
    expect(b.tryAcquire()).toBe(false);
    rmSync(`${dir}.takeover`, { recursive: true });
    expect(b.tryAcquire()).toBe(true);
    b.release();
  });
});

test.describe('local D1 helpers: API retry on 500/503 (BUG-0014)', () => {
  const res = (status: number) => ({ status: () => status });

  test('retries a 500 (SQLITE_BUSY in the server) until it succeeds', async () => {
    const statuses = [500, 503, 201];
    const waits: number[] = [];
    let calls = 0;
    const out = await retryOnServerError(
      async () => res(statuses[calls++] as number),
      async (ms) => {
        waits.push(ms);
      },
    );
    expect(out.status()).toBe(201);
    expect(waits).toEqual([API_BUSY_BACKOFF_MS[0], API_BUSY_BACKOFF_MS[1]]);
  });

  test('returns 4xx at once and gives up after 5 tries of 500', async () => {
    let calls = 0;
    expect(
      (
        await retryOnServerError(
          async () => (calls++, res(409)),
          async () => {},
        )
      ).status(),
    ).toBe(409);
    expect(calls).toBe(1);
    calls = 0;
    expect(
      (
        await retryOnServerError(
          async () => (calls++, res(500)),
          async () => {},
        )
      ).status(),
    ).toBe(500);
    expect(calls).toBe(5);
  });
});
