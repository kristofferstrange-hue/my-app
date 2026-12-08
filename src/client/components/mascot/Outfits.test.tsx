import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OUTFIT_IDS } from '../../../shared/rewards';
import { createI18n } from '../../i18n';
import { FACE_BOX, MASCOT_MOODS, Mascot, OUTFITS, OttoOutfitContext, type MascotProps } from '.';

// ENH-0040: Otto's outfits are SVG layers that never cover his face and never animate.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const i18n = createI18n({ lng: 'en' });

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

function render(props: MascotProps = {}, chosen: string | null = null) {
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <OttoOutfitContext.Provider value={chosen}>
          <Mascot {...props} />
        </OttoOutfitContext.Provider>
      </I18nextProvider>,
    ),
  );
  return container.querySelector('svg')!;
}

/** Every element of the drawing in document (= paint) order. */
const paintOrder = (svg: SVGSVGElement) => [...svg.querySelectorAll('*')];

describe('Otto outfits (ENH-0040)', () => {
  it('has a layer for every outfit on the reward track, and nothing else', () => {
    expect(Object.keys(OUTFITS).sort()).toEqual([...OUTFIT_IDS].sort());
  });

  it.each(OUTFIT_IDS)('%s: renders its layer in every mood, drawn before the face', (id) => {
    for (const mood of MASCOT_MOODS) {
      const svg = render({ mood, outfit: id });
      expect(svg.getAttribute('data-outfit')).toBe(id);
      const layers = svg.querySelectorAll('.mascot__outfit');
      expect(layers).toHaveLength(1);
      const layer = layers[0]!;
      expect(layer.getAttribute('data-outfit-layer')).toBe(id);
      const order = paintOrder(svg);
      const face = svg.querySelector('.mascot__face')!;
      // Painted earlier = underneath: the eyes and mouth always stay on top of the outfit.
      expect(order.indexOf(layer)).toBeLessThan(order.indexOf(face));
      expect(face.children.length).toBeGreaterThanOrEqual(2);
    }
  });

  it.each(OUTFIT_IDS)('%s: its bounding box stays clear of the face', (id) => {
    const [x1, y1, x2, y2] = OUTFITS[id]!.box;
    const [fx1, fy1, fx2, fy2] = FACE_BOX;
    const overlaps = x1 < fx2 && fx1 < x2 && y1 < fy2 && fy1 < y2;
    expect(overlaps).toBe(false);
  });

  it('a hat replaces the cap; other outfits keep it', () => {
    const capBadge = (svg: SVGSVGElement) =>
      [...svg.querySelectorAll('circle')].some(
        (c) => c.getAttribute('cy') === '25.5' && c.getAttribute('r') === '3',
      );
    expect(capBadge(render({ outfit: null }))).toBe(true);
    expect(capBadge(render({ outfit: 'scarf' }))).toBe(true);
    expect(capBadge(render({ outfit: 'captain-hat' }))).toBe(false);
    expect(capBadge(render({ outfit: 'pirate-hat' }))).toBe(false);
  });

  it('no outfit, or an unknown id, looks exactly as before', () => {
    const plain = render({ outfit: null }).innerHTML;
    expect(render({ outfit: 'crown' }).querySelector('.mascot__outfit')).toBeNull();
    expect(render({}).innerHTML).toBe(plain);
  });

  it('wears the signed-in kid’s choice from the context; an explicit prop wins', () => {
    expect(render({}, 'telescope').getAttribute('data-outfit')).toBe('telescope');
    expect(render({ outfit: null }, 'telescope').querySelector('.mascot__outfit')).toBeNull();
    expect(render({}, null).hasAttribute('data-outfit')).toBe(false);
  });

  it('adds no animation: no animated class, and reduced motion still drops mascot--animate', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    for (const id of OUTFIT_IDS) {
      const svg = render({ mood: 'cheer', outfit: id });
      expect(svg.classList.contains('mascot--animate')).toBe(false);
      const layer = svg.querySelector('.mascot__outfit')!;
      const classes = [layer, ...layer.querySelectorAll('*')].map((el) => el.getAttribute('class'));
      expect(classes.filter((c) => c && c !== 'mascot__outfit')).toEqual([]);
    }
  });

  it('uses no external resources and no inline styles (CSP)', () => {
    const html = OUTFIT_IDS.map((id) =>
      renderToStaticMarkup(
        <I18nextProvider i18n={i18n}>
          <Mascot outfit={id} label />
        </I18nextProvider>,
      ),
    ).join('');
    expect(html).not.toMatch(/style=|href=|<image|<script|<foreignObject|url\(/i);
    expect(html).not.toMatch(/https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
  });
});
