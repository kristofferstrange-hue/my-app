import { expect, type Page } from '@playwright/test';

/** The few DOM members the mid-word check uses (the e2e tsconfig has no DOM lib). */
type WordRect = { width: number; left: number; right: number; bottom: number };
type WordNode = {
  textContent: string | null;
  parentElement: WordElement | null;
};
type WordElement = {
  clientWidth: number;
  textContent: string | null;
  style: { whiteSpace: string };
  appendChild(child: WordElement): void;
  remove(): void;
  getBoundingClientRect(): WordRect;
};
type WordDoc = {
  createTreeWalker(root: WordElement, whatToShow: number): { nextNode(): WordNode | null };
  createRange(): {
    setStart(node: WordNode, offset: number): void;
    setEnd(node: WordNode, offset: number): void;
    getClientRects(): ArrayLike<WordRect>;
  };
  createElement(tag: string): WordElement;
};
type WordWindow = {
  document: WordDoc & { documentElement: { clientWidth: number } };
};

/**
 * BUG-0019, BUG-0021, BUG-0025: words in these labels wrap only between words and stay inside
 * their element.
 * - A word whose parts sit on two lines is a mid-word break, unless the word alone is wider than
 *   the whole screen (then breaking it is the only way to avoid sideways scroll). Round 2: the
 *   old exception ("wider than the element's content box") let "Premien|e mine" and
 *   "Lær klokk|a" pass. A word that fits on the screen needs a box wide enough for it (or a
 *   smaller font): the layout has to change, not the test.
 * - A word that sticks out of its element's border box (text overflowing a pill) also fails.
 * A hyphen in the text ("Anker-klistremerke") is a normal place to wrap, so the parts on each
 * side count as separate words.
 */
export async function expectWholeWords(page: Page, label: string, selector: string) {
  const broken = await page.locator(selector).evaluateAll((elements) => {
    const win = globalThis as unknown as WordWindow;
    const doc = win.document;
    const SHOW_TEXT = 4;
    const found: string[] = [];
    const screen = doc.documentElement.clientWidth;
    for (const el of elements as unknown as WordElement[]) {
      if (el.clientWidth === 0) continue; // not rendered
      const box = el.getBoundingClientRect();
      const walker = doc.createTreeWalker(el, SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent ?? '';
        for (const match of text.matchAll(/[^\s\-‐]+/g)) {
          const range = doc.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0);
          const where = `"${match[0]}" in "${el.textContent?.trim()}"`;
          if (rects.some((r) => r.left < box.left - 1 || r.right > box.right + 1)) {
            found.push(`${where} sticks out of its box`);
          }
          const lines = new Set(rects.map((r) => Math.round(r.bottom)));
          if (lines.size < 2 || !node.parentElement) continue;
          const probe = doc.createElement('span');
          probe.style.whiteSpace = 'nowrap';
          probe.textContent = match[0];
          node.parentElement.appendChild(probe);
          const width = probe.getBoundingClientRect().width;
          probe.remove();
          if (width <= screen) found.push(`${where} is split (${Math.round(width)} px word)`);
        }
      }
    }
    return found;
  });
  expect(broken, `${label}: words split or sticking out though they fit on screen`).toEqual([]);
}
