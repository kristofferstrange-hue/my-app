import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LevelBadge, StarRating, StreakCounter } from '.';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** `matchMedia` answering `(prefers-reduced-motion: reduce)` with `reduced`. */
function stubReducedMotion(reduced: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce') && reduced,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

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
  vi.unstubAllGlobals();
});

const render = (node: ReactNode) => act(() => root.render(node));
const $ = (sel: string) => container.querySelector(sel);

describe('LevelBadge (ENH-0012)', () => {
  it('reads as "Level 3, 240 XP" (the comma is for screen readers only)', () => {
    render(<LevelBadge level="Level 3" xp="240 XP" />);
    const badge = $('[data-testid="game-level-badge"]')!;
    expect(badge.textContent).toBe('Level 3, 240 XP');
    expect(badge.querySelector('.game-sr-only')!.textContent).toBe(', ');
    expect(badge.querySelector('.game-level-badge__xp')!.textContent).toBe('240 XP');
  });

  it('shows the level alone without XP', () => {
    render(<LevelBadge level="Nivå 2" />);
    expect($('[data-testid="game-level-badge"]')!.textContent).toBe('Nivå 2');
  });

  it('pops on a level-up, but not with reduced motion', () => {
    stubReducedMotion(false);
    render(<LevelBadge level="Level 4" animate />);
    expect($('.game-level-badge--animate')).not.toBeNull();
    stubReducedMotion(true);
    act(() => root.unmount());
    root = createRoot(container);
    render(<LevelBadge level="Level 4" animate />);
    expect($('.game-level-badge--animate')).toBeNull();
    expect($('.game-level-badge')).not.toBeNull();
  });
});

describe('StarRating (ENH-0012)', () => {
  it('is one image with the label; the stars themselves are hidden (announced once)', () => {
    render(<StarRating stars={2} label="2 of 3 stars" />);
    const img = $('[data-testid="game-stars"]')!;
    expect(img.getAttribute('role')).toBe('img');
    expect(img.getAttribute('aria-label')).toBe('2 of 3 stars');
    expect(img.textContent).toBe('');
    const stars = [...img.querySelectorAll('svg')];
    expect(stars).toHaveLength(3);
    expect(stars.every((s) => s.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(stars.map((s) => s.classList.contains('game-star--on'))).toEqual([true, true, false]);
    // Only one element in the tree has an accessible name.
    expect(container.querySelectorAll('[aria-label]')).toHaveLength(1);
  });

  it('clamps out-of-range values', () => {
    render(<StarRating stars={7} label="x" />);
    expect($('[data-testid="game-stars"]')!.getAttribute('data-stars')).toBe('3');
    render(<StarRating stars={-1} label="x" />);
    expect($('[data-testid="game-stars"]')!.getAttribute('data-stars')).toBe('0');
    render(<StarRating stars={Number.NaN} label="x" />);
    expect(container.querySelectorAll('.game-star--on')).toHaveLength(0);
  });
});

describe('StreakCounter (ENH-0012)', () => {
  it('shows the translated text; the flame is decorative', () => {
    stubReducedMotion(false);
    render(<StreakCounter count={3} label="3 på rad!" />);
    const streak = $('[data-testid="game-streak"]')!;
    expect(streak.textContent).toBe('3 på rad!');
    expect(streak.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(streak.classList.contains('game-streak--animate')).toBe(true);
  });

  it('does not animate with reduced motion', () => {
    stubReducedMotion(true);
    render(<StreakCounter count={4} label="4 in a row!" />);
    expect($('[data-testid="game-streak"]')!.classList.contains('game-streak--animate')).toBe(
      false,
    );
  });
});
