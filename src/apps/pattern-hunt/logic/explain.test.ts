import { describe, expect, it } from 'vitest';
import en from '../i18n/en.json';
import { explain, signed, type Explanation, type NumberExplanation } from './explain';
import {
  COLOUR_BLOCKS,
  makeRound,
  MAX_LEVEL,
  nextOf,
  SHAPE_BLOCKS,
  seededRng,
  type Pattern,
} from './patterns';

const numbers = (e: Explanation): NumberExplanation => {
  if (e.type !== 'numbers') throw new Error('expected numbers');
  return e;
};

describe('explain: jumps, rule and equation per kind', () => {
  const table: [Pattern, string[], string, Record<string, number>, string][] = [
    [{ kind: 'add', a: 2, b: 3 }, ['+3', '+3', '+3', '+3', '+3'], 'more', { d: 3 }, '14 + 3 = 17'],
    [{ kind: 'sub', a: 50, b: 5 }, ['−5', '−5', '−5', '−5', '−5'], 'less', { d: 5 }, '30 − 5 = 25'],
    [{ kind: 'mul', a: 3, b: 2 }, ['×2', '×2', '×2', '×2', '×2'], 'times', { r: 2 }, '48 × 2 = 96'],
    [{ kind: 'half', a: 96, b: 0 }, [': 2', ': 2', ': 2', ': 2', ': 2'], 'half', {}, '6 : 2 = 3'],
    [{ kind: 'square', a: 1, b: 0 }, ['+3', '+5', '+7', '+9', '+11'], 'square', {}, '6 × 6 = 36'],
    [
      { kind: 'alt', a: 10, b: 5, c: 2 },
      ['+5', '−2', '+5', '−2', '+5'],
      'alt',
      { a: 5, b: 2 },
      '16 + 5 = 21',
    ],
    [{ kind: 'grow', a: 3, b: 1 }, ['+1', '+2', '+3', '+4', '+5'], 'grow', {}, '13 + 5 = 18'],
    [{ kind: 'fib', a: 2, b: 3 }, ['+1', '+2', '+3', '+5', '+8'], 'fib', {}, '8 + 13 = 21'],
    [
      { kind: 'dbl1', a: 1, b: 0 },
      ['×2 +1', '×2 +1', '×2 +1', '×2 +1', '×2 +1'],
      'dbl1',
      {},
      '31 × 2 + 1 = 63',
    ],
  ];
  it.each(table)('%o', (q, jumps, key, params, eq) => {
    const e = numbers(explain(q));
    expect(e.jumps).toEqual(jumps);
    expect(e.rule).toEqual({ key, params });
    expect(e.eq).toBe(eq);
    expect(e.terms).toHaveLength(6);
    expect(e.terms[5]).toBe(nextOf(q));
    expect(e.mistake).toBeNull();
  });

  it('the equation always ends with the answer, for every question the game asks', () => {
    for (let level = 1; level <= MAX_LEVEL; level++) {
      for (let seed = 1; seed <= 50; seed++) {
        for (const q of makeRound(level, seededRng(seed))) {
          const e = explain(q);
          if (e.type === 'numbers') {
            expect(e.eq.endsWith(`= ${nextOf(q)}`)).toBe(true);
            expect(e.terms[e.answerAt]).toBe(nextOf(q));
          }
          expect(en.rule).toHaveProperty(e.rule.key);
        }
      }
    }
  });
});

describe('explain: the "wrong rule" line', () => {
  it('×2: picking last + last jump says "You added 24"', () => {
    const e = numbers(explain({ kind: 'mul', a: 3, b: 2 }, 72));
    expect(e.mistake).toEqual({ key: 'added', params: { d: 24 } });
  });

  it('×2 then +1 also counts as added instead of multiplied', () => {
    // 1, 3, 7, 15, 31: 31 + 16 = 47
    expect(numbers(explain({ kind: 'dbl1', a: 1, b: 0 }, 47)).mistake?.key).toBe('added');
  });

  it('alternating: repeating the last jump (16 − 2 = 14)', () => {
    const e = numbers(explain({ kind: 'alt', a: 10, b: 5, c: 2 }, 14));
    expect(e.mistake).toEqual({ key: 'repeated', params: { d: 2 } });
  });

  it('growing jumps: +4 again', () => {
    expect(numbers(explain({ kind: 'grow', a: 3, b: 1 }, 17)).mistake?.key).toBe('repeated');
  });

  it('no line for another wrong pick or for kinds without a common wrong rule', () => {
    expect(numbers(explain({ kind: 'mul', a: 3, b: 2 }, 95)).mistake).toBeNull();
    expect(numbers(explain({ kind: 'add', a: 2, b: 3 }, 20)).mistake).toBeNull();
    expect(numbers(explain({ kind: 'square', a: 1, b: 0 }, 34)).mistake).toBeNull();
  });
});

describe('explain: shapes', () => {
  it('boxes the repeating block: ▲●● | ▲●● (answer last)', () => {
    const b = SHAPE_BLOCKS[3]!.findIndex((x) => x.join() === '2,0,0');
    const e = explain({ kind: 'shape', a: 3, b });
    expect(e).toEqual({
      type: 'shapes',
      blocks: [
        [2, 0, 0],
        [2, 0, 0],
      ],
      rule: { key: 'repeats', params: { n: 3 } },
    });
  });

  it('period 4: one full block and a partial one ending with the answer', () => {
    const e = explain({ kind: 'shape', a: 4, b: 0 });
    expect(e.type === 'shapes' && e.blocks.map((x) => x.length)).toEqual([4, 2]);
  });
});

it('signed writes a real minus sign', () => {
  expect(signed(3)).toBe('+3');
  expect(signed(-2)).toBe('−2');
});

describe('explain: a missing term (ENH-0047)', () => {
  const table: [Pattern, string][] = [
    [{ kind: 'add', a: 4, b: 3, gap: 2 }, '7 + 3 = 10'],
    [{ kind: 'sub', a: 50, b: 5, gap: 1 }, '50 − 5 = 45'],
    [{ kind: 'mul', a: 3, b: 2, gap: 3 }, '12 × 2 = 24'],
    [{ kind: 'half', a: 96, b: 0, gap: 2 }, '48 : 2 = 24'],
    [{ kind: 'square', a: 2, b: 0, gap: 1 }, '3 × 3 = 9'],
    [{ kind: 'alt', a: 10, b: 5, c: 2, gap: 1 }, '10 + 5 = 15'],
    [{ kind: 'alt', a: 10, b: 5, c: 2, gap: 2 }, '15 − 2 = 13'],
    [{ kind: 'grow', a: 3, b: 1, gap: 3 }, '6 + 3 = 9'],
    [{ kind: 'fib', a: 2, b: 3, gap: 2 }, '2 + 3 = 5'],
    [{ kind: 'dbl1', a: 1, b: 0, gap: 3 }, '7 × 2 + 1 = 15'],
  ];
  it.each(table)('%o', (q, eq) => {
    const e = numbers(explain(q, nextOf(q) + 1));
    expect(e.eq).toBe(eq);
    expect(e.answerAt).toBe(q.gap);
    expect(e.terms[q.gap!]).toBe(nextOf(q));
    // Both jumps next to the gap are highlighted, and the "both sides" line is on.
    expect(e.missing).toEqual([q.gap! - 1, q.gap!]);
    expect(e.bothSides).toBe(true);
    expect(e.mistake).toBeNull();
  });

  it('"what comes next" keeps one highlighted jump, the last', () => {
    const e = numbers(explain({ kind: 'add', a: 4, b: 3 }));
    expect(e.missing).toEqual([4]);
    expect(e.bothSides).toBe(false);
    expect(e.answerAt).toBe(5);
  });
});

describe('explain: shape and colour (ENH-0047)', () => {
  it('two rows: shapes boxed every a, colours boxed every b', () => {
    const shapes = SHAPE_BLOCKS[2]!.findIndex((x) => x.join() === '2,0');
    const colours = COLOUR_BLOCKS[3]!.findIndex((x) => x.join() === '0,1,2');
    const e = explain({
      kind: 'shape2',
      a: 2,
      b: 3,
      c: shapes * COLOUR_BLOCKS[3]!.length + colours,
    });
    expect(e).toEqual({
      type: 'shapes2',
      shapeBlocks: [
        [2, 0],
        [2, 0],
        [2, 0],
      ],
      colourBlocks: [
        [0, 1, 2],
        [0, 1, 2],
      ],
      fills: [0, 1, 2, -1],
      shapePeriod: 2,
      colourPeriod: 3,
      rule: { key: 'own', params: {} },
    });
  });
});
