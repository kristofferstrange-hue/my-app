import { describe, expect, it } from 'vitest';
import en from '../i18n/en.json';
import fr from '../i18n/fr.json';
import nb from '../i18n/nb.json';
import { ALL_CODES } from './europe';
import { FLAG_LOOKALIKES } from './flagLookalikes';
import { COLOUR_NAMES, FLAGS, clipToConvex, flagOf, shieldPolygon, star } from './flags';

const EMBLEMS = [
  'AL',
  'AD',
  'BA',
  'BY',
  'HR',
  'CY',
  'LI',
  'MT',
  'MD',
  'ME',
  'MK',
  'PT',
  'SM',
  'RS',
  'SK',
  'SI',
  'ES',
  'VA',
];

describe('the flags of Europe (ENH-0050, ADR-0006)', () => {
  it('every country of ENH-0045 has a flag, and there are no others', () => {
    expect(Object.keys(FLAGS).sort()).toEqual([...ALL_CODES].sort());
    for (const code of ALL_CODES) expect(flagOf(code)!.shapes.length).toBeGreaterThan(0);
  });

  it('the ~18 emblem flags are marked as such', () => {
    expect(ALL_CODES.filter((c) => flagOf(c)!.emblem).sort()).toEqual([...EMBLEMS].sort());
  });

  it.each(ALL_CODES)('%s: proportions, colours and shapes are sane', (code) => {
    const f = flagOf(code)!;
    expect(f.w / f.h).toBeGreaterThanOrEqual(1); // CH and VA are square, the rest wider
    expect(f.w / f.h).toBeLessThanOrEqual(2);
    expect(f.colours.length).toBeGreaterThan(0);
    for (const c of f.colours) expect(COLOUR_NAMES).toContain(c);
    // The first shape covers the whole flag (a field or the first stripe starts at 0, 0).
    const first = f.shapes[0]!;
    expect(first.t).toBe('r');
    for (const s of f.shapes) {
      const colours = [s.f, 's' in s ? s.s : undefined].filter(Boolean) as string[];
      for (const c of colours) expect(c).toMatch(/^(#[0-9a-f]{6}|none)$/);
      if (s.t === 'p') expect(s.d).toMatch(/^M[-\d.,MLQCZHVhvzlq\s]+$/);
    }
  });

  it('no two flags without an emblem share layout and colours (the hint needs a difference)', () => {
    const seen = new Map<string, string>();
    for (const code of ALL_CODES) {
      const f = flagOf(code)!;
      if (f.emblem) continue;
      const key = `${f.layout}:${f.colours.join(',')}`;
      expect(seen.get(key), `${code} looks like ${seen.get(key)}`).toBeUndefined();
      seen.set(key, code);
    }
  });

  it('the look-alike groups use known codes only', () => {
    for (const group of FLAG_LOOKALIKES) {
      expect(group.length).toBeGreaterThanOrEqual(2);
      for (const c of group) expect(ALL_CODES).toContain(c);
    }
  });

  it.each([
    ['en', en],
    ['nb', nb],
    ['fr', fr],
  ] as const)('every colour name is translated in %s', (_, cat) => {
    expect(Object.keys(cat.colour).sort()).toEqual([...COLOUR_NAMES].sort());
  });
});

/** The vertices of every subpath of a path of M/L/Z commands. */
const subpaths = (d: string): [number, number][][] =>
  d
    .split('M')
    .filter(Boolean)
    .map((sub) =>
      sub
        .replace(/Z$/, '')
        .split('L')
        .map((pt) => pt.split(',').map(Number) as [number, number]),
    );

const pathsOf = (code: string) =>
  flagOf(code)!.shapes.filter((s) => s.t === 'p') as { d: string; f: string; s?: string }[];

describe('flag emblems (BUG-0040)', () => {
  it('star() keeps 5 points by default and draws 6 on request, all tips at radius r', () => {
    expect(subpaths(star(10, 10, 2))[0]).toHaveLength(10);
    const six = subpaths(star(10, 10, 2, 6))[0]!;
    expect(six).toHaveLength(12);
    six
      .filter((_, i) => i % 2 === 0)
      .forEach(([x, y]) => expect(Math.hypot(x - 10, y - 10)).toBeCloseTo(2, 1));
  });

  it('Slovenia: the three yellow stars in the shield have 6 points', () => {
    const stars = pathsOf('SI').find((p) => p.f === '#ffdd00')!;
    const parts = subpaths(stars.d);
    expect(parts).toHaveLength(3);
    for (const part of parts) expect(part).toHaveLength(12);
  });

  it('Croatia: every red chequer field lies inside the shield outline', () => {
    // The shield of croatia(): x 16.5..23.5, top 6, height 8.6; the sides curve from y 11.16.
    const [x0, y0, w, h] = [16.5, 6, 7, 8.6];
    const side = y0 + h * 0.6;
    /** Half-width of the true (curved) shield at height y. */
    const half = (y: number) => {
      if (y <= side) return w / 2;
      // Right curve: (x0+w, side) -> control (x0+w, y0+h) -> (x0+w/2, y0+h); bisect y(t) = y.
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 40; i++) {
        const m = (lo + hi) / 2;
        const yy = (1 - m) ** 2 * side + 2 * (1 - m) * m * (y0 + h) + m * m * (y0 + h);
        if (yy < y) lo = m;
        else hi = m;
      }
      const m = (lo + hi) / 2;
      const xx = (1 - m) ** 2 * (x0 + w) + 2 * (1 - m) * m * (x0 + w) + m * m * (x0 + w / 2);
      return xx - (x0 + w / 2);
    };
    const chequer = pathsOf('HR').find((p) => p.f === '#ff0000' && !p.s)!;
    const fields = subpaths(chequer.d);
    expect(fields).toHaveLength(13); // 5 x 5, red on the even squares
    for (const field of fields)
      for (const [x, y] of field) {
        expect(y).toBeGreaterThanOrEqual(y0 - 0.01);
        expect(y).toBeLessThanOrEqual(y0 + h + 0.01);
        // Coordinates are rounded to 0.01; near the flat bottom of the point that moves y a
        // little, so measure the shield 0.01 higher.
        expect(Math.abs(x - (x0 + w / 2))).toBeLessThanOrEqual(half(y - 0.01) + 0.01);
      }
    // The outline is drawn on top of the chequer.
    const shapes = flagOf('HR')!.shapes;
    const outline = shapes.findIndex((s) => s.t === 'p' && s.f === 'none');
    expect(outline).toBeGreaterThan(shapes.indexOf(chequer as never));
  });

  it('clipToConvex cuts a square to the shield and drops one outside it', () => {
    const outline = shieldPolygon(0, 0, 10, 10);
    expect(
      clipToConvex(
        [
          [0, 0],
          [5, 0],
          [5, 5],
          [0, 5],
        ],
        outline,
      ),
    ).toBe('M0,0L5,0L5,5L0,5Z');
    expect(
      clipToConvex(
        [
          [20, 20],
          [21, 20],
          [21, 21],
          [20, 21],
        ],
        outline,
      ),
    ).toBe('');
    // The bottom-left corner of the shield is cut off.
    const corner = subpaths(
      clipToConvex(
        [
          [0, 8],
          [2, 8],
          [2, 10],
          [0, 10],
        ],
        outline,
      ),
    )[0]!;
    expect(corner.some(([x, y]) => x === 0 && y === 10)).toBe(false);
  });

  it('Moldova: an eagle with spread wings, a head with beak and cross, the shield on its chest', () => {
    const md = flagOf('MD')!;
    const emblem = md.shapes.slice(3); // after the 3 stripes
    // Still simple: flat colours, few shapes.
    expect(emblem.length).toBeLessThanOrEqual(12);
    // Wings, tail and talons are mirrored around the middle of the flag.
    const mirrored = pathsOf('MD').filter((s) => (s as { m?: number }).m === 20);
    expect(mirrored.length).toBeGreaterThanOrEqual(3);
    // Spread wings: the wing (drawn first) reaches far out from the body.
    const wing = subpaths(mirrored[0]!.d)[0]!;
    expect(Math.min(...wing.map(([x]) => x))).toBeLessThan(15);
    // A gold cross (a 12-corner outline) and the red shield.
    const cross = pathsOf('MD').find((p) => p.f === '#ffd200')!;
    expect(subpaths(cross.d)[0]).toHaveLength(12);
    expect(pathsOf('MD').some((p) => p.f === '#cc092f')).toBe(true);
    // Everything stays on the yellow middle stripe (x 13.33..26.67).
    for (const s of emblem)
      if (s.t === 'p')
        for (const part of subpaths(s.d.replace(/Q[^L]*?(?=L|Z|$)/g, '')))
          for (const [x] of part) if (!Number.isNaN(x)) expect(Math.abs(x - 20)).toBeLessThan(6.67);
  });
});
