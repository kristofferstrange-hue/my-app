import { test, expect } from './fixtures';
import { isViteDevServer } from './helpers/security';

/**
 * TASK-0008: proves the shared `cspViolations` fixture really catches a violation, so a green
 * suite means "no CSP violation" and not "nobody was listening". Read-only, safe on any target.
 */

test.describe('content security policy', () => {
  test('an injected inline script is blocked and reported by the fixture', async ({
    gotoApp,
    page,
    cspViolations,
    baseURL,
  }) => {
    test.skip(isViteDevServer(baseURL), 'the Vite dev server sends no CSP (HMR inline scripts)');

    await gotoApp('/');
    const ran = await page.evaluate(async () => {
      // Runs in the browser. The e2e tsconfig has no DOM lib, so type the bits we use.
      type El = { textContent: string };
      const w = globalThis as unknown as Record<string, unknown> & {
        document: { createElement(tag: 'script'): El; head: { appendChild(el: El): void } };
      };
      const script = w.document.createElement('script');
      script.textContent = 'globalThis.__inlineRan = true;';
      w.document.head.appendChild(script);
      await new Promise((resolve) => setTimeout(resolve, 50));
      return w.__inlineRan === true;
    });

    expect(ran, 'inline script must not run').toBe(false);
    // Both channels must have fired: the DOM event and the console message.
    await expect
      .poll(() => ({
        event: cspViolations.some((v) => v.startsWith('script-src')),
        console: cspViolations.some((v) => v.includes('Content Security Policy')),
      }))
      .toEqual({ event: true, console: true });

    // Expected violation: clear it so the fixture's teardown check passes.
    cspViolations.length = 0;
  });
});
