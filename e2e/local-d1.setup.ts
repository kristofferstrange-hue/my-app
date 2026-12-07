import { test, expect } from './fixtures';
import { postJson } from './helpers/api';
import { rmSync } from 'node:fs';
import { LOCAL_SEED_CREDENTIALS, isLocalTarget } from './helpers/env';
import { DEFAULT_LOCK_DIR } from './helpers/local-d1';

/**
 * `local-d1` setup project (BUG-0004, TASK-0019; see playwright.config.ts). Runs before the
 * desktop, mobile and tablet projects. Its teardown is the `zero-admin` project
 * (`e2e/setup-redeem.spec.ts`), which Playwright starts only after ALL of those projects have
 * finished. So the window in which the local D1 has no admin never overlaps another spec.
 *
 * This file only checks that the webServer left the seed accounts behind, so a broken seed
 * fails here with one clear message instead of in dozens of specs.
 */

// BUG-0014: no device project has started yet, so a local D1 lock can only be left over from a
// crashed earlier run.
test('no local D1 lock is left from an earlier run', () => {
  test.skip(!isLocalTarget(), 'local D1 only');
  rmSync(DEFAULT_LOCK_DIR, { recursive: true, force: true });
});

test('the local D1 has the seed accounts', async ({ request }) => {
  test.skip(!isLocalTarget(), 'local seed accounts only');
  for (const role of ['admin', 'learner'] as const) {
    const res = await postJson(request, '/api/auth/login', LOCAL_SEED_CREDENTIALS[role]);
    expect(res.status(), `seed ${role} can sign in (npm run db:seed:local)`).toBe(200);
  }
});
