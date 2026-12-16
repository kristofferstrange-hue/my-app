import { expect } from 'vitest';

/**
 * Test-only helpers for the shared game UI (imported by the games' App tests, never by app code).
 */

/** The first enabled button after `el` in document order, outside `el`: the next Tab stop. */
export function nextTabStop(root: ParentNode, el: Element): HTMLButtonElement | undefined {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
    (b) =>
      !b.disabled &&
      !el.contains(b) &&
      (el.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
  );
}

/**
 * BUG-0022: after a wrong answer focus is on the explanation region (named by its title), and
 * "Got it" is the next Tab stop. The region sits in the feedback live region, unchanged.
 */
export function expectWhyFocus(root: ParentNode, gotIt: HTMLButtonElement, title?: string): void {
  const why = root.querySelector<HTMLElement>('[data-testid="game-why"]');
  expect(why, 'explanation region').not.toBeNull();
  expect(why!.getAttribute('role')).toBe('region');
  expect(why!.tabIndex).toBe(-1);
  if (title !== undefined) expect(why!.getAttribute('aria-label')).toBe(title);
  expect(why!.closest('[role="status"]'), 'inside the live region').not.toBeNull();
  expect(document.activeElement).toBe(why);
  expect(nextTabStop(root, why!)).toBe(gotIt);
  expect(gotIt.classList.contains('game-got-it')).toBe(true);
  // In the page flow right after the explanation: it ends the live region, "Got it" follows it.
  const status = why!.closest('[role="status"]')!;
  expect(status.lastElementChild).toBe(why);
  expect(status.nextElementSibling).toBe(gotIt);
}

/** After a right answer: "Next" as before (focused, below the answers, no explanation). */
export function expectNextAfterAnswers(root: ParentNode, next: HTMLButtonElement): void {
  expect(document.activeElement).toBe(next);
  expect(root.querySelector('[data-testid="game-why"]')).toBeNull();
  expect(next.classList.contains('game-got-it')).toBe(false);
  const answers = root.querySelector('[role="group"]')!;
  expect(answers.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
}
