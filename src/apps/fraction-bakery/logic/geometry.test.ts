import { describe, expect, it } from 'vitest';
import { DENOMS } from './fractions';
import { BAR_WIDTH, barPieces, PIZZA_R, PIZZA_SIZE, pizzaSlices } from './geometry';
import { explain } from './explain';

describe('pizza geometry (ENH-0044)', () => {
  it('d equal wedges covering the whole circle, the first n coloured', () => {
    for (const d of DENOMS)
      for (let n = 1; n < d; n++) {
        const slices = pizzaSlices(n, d);
        expect(slices).toHaveLength(d);
        expect(slices.filter((s) => s.coloured).map((s) => s.index)).toEqual(
          Array.from({ length: n }, (_, i) => i),
        );
        for (const [i, s] of slices.entries()) {
          expect(s.to - s.from).toBeCloseTo(360 / d, 2);
          expect(s.from).toBeCloseTo((360 / d) * i, 2);
        }
        expect(slices.at(-1)!.to).toBeCloseTo(360, 2);
      }
  });

  it('each wedge starts at the centre and its number sits inside it', () => {
    const c = PIZZA_SIZE / 2;
    for (const s of pizzaSlices(3, 8)) {
      expect(s.path.startsWith(`M${c} ${c}L`)).toBe(true);
      expect(s.path.endsWith('Z')).toBe(true);
      const r = Math.hypot(s.label.x - c, s.label.y - c);
      expect(r).toBeLessThan(PIZZA_R);
      // Clockwise from 12 o'clock: the label angle is the middle of the wedge.
      const deg = ((Math.atan2(s.label.x - c, c - s.label.y) * 180) / Math.PI + 360) % 360;
      expect(deg).toBeCloseTo((s.from + s.to) / 2, 1);
    }
  });

  it('a half pizza has two 180 degree wedges', () => {
    const [a, b] = pizzaSlices(1, 2);
    expect(a!.to - a!.from).toBe(180);
    expect(b!.from).toBe(180);
  });
});

describe('bar geometry (ENH-0044)', () => {
  it('d pieces of equal width side by side, the first n coloured', () => {
    for (const d of DENOMS) {
      const pieces = barPieces(2, d);
      expect(pieces).toHaveLength(d);
      const w = pieces[0]!.width;
      for (const [i, p] of pieces.entries()) {
        expect(p.width).toBeCloseTo(w, 2);
        if (i > 0) expect(p.x).toBeCloseTo(pieces[i - 1]!.x + w, 2);
        expect(p.coloured).toBe(i < 2);
        expect(p.label.x).toBeCloseTo(p.x + w / 2, 2);
      }
      expect(pieces.at(-1)!.x + w).toBeLessThanOrEqual(BAR_WIDTH);
    }
  });
});

describe('explain (ENH-0044)', () => {
  it('name: numbered picture, the cut line, the top/bottom line, the swap line only when swapped', () => {
    const q = { kind: 'name', shape: 'pizza', n: 3, d: 8 } as const;
    const why = explain(q, { n: 8, d: 3 });
    expect(why).toEqual({
      type: 'slices',
      shape: 'pizza',
      fraction: { n: 3, d: 8 },
      lines: [
        { key: 'cut.pizza', params: { count: 3, n: 3, d: 8 } },
        { key: 'numbers.pizza', params: {} },
        { key: 'swapped', params: {} },
      ],
    });
    expect(explain(q, { n: 5, d: 8 }).lines.map((l) => l.key)).toEqual([
      'cut.pizza',
      'numbers.pizza',
    ]);
    expect(explain({ ...q, kind: 'pick', shape: 'bar' }, { n: 3, d: 4 }).lines[0]!.key).toBe(
      'cut.bar',
    );
  });

  it('half: the fraction and 1/2 as bars, doubling with whole numbers', () => {
    expect(explain({ kind: 'half', shape: 'pizza', n: 3, d: 8 }, 'gt')).toEqual({
      type: 'bars',
      bars: [
        { n: 3, d: 8 },
        { n: 1, d: 2 },
      ],
      lines: [{ key: 'half.less', params: { n: 3, twice: 6, d: 8 } }],
    });
    expect(explain({ kind: 'half', shape: 'bar', n: 3, d: 5 }).lines[0]!.key).toBe('half.more');
    expect(explain({ kind: 'half', shape: 'bar', n: 5, d: 10 }).lines[0]!.key).toBe('half.exactly');
  });

  it('compare: both as bars plus the rule for each type', () => {
    const c = (n: number, d: number, n2: number, d2: number) =>
      explain({ kind: 'compare', shape: 'bar', n, d, n2, d2 }, 'gt');
    expect(c(3, 8, 5, 8)).toMatchObject({
      type: 'bars',
      bars: [
        { n: 3, d: 8 },
        { n: 5, d: 8 },
      ],
      lines: [{ key: 'rule.sameD' }],
    });
    expect(c(2, 5, 2, 3).lines.map((l) => l.key)).toEqual(['rule.sameN']);
    expect(c(1, 4, 1, 8).lines).toEqual([
      { key: 'rule.sameN', params: {} },
      { key: 'rule.unit', params: { big: 8, small: 4 } },
    ]);
    expect(c(2, 4, 3, 6).lines.map((l) => l.key)).toEqual(['rule.halves']);
  });
});
