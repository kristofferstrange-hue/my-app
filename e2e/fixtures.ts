import {
  test as base,
  expect,
  type ConsoleMessage,
  type Page,
  type Response,
} from '@playwright/test';
import { baseUrl, isLocalTarget } from './helpers/env';

/** A random address from the 198.18.0.0/15 benchmarking range (never a real client). */
function randomTestIp(): string {
  const n = Math.floor(Math.random() * 2 ** 17);
  return `198.${18 + (n >> 16)}.${(n >> 8) & 255}.${n & 255}`;
}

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
  /**
   * Content-Security-Policy violations seen during the test (TASK-0008). Automatic: every test
   * fails at teardown if this is not empty. Collected from `securitypolicyviolation` events in
   * every frame and from console messages that mention "Content Security Policy".
   * A spec that provokes a violation on purpose may inspect and then clear it (`length = 0`).
   */
  cspViolations: string[];
}

/** Name of the page binding the init script reports `securitypolicyviolation` events to. */
const CSP_BINDING = '__e2eReportCspViolation';

/** The parts of a `SecurityPolicyViolationEvent` the fixture reports. */
interface CspViolationEvent {
  effectiveDirective: string;
  blockedURI: string;
  sourceFile: string;
  documentURI: string;
  lineNumber: number;
}

/** Browser globals used inside the init script (the e2e tsconfig has no DOM lib). */
type BrowserGlobals = Record<string, unknown> & {
  document: {
    addEventListener(type: 'securitypolicyviolation', cb: (e: CspViolationEvent) => void): void;
  };
};

export const test = base.extend<AppFixtures>({
  // Fall back to BASE_URL (or the local dev server) if playwright.config.ts does not set
  // `use.baseURL`. Relative paths in page.goto() and request.get() then always resolve.
  baseURL: async ({ baseURL }, use) => {
    await use(baseURL ?? baseUrl());
  },

  // Rate limits (ENH-0003) count failed sign-ins per client, keyed on CF-Connecting-IP. Locally
  // every test comes from the same machine, so the whole suite would share one budget of 20
  // failures and lock itself out. Give each test its own made-up client address on LOCAL
  // targets only. On Cloudflare the edge overwrites this header, so it would do nothing there.
  extraHTTPHeaders: async ({ extraHTTPHeaders }, use) => {
    if (!isLocalTarget()) return use(extraHTTPHeaders);
    await use({ ...extraHTTPHeaders, 'cf-connecting-ip': randomTestIp() });
  },

  pageErrors: async ({ page }, use) => {
    const errors: Error[] = [];
    const onError = (error: Error) => errors.push(error);
    page.on('pageerror', onError);
    await use(errors);
    page.off('pageerror', onError);
  },

  cspViolations: [
    async ({ page }, use) => {
      const violations: string[] = [];
      await page.exposeBinding(CSP_BINDING, (_source, violation: string) => {
        violations.push(violation);
      });
      await page.addInitScript((binding) => {
        // Runs in the browser. The e2e tsconfig has no DOM lib, so type the bits we use.
        const browser = globalThis as unknown as BrowserGlobals;
        browser.document.addEventListener('securitypolicyviolation', (event) => {
          const report = browser[binding] as ((v: string) => void) | undefined;
          report?.(
            `${event.effectiveDirective} blocked ${event.blockedURI || '(inline)'}` +
              ` at ${event.sourceFile || event.documentURI}:${event.lineNumber}`,
          );
        });
      }, CSP_BINDING);
      const onConsole = (message: ConsoleMessage) => {
        if (message.text().includes('Content Security Policy')) violations.push(message.text());
      };
      page.on('console', onConsole);

      await use(violations);

      page.off('console', onConsole);
      expect(violations, 'Content-Security-Policy violations').toEqual([]);
    },
    { auto: true },
  ],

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
