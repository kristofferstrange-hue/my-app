import { act, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { focusExplanation, useAnswerFocus, WhyRegion } from '.';
import { expectNextAfterAnswers, expectWhyFocus } from './test-helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

/** An element whose top is at `top` px in the viewport, with a spy for scrollIntoView. */
function at(top: number) {
  const el = document.createElement('div');
  el.tabIndex = -1;
  el.getBoundingClientRect = () => ({ top }) as DOMRect;
  const scroll = vi.fn();
  (el as unknown as { scrollIntoView: unknown }).scrollIntoView = scroll;
  container.appendChild(el);
  return { el, scroll };
}

describe('focusExplanation (BUG-0022, BUG-0012)', () => {
  beforeEach(() => {
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(667);
  });

  it('focuses the explanation without letting the browser scroll it into view', () => {
    const why = at(400);
    const focus = vi.spyOn(why.el, 'focus');
    focusExplanation(why.el, at(80).el);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).toBe(why.el);
  });

  it('does not scroll when the picture top and the explanation start are both in view', () => {
    const picture = at(80);
    const why = at(400);
    focusExplanation(why.el, picture.el);
    expect(picture.scroll).not.toHaveBeenCalled();
    expect(why.scroll).not.toHaveBeenCalled();
  });

  it('brings the picture top to the top when the explanation starts below the fold', () => {
    const picture = at(120);
    const why = at(700);
    focusExplanation(why.el, picture.el);
    expect(picture.scroll).toHaveBeenCalledWith({ block: 'start' });
    expect(why.scroll).not.toHaveBeenCalled();
  });

  it('brings the picture top back into view when it was scrolled off the top', () => {
    const picture = at(-50);
    focusExplanation(at(300).el, picture.el);
    expect(picture.scroll).toHaveBeenCalledWith({ block: 'start' });
  });

  it('without a picture, brings the explanation start into view only when needed', () => {
    const below = at(900);
    focusExplanation(below.el, null);
    expect(below.scroll).toHaveBeenCalledWith({ block: 'start' });
    const visible = at(200);
    focusExplanation(visible.el, null);
    expect(visible.scroll).not.toHaveBeenCalled();
  });
});

/** A tiny game: one question, two answers, the shared region and "Got it" / "Next". */
function Game() {
  const [picked, setPicked] = useState<'right' | 'wrong' | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const whyRef = useRef<HTMLDivElement>(null);
  const pictureRef = useRef<HTMLDivElement>(null);
  const wasRight = picked === 'right';
  const showWhy = picked === 'wrong';
  useAnswerFocus(picked !== null, wasRight, nextRef, whyRef, pictureRef);
  const next = (
    <button
      type="button"
      ref={nextRef}
      className={showWhy ? 'game-got-it' : undefined}
      onClick={() => setPicked(null)}
    >
      {showWhy ? 'Got it' : 'Next'}
    </button>
  );
  return (
    <section>
      <div ref={pictureRef}>picture</div>
      <div role="status" aria-live="polite">
        {picked ? <p>{wasRight ? 'Right!' : 'Not quite.'}</p> : null}
        {showWhy ? (
          <WhyRegion ref={whyRef} label="How to think">
            <p>How to think</p>
          </WhyRegion>
        ) : null}
      </div>
      {showWhy ? next : null}
      <div role="group">
        <button type="button" disabled={picked !== null} onClick={() => setPicked('right')}>
          A
        </button>
        <button type="button" disabled={picked !== null} onClick={() => setPicked('wrong')}>
          B
        </button>
      </div>
      {picked && !showWhy ? next : null}
    </section>
  );
}

const button = (text: string) =>
  [...container.querySelectorAll('button')].find((b) => b.textContent === text)!;

describe('useAnswerFocus + WhyRegion (BUG-0022)', () => {
  it('wrong: the named region gets focus, "Got it" is the next Tab stop', () => {
    act(() => root.render(<Game />));
    act(() => button('B').click());
    expectWhyFocus(container, button('Got it'), 'How to think');
  });

  it('right: "Next" gets focus as before', () => {
    act(() => root.render(<Game />));
    act(() => button('A').click());
    expectNextAfterAnswers(container, button('Next'));
  });

  it('the region is focusable from code but not a Tab stop of its own', () => {
    act(() =>
      root.render(
        <WhyRegion label="Remember">
          <p>Remember</p>
        </WhyRegion>,
      ),
    );
    const why = container.querySelector<HTMLElement>('[data-testid="game-why"]')!;
    expect(why.getAttribute('role')).toBe('region');
    expect(why.getAttribute('aria-label')).toBe('Remember');
    expect(why.tabIndex).toBe(-1);
    expect(why.className).toBe('game-why');
  });
});
