import { useEffect, type ReactNode, type Ref, type RefObject } from 'react';
import './game.css';

/**
 * "Got it" after a wrong answer, shared by every game (BUG-0022, BUG-0030).
 *
 * The button used to be `position: sticky` at the bottom of the screen (BUG-0012). On a small
 * screen or with large text it covered the feedback, Otto's line and the explanation. Now it sits
 * in the page flow right after the explanation, and focus goes to the explanation instead:
 *
 *   <WhyRegion ref={whyRef} label={tt('why.title')}>...explanation...</WhyRegion>
 *   {showWhy ? <button className="xx-button game-got-it" ...>Got it</button> : null}
 *
 * The next Tab stop after the explanation is "Got it". The live region around the feedback stays
 * as it was, so screen readers still hear it.
 */

export interface WhyRegionProps {
  /** The explanation's title, already translated (it is also the region's name). */
  label: string;
  ref?: Ref<HTMLDivElement>;
  children: ReactNode;
}

/** The explanation after a wrong answer: a focusable (not tabbable) named region. */
export function WhyRegion({ label, ref, children }: WhyRegionProps) {
  return (
    <div
      ref={ref}
      className="game-why"
      role="region"
      aria-label={label}
      tabIndex={-1}
      data-testid="game-why"
    >
      {children}
    </div>
  );
}

/**
 * Moves focus to the explanation without the browser scrolling it into view (that pushed the
 * picture off the top, BUG-0012). Then, only if needed, scrolls so that the top of the game's
 * picture is at the top of the screen: when the picture's top is out of view, or when the
 * explanation starts below the fold. Below the picture comes the explanation.
 */
export function focusExplanation(why: HTMLElement, picture: HTMLElement | null): void {
  why.focus({ preventScroll: true });
  const target = picture ?? why;
  const view = window.innerHeight;
  const top = target.getBoundingClientRect().top;
  const whyTop = why.getBoundingClientRect().top;
  if (top < 0 || top >= view || whyTop >= view) {
    // Optional call: jsdom (unit tests) has no scrollIntoView.
    target.scrollIntoView?.({ block: 'start' });
  }
}

/**
 * Focus after an answer. Right: "Next" (as before). Wrong: the explanation region, see
 * `focusExplanation`; "Got it" is the next Tab stop.
 */
export function useAnswerFocus(
  answered: boolean,
  wasRight: boolean,
  next: RefObject<HTMLButtonElement | null>,
  why: RefObject<HTMLElement | null>,
  picture: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    if (!answered) return;
    const region = why.current;
    if (wasRight || !region) {
      next.current?.focus();
      return;
    }
    focusExplanation(region, picture.current);
  }, [answered, wasRight, next, why, picture]);
}
