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
 *   npm run test:e2e                                   # local app, desktop + mobile
 *   BASE_URL=https://my-app-staging.<sub>.workers.dev npm run test:smoke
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
      name: 'smoke',
      testMatch: 'smoke/**/*.spec.ts',
      retries: 2,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: externalBaseURL
    ? undefined
    : {
        command: isCI
          ? `npm run db:migrate:local && npx vite preview --port ${port} --strictPort`
          : `npm run dev -- --port ${port}`,
        url: localBaseURL,
        reuseExistingServer: !isCI,
        timeout: 120_000,
        stdout: 'pipe',
      },
});
