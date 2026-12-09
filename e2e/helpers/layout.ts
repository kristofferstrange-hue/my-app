import { expect, type Page } from '@playwright/test';

/** The few DOM members the checks use (the e2e tsconfig has no DOM lib). */
type LayoutDoc = {
  document: { documentElement: { scrollWidth: number; clientWidth: number } };
};

type Box = { x: number; y: number; width: number; height: number };

/**
 * ENH-0053 (lifted from `expectLargeTextFits` in `pattern-hunt.spec.ts`, retro sprint 04): the
 * shared button check for large-text layouts. For every visible element matching `selector`:
 * - the page does not scroll sideways;
 * - it is at least 44 x 44 px (a finger-sized target);
 * - it sits inside the screen (`0 .. width`);
 * - its content does not spill out of it (`scrollWidth <= clientWidth`);
 * - it does not overlap any other matched element.
 * At least one element must match. Pair it with `expectWholeWords` for buttons with words.
 *
 *   await expectButtonsFit(page, 'math 320/200', '.m-option', 320);
 */
export async function expectButtonsFit(
  page: Page,
  label: string,
  selector: string,
  width: number,
): Promise<void> {
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const el = (globalThis as unknown as LayoutDoc).document.documentElement;
    return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
  });
  expect(scrollWidth, `${label}: sideways scroll`).toBeLessThanOrEqual(clientWidth);

  const buttons = page.locator(selector).filter({ visible: true });
  const count = await buttons.count();
  expect(count, `${label}: no "${selector}" on screen`).toBeGreaterThan(0);
  const boxes: Box[] = [];
  for (let i = 0; i < count; i++) {
    const button = buttons.nth(i);
    const name = `${label}: "${selector}" ${i + 1}`;
    const b = (await button.boundingBox())!;
    expect(b, `${name} has no box`).not.toBeNull();
    expect(b.height, `${name} is too low`).toBeGreaterThanOrEqual(44);
    expect(b.width, `${name} is too narrow`).toBeGreaterThanOrEqual(44);
    expect(b.x, `${name} starts left of the screen`).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, `${name} ends right of the screen`).toBeLessThanOrEqual(width);
    const spill = await button.evaluate((el) => {
      const e = el as unknown as { scrollWidth: number; clientWidth: number };
      return e.scrollWidth - e.clientWidth;
    });
    expect(spill, `${name}: content wider than the button`).toBeLessThanOrEqual(0);
    boxes.push(b);
  }
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const [a, b] = [boxes[i]!, boxes[j]!];
      const apart =
        a.x + a.width <= b.x + 0.5 ||
        b.x + b.width <= a.x + 0.5 ||
        a.y + a.height <= b.y + 0.5 ||
        b.y + b.height <= a.y + 0.5;
      expect(apart, `${label}: "${selector}" ${i + 1} and ${j + 1} overlap`).toBe(true);
    }
}
