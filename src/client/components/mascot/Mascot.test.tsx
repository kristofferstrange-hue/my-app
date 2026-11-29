import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import type { i18n as I18n } from 'i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../i18n';
import {
  MASCOT_MOODS,
  Mascot,
  MascotGreeting,
  resolveMood,
  resolveSize,
  type MascotProps,
} from '.';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A controllable `matchMedia` for `(prefers-reduced-motion: reduce)`. */
function stubReducedMotion(initial: boolean) {
  const listeners = new Set<() => void>();
  const state = { matches: initial };
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query.includes('reduce') && state.matches;
    },
    media: query,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }));
  return {
    set(matches: boolean) {
      state.matches = matches;
      listeners.forEach((fn) => fn());
    },
  };
}

describe('Mascot (ENH-0022)', () => {
  let container: HTMLDivElement;
  let root: Root;
  let i18n: I18n;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    i18n = createI18n({ lng: 'en' });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  function render(props: MascotProps = {}, lng: 'en' | 'nb' = 'en') {
    if (i18n.language !== lng) i18n = createI18n({ lng });
    act(() =>
      root.render(
        <I18nextProvider i18n={i18n}>
          <Mascot {...props} />
        </I18nextProvider>,
      ),
    );
    return container.querySelector('svg')!;
  }

  it('each mood draws its own pose, different in shape and not only colour', () => {
    const shapes = MASCOT_MOODS.map((mood) => {
      const svg = render({ mood });
      expect(svg.getAttribute('data-mood')).toBe(mood);
      // Geometry only: every path, circle and ellipse with its coordinates, no fills.
      return [...svg.querySelectorAll('path, circle, ellipse')]
        .map((el) =>
          ['d', 'cx', 'cy', 'r', 'rx', 'ry'].map((a) => el.getAttribute(a) ?? '').join(','),
        )
        .join('|');
    });
    expect(new Set(shapes).size).toBe(MASCOT_MOODS.length);
  });

  it('defaults to idle; the concept names happy and think are aliases of cheer and help', () => {
    expect(render().getAttribute('data-mood')).toBe('idle');
    expect(render({ mood: 'happy' }).getAttribute('data-mood')).toBe('cheer');
    expect(render({ mood: 'think' }).getAttribute('data-mood')).toBe('help');
    expect(resolveMood('wave')).toBe('wave');
  });

  it('cheer has its arms up, help a thought bubble, wave the waving arm', () => {
    expect(render({ mood: 'cheer' }).querySelector('.mascot__arm-left')).not.toBeNull();
    expect(render({ mood: 'help' }).querySelector('.mascot__bubble')).not.toBeNull();
    expect(render({ mood: 'wave' }).querySelector('.mascot__wave-arm')).not.toBeNull();
    expect(render({ mood: 'idle' }).querySelector('.mascot__wave-arm, .mascot__bubble')).toBeNull();
  });

  it('is square with a fixed viewBox at every size (no layout shift)', () => {
    for (const [size, px] of [
      ['s', 48],
      ['m', 96],
      ['l', 160],
      [72, 72],
    ] as const) {
      const svg = render({ size });
      expect(svg.getAttribute('viewBox')).toBe('0 0 120 120');
      expect(svg.getAttribute('width')).toBe(String(px));
      expect(svg.getAttribute('height')).toBe(String(px));
    }
    expect(resolveSize('m')).toBe(96);
    expect(render().getAttribute('width')).toBe('96');
  });

  it('is decorative by default: hidden from screen readers, no role, not focusable', () => {
    const svg = render({ mood: 'wave' });
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.hasAttribute('role')).toBe(false);
    expect(svg.hasAttribute('aria-label')).toBe(false);
    expect(svg.getAttribute('focusable')).toBe('false');
  });

  it('with `label` it is an image with the translated name for its mood, in en and nb', () => {
    let svg = render({ mood: 'cheer', label: true });
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Otto cheering');
    expect(svg.hasAttribute('aria-hidden')).toBe(false);

    svg = render({ mood: 'wave', label: true }, 'nb');
    expect(svg.getAttribute('aria-label')).toBe('Otto vinker');

    svg = render({ mood: 'help', label: 'Otto says: try again' });
    expect(svg.getAttribute('aria-label')).toBe('Otto says: try again');
  });

  it('animates by default, and a mood change starts the animation again', () => {
    let svg = render({ mood: 'idle' });
    expect(svg.classList.contains('mascot--animate')).toBe(true);
    const before = svg.querySelector('.mascot__pose');
    svg = render({ mood: 'cheer' });
    expect(svg.querySelector('.mascot__pose')).not.toBe(before);
  });

  it('prefers-reduced-motion removes the animation class, also when it changes live', () => {
    const motion = stubReducedMotion(true);
    let svg = render({ mood: 'wave' });
    expect(svg.classList.contains('mascot--animate')).toBe(false);

    act(() => motion.set(false));
    svg = container.querySelector('svg')!;
    expect(svg.classList.contains('mascot--animate')).toBe(true);
  });

  it('animate={false} gives a still picture', () => {
    expect(render({ animate: false }).classList.contains('mascot--animate')).toBe(false);
  });

  it('uses no external resources and no inline styles (CSP)', () => {
    const html = MASCOT_MOODS.map((mood) =>
      renderToStaticMarkup(
        <I18nextProvider i18n={i18n}>
          <Mascot mood={mood} label />
        </I18nextProvider>,
      ),
    ).join('');
    expect(html).not.toMatch(/style=|href=|<image|<script|<foreignObject|url\(/i);
    expect(html).not.toMatch(/https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
  });

  it('MascotGreeting: a decorative Otto and the line as normal text', () => {
    act(() =>
      root.render(
        <I18nextProvider i18n={i18n}>
          <MascotGreeting mood="help">Ahoy!</MascotGreeting>
        </I18nextProvider>,
      ),
    );
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('data-mood')).toBe('help');
    expect(container.querySelector('p.mascot-greeting__line')?.textContent).toBe('Ahoy!');
  });
});
