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
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
    {
      // Kids use tablets (docs/testing.md section 7). iPad-sized viewport on Chromium (WebKit is
      // a manual pass during sprint regression).
      name: 'tablet-chromium',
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
        command: isCI
          ? `npm run db:migrate:local && npm run db:seed:local && npx vite preview --port ${port} --strictPort`
          : `npm run db:migrate:local && npm run db:seed:local && npm run dev -- --port ${port}`,
        url: localBaseURL,
        reuseExistingServer: !isCI,
        timeout: 120_000,
        stdout: 'pipe',
      },
});
