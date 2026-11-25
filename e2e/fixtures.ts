import { test as base, expect, type Page, type Response } from '@playwright/test';
import { baseUrl } from './helpers/env';

/**
 * Shared Playwright fixtures. Every spec imports `test` and `expect` from here, not from
 * '@playwright/test', so the target URL and error collection work the same everywhere.
 *
 *   import { test, expect } from '../fixtures';
 */

export interface AppFixtures {
  /** Uncaught page errors (exceptions thrown in the SPA) seen during the test. */
  pageErrors: Error[];
  /**
   * Opens a path of the SPA, asserts the HTTP response is 200 and returns it.
   * Paths are relative to BASE_URL, e.g. gotoApp('/'), gotoApp('/apps/tell-time').
   */
  gotoApp: (path: string) => Promise<Response>;
}

export const test = base.extend<AppFixtures>({
  // Fall back to BASE_URL (or the local dev server) if playwright.config.ts does not set
  // `use.baseURL`. Relative paths in page.goto() and request.get() then always resolve.
  baseURL: async ({ baseURL }, use) => {
    await use(baseURL ?? baseUrl());
  },

  pageErrors: async ({ page }, use) => {
    const errors: Error[] = [];
    const onError = (error: Error) => errors.push(error);
    page.on('pageerror', onError);
    await use(errors);
    page.off('pageerror', onError);
  },

  gotoApp: async ({ page }, use) => {
    await use(async (path: string) => {
      const response = await page.goto(path, { waitUntil: 'load' });
      expect(response, `no response for ${path}`).not.toBeNull();
      const res = response as Response;
      expect(res.status(), `GET ${path} status`).toBe(200);
      return res;
    });
  },
});

export { expect };
export type { Page };
