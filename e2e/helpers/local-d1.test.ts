import { expect, test } from '@playwright/test';
import { BUSY_BACKOFF_MS, isSqliteBusy, runWithBusyRetry } from './local-d1';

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
