import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright config (owned by devops; specs owned by QA).
 *
 * - Specs live in `e2e/`. Smoke specs live in `e2e/smoke/` and must pass against ANY
 *   environment without seeded data (they only read).
 * - Target: `BASE_URL` env var (staging/production/any URL). When it is unset, Playwright starts
 *   the app itself: `npm run dev` locally, or a production build via `vite preview` in CI
 *   (CI runs `npm run build` first).
 *
 *   npm run test:e2e                                   # local app, desktop + mobile + tablet
 *   BASE_URL=https://skillquest-staging.<sub>.workers.dev npm run test:smoke
 */
const isCI = !!process.env.CI;
const externalBaseURL = process.env.BASE_URL?.replace(/\/+$/, '');
const port = Number(process.env.E2E_PORT ?? (isCI ? 4173 : 5173));
const localBaseURL = `http://localhost:${port}`;
/** Files the device projects skip: they belong to the `local-d1` / `zero-admin` projects. */
const DEVICE_IGNORE = ['setup-redeem.spec.ts', 'helpers/**'];

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  timeout: 30_000,
  reporter: isCI ? [['github'], ['html', { open: 'never' }], ['list']] : [['list']],
  use: {
    baseURL: externalBaseURL ?? localBaseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // BUG-0004, TASK-0019: `e2e/setup-redeem.spec.ts` deletes every local admin for a moment.
    // It runs in `zero-admin`, the teardown of `local-d1`. The three device projects depend on
    // `local-d1`, so Playwright runs `zero-admin` only after all of them have finished, also
    // with `--project=desktop-chromium` alone. Its failure never skips the other projects.
    {
      name: 'local-d1',
      testMatch: ['local-d1.setup.ts', 'helpers/*.test.ts'],
      teardown: 'zero-admin',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'zero-admin',
      testMatch: 'setup-redeem.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'desktop-chromium',
      dependencies: ['local-d1'],
      testIgnore: DEVICE_IGNORE,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-chromium',
      dependencies: ['local-d1'],
      testIgnore: DEVICE_IGNORE,
      use: { ...devices['Pixel 7'] },
    },
    {
      // Kids use tablets (docs/testing.md section 7). iPad-sized viewport on Chromium (WebKit is
      // a manual pass during sprint regression).
      name: 'tablet-chromium',
      dependencies: ['local-d1'],
      testIgnore: DEVICE_IGNORE,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 820, height: 1180 },
        deviceScaleFactor: 2,
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: 'smoke',
      testMatch: 'smoke/**/*.spec.ts',
      grep: /@smoke/,
      retries: 2,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: externalBaseURL
    ? undefined
    : {
        // The local D1 is migrated and seeded (ENH-0002: the login specs sign in as the seed
        // accounts) before the server starts. The seed is local only and idempotent.
        // In CI mode `ensure-dev-vars --build` gives a build made before .dev.vars existed (a
        // fresh worktree) its PIN_PEPPER, so `vite preview` does not answer 500 (TASK-0040).
        command: isCI
          ? `node scripts/ensure-dev-vars.mjs --build && npm run db:migrate:local && npm run db:seed:local && npx vite preview --port ${port} --strictPort`
          : `npm run db:migrate:local && npm run db:seed:local && npm run dev -- --port ${port}`,
        url: localBaseURL,
        reuseExistingServer: !isCI,
        timeout: 120_000,
        stdout: 'pipe',
      },
});
