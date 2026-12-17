import { describe, expect, it } from 'vitest';
import { DENOMS } from './fractions';
import {
  BAR_HEIGHT,
  BAR_WIDTH,
  barCutLines,
  barPieces,
  HUNDRED_SIZE,
  hundredOutline,
  hundredSquares,
  PIZZA_R,
  PIZZA_SIZE,
  pizzaCutLines,
  pizzaSlices,
  SQUARE,
  tenthLines,
} from './geometry';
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

describe('cut lines (ENH-0048)', () => {
  it('pizza: d * (k - 1) lines from the centre to the rim, never on a slice edge', () => {
    const c = PIZZA_SIZE / 2;
    const lines = pizzaCutLines(4, 2);
    expect(lines).toHaveLength(4);
    for (const l of lines) {
      expect([l.x1, l.y1]).toEqual([c, c]);
      expect(Math.hypot(l.x2 - c, l.y2 - c)).toBeCloseTo(PIZZA_R, 2);
    }
    // 1/4 cut into 2: the new lines sit at 45, 135, 225 and 315 degrees.
    expect(lines[0]!.x2).toBeCloseTo(c + PIZZA_R * Math.SQRT1_2, 2);
    // 3 slices cut into 4: 9 new lines, none on a slice edge (0, 120, 240 degrees).
    const cuts = pizzaCutLines(3, 4);
    expect(cuts).toHaveLength(9);
    const angle = (l: { x2: number; y2: number }) =>
      (((Math.atan2(l.x2 - c, c - l.y2) * 180) / Math.PI + 360) % 360).toFixed(1);
    const edges = pizzaSlices(1, 3).map((s) => s.from.toFixed(1));
    expect(edges).toEqual(['0.0', '120.0', '240.0']);
    for (const l of cuts) expect(edges).not.toContain(angle(l));
    expect(cuts.map(angle)).toContain('30.0');
  });

  it('bar: upright lines inside the bar, between the piece edges', () => {
    const lines = barCutLines(3, 4);
    expect(lines).toHaveLength(9);
    const edges = barPieces(1, 3).map((p) => p.x);
    for (const l of lines) {
      expect(l.x1).toBe(l.x2);
      expect(l.y2).toBeLessThan(BAR_HEIGHT);
      expect(edges.some((x) => Math.abs(x - l.x1) < 0.01)).toBe(false);
    }
    // 4 px padding, then a quarter of the inner width.
    expect(barCutLines(2, 2)[0]!.x1).toBeCloseTo(4 + (BAR_WIDTH - 8) / 4, 2);
  });
});

describe('explain equal fractions and simplest form (ENH-0048)', () => {
  it('equiv: both pictures (the finer one cut into k), the equation and the cut line', () => {
    const why = explain({ kind: 'equiv', shape: 'pizza', n: 2, d: 4, k: 2, blank: 'n' });
    expect(why).toEqual({
      type: 'cut',
      shape: 'pizza',
      pictures: [
        { fraction: { n: 2, d: 4 }, cut: 1 },
        { fraction: { n: 4, d: 8 }, cut: 2 },
      ],
      equation: { from: { n: 2, d: 4 }, op: 'times', k: 2, to: { n: 4, d: 8 } },
      lines: [{ key: 'cutEvery', params: { k: 2 } }],
    });
  });

  it('simplify: divide by the gcd; 12/16 for 6/8 adds "you can still divide by 4"', () => {
    const q = { kind: 'simplify' as const, shape: 'bar' as const, n: 6, d: 8 };
    expect(explain(q, { n: 3, d: 8 })).toMatchObject({
      pictures: [
        { fraction: { n: 6, d: 8 }, cut: 2 },
        { fraction: { n: 3, d: 4 }, cut: 1 },
      ],
      equation: { from: { n: 6, d: 8 }, op: 'divide', k: 2, to: { n: 3, d: 4 } },
      lines: [{ key: 'divide', params: { g: 2 } }],
    });
    expect(explain(q, { n: 12, d: 16 }).lines).toEqual([
      { key: 'divide', params: { g: 2 } },
      { key: 'still', params: { g: 4 } },
    ]);
  });
});

describe('the 100-square chocolate bar (ENH-0049)', () => {
  it('100 equal squares in 10 columns, the first h coloured column by column', () => {
    const sq = hundredSquares(75);
    expect(sq).toHaveLength(100);
    expect(sq.filter((s) => s.coloured)).toHaveLength(75);
    // 7 whole columns (tenths) and the top 5 squares of the 8th.
    expect(sq.filter((s) => s.coloured && s.column < 7)).toHaveLength(70);
    expect(sq.filter((s) => s.coloured && s.column === 7).map((s) => s.row)).toEqual([
      0, 1, 2, 3, 4,
    ]);
    expect(sq.filter((s) => s.column >= 8).every((s) => !s.coloured)).toBe(true);
    expect(SQUARE * 10).toBeLessThanOrEqual(HUNDRED_SIZE);
    expect(new Set(sq.map((s) => `${s.column},${s.row}`)).size).toBe(100);
    expect(tenthLines()).toHaveLength(9);
  });

  it('the thick outline follows whole columns, then the part column', () => {
    expect(hundredOutline(40)).toBe('M5 5H85V205H5Z');
    expect(hundredOutline(75)).toBe('M5 5H165V105H145V205H5Z');
    expect(hundredOutline(7)).toBe('M5 5H25V145H5V205H5Z');
  });
});

describe('explain percent and decimals (ENH-0049)', () => {
  const bar = { shape: 'bar' as const };

  it('percent: the bar with h squares, counted as hundredths, "percent means out of 100"', () => {
    expect(explain({ ...bar, kind: 'toPercent', n: 3, d: 4 }, 34)).toEqual({
      type: 'hundred',
      fraction: { n: 3, d: 4 },
      h: 75,
      lines: [
        { key: 'hundred', params: { count: 75, h: 75 } },
        { key: 'percentMeans', params: {} },
      ],
    });
    expect(explain({ ...bar, kind: 'fromPercent', n: 1, d: 100 }, { n: 1, d: 10 }).lines).toEqual([
      { key: 'hundred', params: { count: 1, h: 1 } },
      { key: 'percentMeans', params: {} },
    ]);
  });

  it('decimal: "0.4 is 40 hundredths", and the slip line only for the tenths/hundredths slip', () => {
    const q = { ...bar, kind: 'toDecimal' as const, n: 2, d: 5 };
    expect(explain(q, 4).lines).toEqual([
      { key: 'hundred', params: { count: 40, h: 40 } },
      { key: 'decimalIs', params: { count: 40, h: 40 } },
      { key: 'slip', params: { count: 4, wrong: 4 } },
    ]);
    expect(explain(q, 60).lines.map((l) => l.key)).toEqual(['hundred', 'decimalIs']);
    const from = { ...bar, kind: 'fromDecimal' as const, n: 1, d: 10 };
    expect(explain(from, { n: 1, d: 100 }).lines.at(-1)).toEqual({
      key: 'slip',
      params: { count: 1, wrong: 1 },
    });
    expect(explain(from, { n: 1, d: 5 }).lines.map((l) => l.key)).toEqual(['hundred', 'decimalIs']);
    const tiny = { ...bar, kind: 'toDecimal' as const, n: 7, d: 100 };
    expect(explain(tiny, 70).lines.at(-1)).toEqual({
      key: 'slip',
      params: { count: 70, wrong: 70 },
    });
  });
});
