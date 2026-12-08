import { expect, type Page } from '@playwright/test';

/** The few DOM members the mid-word check uses (the e2e tsconfig has no DOM lib). */
type WordRect = { width: number; bottom: number };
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
  document: WordDoc;
  getComputedStyle(el: WordElement): { paddingLeft: string; paddingRight: string };
};

/**
 * BUG-0019, BUG-0021: words in these labels wrap only between words. A word whose parts sit on
 * two lines is a mid-word break, unless the word alone is wider than the element's content box
 * (then breaking it is the only way to avoid sideways scroll). A hyphen in the text ("Anker-
 * klistremerke") is a normal place to wrap, so the parts on each side count as separate words.
 */
export async function expectWholeWords(page: Page, label: string, selector: string) {
  const broken = await page.locator(selector).evaluateAll((elements) => {
    const win = globalThis as unknown as WordWindow;
    const doc = win.document;
    const SHOW_TEXT = 4;
    const found: string[] = [];
    for (const el of elements as unknown as WordElement[]) {
      if (el.clientWidth === 0) continue; // not rendered
      const pad = win.getComputedStyle(el);
      const room = el.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
      const walker = doc.createTreeWalker(el, SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent ?? '';
        for (const match of text.matchAll(/[^\s\-‐]+/g)) {
          const range = doc.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          const lines = new Set(
            Array.from(range.getClientRects())
              .filter((r) => r.width > 0)
              .map((r) => Math.round(r.bottom)),
          );
          if (lines.size < 2 || !node.parentElement) continue;
          const probe = doc.createElement('span');
          probe.style.whiteSpace = 'nowrap';
          probe.textContent = match[0];
          node.parentElement.appendChild(probe);
          const width = probe.getBoundingClientRect().width;
          probe.remove();
          if (width <= room) found.push(`"${match[0]}" in "${el.textContent?.trim()}"`);
        }
      }
    }
    return found;
  });
  expect(broken, `${label}: words broken in the middle although they fit`).toEqual([]);
}
