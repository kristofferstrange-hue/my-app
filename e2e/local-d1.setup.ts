import { test, expect } from './fixtures';
import { postJson } from './helpers/api';
import { LOCAL_SEED_CREDENTIALS, isLocalTarget } from './helpers/env';

/**
 * `local-d1` setup project (BUG-0004, TASK-0019; see playwright.config.ts). Runs before the
 * desktop, mobile and tablet projects. Its teardown is the `zero-admin` project
 * (`e2e/setup-redeem.spec.ts`), which Playwright starts only after ALL of those projects have
 * finished. So the window in which the local D1 has no admin never overlaps another spec.
 *
 * This file only checks that the webServer left the seed accounts behind, so a broken seed
 * fails here with one clear message instead of in dozens of specs.
 */

test('the local D1 has the seed accounts', async ({ request }) => {
  test.skip(!isLocalTarget(), 'local seed accounts only');
  for (const role of ['admin', 'learner'] as const) {
    const res = await postJson(request, '/api/auth/login', LOCAL_SEED_CREDENTIALS[role]);
    expect(res.status(), `seed ${role} can sign in (npm run db:seed:local)`).toBe(200);
  }
});
