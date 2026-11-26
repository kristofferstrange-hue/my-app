import { test, expect } from '../fixtures';
import { expectedVersion } from '../helpers/env';

/**
 * SMOKE SUITE. Runs against any environment:
 *
 *   BASE_URL=https://<app>-staging.<subdomain>.workers.dev npm run test:smoke
 *
 * Rules for smoke specs (see docs/testing.md, "Smoke suite"):
 * - Tag every test with '@smoke'. `npm run test:smoke` selects them with `--grep @smoke`.
 * - Read-only. Never create, change or delete data: this also runs against production.
 * - Fast (whole suite well under a minute) and independent of seed data.
 * - Never trigger rate limits (no wrong-PIN attempts).
 *
 * TODO: smoke checks to add as features land (keep each read-only):
 * - [x] TASK-0002  `/` shows the app name heading (now the login page, see login-page.spec.ts)
 * - [x] TASK-0008  security headers on `/` and `/api/health` (e2e/smoke/security-headers.spec.ts)
 * - [x] BUG-0002   http:// -> https:// 301 on `/` and `/api/health` (e2e/smoke/https-redirect.spec.ts)
 * - [ ] TASK-0008  no third-party requests while loading `/` (all requests same-origin)
 * - [x] TASK-0016  login page renders in en and in nb (set `lang` cookie), `<html lang>` matches
 *                  (e2e/smoke/login-page.spec.ts)
 * - [x] ENH-0002   `GET /api/me` without a cookie returns 401 AUTH_REQUIRED (login-page.spec.ts)
 * - [x] ENH-0002   `POST /api/auth/login` with a foreign Origin returns 403 (login-page.spec.ts)
 * - [ ] ENH-0002   staging only (skip on production): sign in as the QA learner and see the landing page
 * - [ ] ENH-0004   staging only: landing page lists the installed apps
 * - [ ] ENH-0006   "Ask for an account" page renders (do not submit)
 * - [ ] ENH-0007   `GET /api/admin/users` without a cookie returns 401
 * - [ ] ENH-0010   staging only: open /apps/tell-time and see a clock and answer options
 * - [ ] TASK-0003  axe scan of the public page(s) has no serious/critical violations
 *                  (needs devDependency @axe-core/playwright)
 */

test.describe('smoke', () => {
  test(
    'home page loads with HTTP 200 and renders HTML',
    { tag: '@smoke' },
    async ({ gotoApp, page, pageErrors }) => {
      const response = await gotoApp('/');

      expect(response.headers()['content-type'] ?? '').toContain('text/html');
      // The SPA must mount something into the document, and must not throw on load.
      await expect(page.locator('body')).not.toBeEmpty();
      expect(pageErrors, 'uncaught errors in the page').toEqual([]);
    },
  );

  test(
    'home page shows the app name heading (signed out: the login page)',
    { tag: '@smoke' },
    async ({ gotoApp, page }) => {
      await gotoApp('/');

      await expect(page.getByRole('heading', { level: 1 })).toHaveText('SkillQuest');
      await expect(page).toHaveURL(/\/login$/);
    },
  );

  test('GET /api/health returns ok JSON', { tag: '@smoke' }, async ({ request }) => {
    const response = await request.get('/api/health');

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type'] ?? '').toContain('application/json');

    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ status: 'ok', db: 'ok' });
    expect(typeof body.version, 'version is reported').toBe('string');
    expect(body.version).not.toBe('');

    const expected = expectedVersion();
    if (expected) {
      // Accept short or full SHA on either side.
      const version = String(body.version);
      const matches = version.startsWith(expected) || expected.startsWith(version);
      expect(matches, `deployed version "${version}" matches EXPECTED_VERSION "${expected}"`).toBe(
        true,
      );
    }
  });
});
