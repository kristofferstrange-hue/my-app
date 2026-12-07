import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/**
 * Accessibility gate (docs/testing.md section 8): no `serious` or `critical` axe violations
 * for the WCAG 2.1 A/AA tags on the current page.
 */
export async function expectNoA11yViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(blocking.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
}

/** The bit of the browser Web Animations API used below (e2e code has no DOM lib). */
type AnimatedDoc = {
  document: {
    getAnimations(): {
      finished: Promise<unknown>;
      effect: { getComputedTiming(): { endTime?: number } } | null;
    }[];
  };
};

/**
 * Waits until every finite CSS animation on the page has ended (BUG-0020). Run it before
 * `expectNoA11yViolations` on screens with an entrance animation: axe measures the colours
 * mid-fade otherwise (the 600 ms level-up `game-pop` starts at opacity 0.4), which fails
 * colour-contrast at random. Endless animations (Otto idling) are left out.
 */
export async function waitForAnimationsToFinish(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const running = (globalThis as unknown as AnimatedDoc).document
      .getAnimations()
      .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity));
    // A cancelled animation rejects `finished`; it is gone either way.
    await Promise.all(running.map((a) => a.finished.catch(() => undefined)));
  });
}
