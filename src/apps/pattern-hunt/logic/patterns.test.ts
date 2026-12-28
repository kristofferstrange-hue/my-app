import { describe, expect, it } from 'vitest';
import {
  clampPatternLevel,
  COLOUR_BLOCKS,
  colourOfToken,
  COLOURS,
  fillsOf,
  FILLS,
  gapOf,
  gapsFor,
  KINDS,
  shape2Blocks,
  shape2Count,
  shapeOfToken,
  slotsOf,
  tokenOf,
  isValidChoice,
  isValidQuestion,
  jumpsOf,
  makeOptions,
  makeRound,
  MAX_LEVEL,
  MAX_TERM,
  nextOf,
  OPTION_COUNT,
  patternKey,
  ROUND_LENGTH,
  seededRng,
  SHAPE_BLOCKS,
  SHAPES,
  SHOWN,
  termsOf,
  wrongRuleValue,
  type Kind,
  type Pattern,
} from './patterns';

describe('termsOf / nextOf per kind', () => {
  const table: [Pattern, number[], number][] = [
    [{ kind: 'add', a: 4, b: 3 }, [4, 7, 10, 13, 16], 19],
    [{ kind: 'sub', a: 50, b: 5 }, [50, 45, 40, 35, 30], 25],
    [{ kind: 'mul', a: 3, b: 2 }, [3, 6, 12, 24, 48], 96],
    [{ kind: 'mul', a: 4, b: 3 }, [4, 12, 36, 108, 324], 972],
    [{ kind: 'half', a: 96, b: 0 }, [96, 48, 24, 12, 6], 3],
    [{ kind: 'square', a: 1, b: 0 }, [1, 4, 9, 16, 25], 36],
    [{ kind: 'square', a: 6, b: 0 }, [36, 49, 64, 81, 100], 121],
    [{ kind: 'alt', a: 10, b: 5, c: 2 }, [10, 15, 13, 18, 16], 21],
    [{ kind: 'grow', a: 3, b: 1 }, [3, 4, 6, 9, 13], 18],
    [{ kind: 'grow', a: 1, b: 3 }, [1, 4, 8, 13, 19], 26],
    [{ kind: 'fib', a: 2, b: 3 }, [2, 3, 5, 8, 13], 21],
    [{ kind: 'dbl1', a: 1, b: 0 }, [1, 3, 7, 15, 31], 63],
  ];
  it.each(table)('%o', (q, terms, next) => {
    expect(termsOf(q)).toEqual(terms);
    expect(nextOf(q)).toBe(next);
    expect(isValidQuestion(q)).toBe(true);
  });

  it('shapes repeat their block from the fixed table', () => {
    const b = SHAPE_BLOCKS[3]!.findIndex((x) => x.join() === '2,0,0');
    expect(b).toBeGreaterThanOrEqual(0);
    const q: Pattern = { kind: 'shape', a: 3, b };
    expect(termsOf(q)).toEqual([2, 0, 0, 2, 0]); // ▲●●▲● -> ●
    expect(nextOf(q)).toBe(0);
  });

  it('the jumps between the terms, the last being the missing one', () => {
    expect(jumpsOf({ kind: 'alt', a: 10, b: 5, c: 2 })).toEqual([5, -2, 5, -2, 5]);
    expect(jumpsOf({ kind: 'grow', a: 3, b: 1 })).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('SHAPE_BLOCKS', () => {
  it('has blocks for periods 2-4 that use 2+ shapes and fit no shorter period', () => {
    for (const period of [2, 3, 4]) {
      const blocks = SHAPE_BLOCKS[period]!;
      expect(blocks.length).toBeGreaterThan(5);
      for (const block of blocks) {
        expect(block).toHaveLength(period);
        expect(new Set(block).size).toBeGreaterThanOrEqual(2);
        const q: Pattern = { kind: 'shape', a: period, b: blocks.indexOf(block) };
        const shown = termsOf(q);
        for (let p = 1; p < period; p++) {
          expect(shown.every((s, i) => i < p || s === shown[i - p])).toBe(false);
        }
      }
    }
  });
});

describe('isValidQuestion (the server bounds every number)', () => {
  const bad: [string, Pattern][] = [
    ['negative start', { kind: 'add', a: -1, b: 2 }],
    ['a term above 1000', { kind: 'add', a: 990, b: 3 }],
    ['add jump 0', { kind: 'add', a: 4, b: 0 }],
    ['add jump 26', { kind: 'add', a: 4, b: 26 }],
    ['sub below 0', { kind: 'sub', a: 20, b: 5 }],
    ['mul ×10 (cannot stay within 1000)', { kind: 'mul', a: 1, b: 10 }],
    ['mul ×4', { kind: 'mul', a: 1, b: 4 }],
    ['mul from 0', { kind: 'mul', a: 0, b: 2 }],
    ['mul past 1000', { kind: 'mul', a: 32, b: 2 }],
    ['half not whole', { kind: 'half', a: 48, b: 0 }],
    ['half above 1000', { kind: 'half', a: 1024, b: 0 }],
    ['square from 7', { kind: 'square', a: 7, b: 0 }],
    ['square from 0', { kind: 'square', a: 0, b: 0 }],
    ['alt down = up', { kind: 'alt', a: 5, b: 4, c: 4 }],
    ['alt without down', { kind: 'alt', a: 5, b: 4 }],
    ['alt up 11', { kind: 'alt', a: 5, b: 11, c: 1 }],
    ['grow from 21', { kind: 'grow', a: 21, b: 1 }],
    ['grow jump 6', { kind: 'grow', a: 1, b: 6 }],
    ['fib start 6', { kind: 'fib', a: 6, b: 1 }],
    ['fib start 0', { kind: 'fib', a: 0, b: 1 }],
    ['dbl1 from 31', { kind: 'dbl1', a: 31, b: 0 }],
    ['period 5', { kind: 'shape', a: 5, b: 0 }],
    ['period 1', { kind: 'shape', a: 1, b: 0 }],
    ['unknown block', { kind: 'shape', a: 2, b: SHAPE_BLOCKS[2]!.length }],
    ['unknown kind', { kind: 'cube' as Kind, a: 1, b: 0 }],
    ['an unused b that is not 0', { kind: 'square', a: 2, b: 7 }],
    ['c on a kind that has none', { kind: 'add', a: 1, b: 2, c: 0 }],
    ['not whole', { kind: 'add', a: 1.5, b: 2 }],
  ];
  it.each(bad)('refuses %s', (_, q) => {
    expect(isValidQuestion(q)).toBe(false);
  });

  it('checks the answer range: shapes 0..3, numbers 0..1000', () => {
    const shape: Pattern = { kind: 'shape', a: 2, b: 0 };
    expect(isValidChoice(shape, 3)).toBe(true);
    expect(isValidChoice(shape, 4)).toBe(false);
    expect(isValidChoice({ kind: 'add', a: 1, b: 1 }, 1000)).toBe(true);
    expect(isValidChoice({ kind: 'add', a: 1, b: 1 }, 1001)).toBe(false);
    expect(isValidChoice({ kind: 'add', a: 1, b: 1 }, -1)).toBe(false);
  });
});

describe('makeRound (property test over seeds)', () => {
  const KINDS_BY_LEVEL: Record<number, Kind[]> = {
    1: ['add', 'shape'],
    2: ['add', 'sub', 'shape'],
    3: ['mul', 'half', 'square'],
    4: ['alt', 'grow'],
    5: ['add', 'sub', 'mul', 'half', 'square', 'alt', 'grow', 'fib', 'dbl1', 'shape'],
    6: ['add', 'sub', 'mul', 'half', 'square', 'alt', 'grow', 'fib', 'dbl1', 'shape2'],
  };

  // Plain checks and one `expect` per level: making a round takes about 0.03 ms, but an `expect`
  // per option of 18 000 questions took seconds (TASK-0068).
  const problemsIn = (level: number, round: ReturnType<typeof makeRound>): string[] => {
    const problems: string[] = [];
    if (round.length !== ROUND_LENGTH) problems.push(`${round.length} questions`);
    if (new Set(round.map(patternKey)).size !== ROUND_LENGTH) problems.push('a question twice');
    for (const q of round) {
      const bad = (what: string) => problems.push(`${what}: ${JSON.stringify(q)}`);
      if (!isValidQuestion(q)) bad('not a valid question');
      if (!KINDS_BY_LEVEL[level]!.includes(q.kind)) bad('a kind of another level');
      if (termsOf(q).length !== SHOWN) bad(`not ${SHOWN} terms`);
      if (q.options.length !== OPTION_COUNT) bad(`not ${OPTION_COUNT} options`);
      if (new Set(q.options).size !== OPTION_COUNT) bad(`not ${OPTION_COUNT} different options`);
      if (q.options.filter((o) => o === nextOf(q)).length !== 1) bad('not one right option');
      if (!q.options.every((o) => isValidChoice(q, o))) bad('an option that is not valid');
    }
    return problems;
  };

  for (let level = 1; level <= MAX_LEVEL; level++) {
    it(`level ${level}: 10 different valid questions, 4 different options, one right`, () => {
      const problems: string[] = [];
      for (let seed = 1; seed <= 300; seed++) {
        const round = makeRound(level, seededRng(seed * 7919 + level));
        problems.push(...problemsIn(level, round).map((p) => `seed ${seed}: ${p}`));
      }
      expect(problems).toEqual([]);
    });
  }

  it('level 1: counting up stays within 200, periods 2-3, about 3 shapes', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const round = makeRound(1, seededRng(seed));
      expect(round.filter((q) => q.kind === 'shape')).toHaveLength(3);
      for (const q of round) {
        if (q.kind === 'shape') expect([2, 3]).toContain(q.a);
        else expect(Math.max(...termsOf(q), nextOf(q))).toBeLessThanOrEqual(200);
        if (q.kind === 'add') expect(q.b).toBeLessThanOrEqual(10);
      }
    }
  });

  it('level 2: shapes repeat every 3 or 4; jumps 2..25', () => {
    for (let seed = 1; seed <= 100; seed++) {
      for (const q of makeRound(2, seededRng(seed))) {
        if (q.kind === 'shape') expect([3, 4]).toContain(q.a);
        else expect(q.b).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('level 5 has "add the two before" and "×2 then +1"', () => {
    const kinds = makeRound(5, seededRng(3)).map((q) => q.kind);
    expect(kinds).toContain('fib');
    expect(kinds).toContain('dbl1');
  });

  it('level 6: 3 shape-and-colour questions, every number question has a gap in the middle', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const round = makeRound(6, seededRng(seed));
      expect(round.filter((q) => q.kind === 'shape2')).toHaveLength(3);
      for (const q of round) {
        if (q.kind === 'shape2') continue;
        kinds.add(q.kind);
        expect(gapsFor(q.kind)).toContain(q.gap);
        expect([1, 2, 3]).toContain(gapOf(q));
      }
    }
    // Every number kind of levels 1-5 is asked as a gap question.
    expect([...kinds].sort()).toEqual(KINDS.filter((k) => k !== 'shape' && k !== 'shape2').sort());
  });

  it('levels 1-5 never hide a middle term or ask shape and colour', () => {
    for (let level = 1; level <= 5; level++)
      for (let seed = 1; seed <= 50; seed++)
        for (const q of makeRound(level, seededRng(seed))) {
          expect(q.gap).toBeUndefined();
          expect(q.kind).not.toBe('shape2');
        }
  });

  it('clamps the level', () => {
    expect(clampPatternLevel(0)).toBe(1);
    expect(clampPatternLevel(9)).toBe(MAX_LEVEL);
    expect(clampPatternLevel(Number.NaN)).toBe(1);
    expect(makeRound(99, seededRng(1))).toHaveLength(ROUND_LENGTH);
  });
});

describe('makeOptions (distractors)', () => {
  it('offers the wrong-rule value: 48 + 24 = 72 for ×2', () => {
    const q: Pattern = { kind: 'mul', a: 3, b: 2 };
    expect(wrongRuleValue(q)).toEqual({ value: 72, kind: 'added' });
    expect(makeOptions(q, seededRng(1))).toContain(72);
  });

  it('offers "the last jump again" for alternating jumps: 16 − 2 = 14', () => {
    const q: Pattern = { kind: 'alt', a: 10, b: 5, c: 2 };
    expect(wrongRuleValue(q)).toEqual({ value: 14, kind: 'repeated' });
    expect(makeOptions(q, seededRng(1))).toContain(14);
  });

  it('never below 0 or above 1000, even next to the edges', () => {
    const edges: Pattern[] = [
      { kind: 'sub', a: 5, b: 1 },
      { kind: 'half', a: 32, b: 0 },
      { kind: 'add', a: 975, b: 5 },
      { kind: 'mul', a: 4, b: 3 },
    ];
    for (const q of edges) {
      for (let seed = 0; seed < 50; seed++) {
        const o = makeOptions(q, seededRng(seed));
        expect(new Set(o).size).toBe(OPTION_COUNT);
        expect(o).toContain(nextOf(q));
        for (const x of o) expect(x >= 0 && x <= MAX_TERM).toBe(true);
      }
    }
  });

  it('shapes: the 4 shapes', () => {
    expect(makeOptions({ kind: 'shape', a: 2, b: 0 }, seededRng(1))).toEqual(
      SHAPES.map((_, i) => i),
    );
  });
});

describe('missing term (ENH-0047)', () => {
  it('hides term 2, 3 or 4 of 6; the answer is that term', () => {
    const q: Pattern = { kind: 'add', a: 4, b: 3, gap: 2 };
    expect(slotsOf(q)).toEqual([4, 7, null, 13, 16, 19]);
    expect(termsOf(q)).toEqual([4, 7, 13, 16, 19]);
    expect(nextOf(q)).toBe(10);
    expect(isValidQuestion(q)).toBe(true);
    expect(nextOf({ kind: 'alt', a: 10, b: 5, c: 2, gap: 3 })).toBe(18);
    expect(nextOf({ kind: 'fib', a: 2, b: 3, gap: 2 })).toBe(5);
    expect(slotsOf({ kind: 'add', a: 4, b: 3 })).toEqual([4, 7, 10, 13, 16, null]);
  });

  it('refuses gaps the game does not ask', () => {
    for (const gap of [0, 4, 5, 6, -1, 1.5])
      expect(isValidQuestion({ kind: 'add', a: 4, b: 3, gap })).toBe(false);
    expect(isValidQuestion({ kind: 'fib', a: 2, b: 3, gap: 1 })).toBe(false);
    expect(isValidQuestion({ kind: 'shape', a: 2, b: 0, gap: 2 })).toBe(false);
  });

  it('has a key of its own: "add:4:3@2"', () => {
    expect(patternKey({ kind: 'add', a: 4, b: 3, gap: 2 })).toBe('add:4:3@2');
    expect(patternKey({ kind: 'alt', a: 10, b: 5, c: 2, gap: 3 })).toBe('alt:10:5:2@3');
  });

  it('options: the answer, the jump into the gap off by one, near misses; no wrong-rule line', () => {
    const q: Pattern = { kind: 'mul', a: 3, b: 2, gap: 2 };
    expect(wrongRuleValue(q)).toBeNull();
    for (let seed = 0; seed < 30; seed++) {
      const o = makeOptions(q, seededRng(seed));
      expect(new Set(o).size).toBe(OPTION_COUNT);
      expect(o).toContain(12);
    }
  });
});

describe('shape and colour (ENH-0047)', () => {
  it('COLOUR_BLOCKS use 2 or 3 colours (one per fill) and fit no shorter period', () => {
    for (const period of [2, 3, 4]) {
      for (const block of COLOUR_BLOCKS[period]!) {
        expect(block).toHaveLength(period);
        expect(new Set(block).size).toBeGreaterThanOrEqual(2);
        expect(new Set(block).size).toBeLessThanOrEqual(FILLS.length);
        const shown = Array.from({ length: SHOWN }, (_, i) => block[i % period]!);
        for (let p = 1; p < period; p++)
          expect(shown.every((s, i) => i < p || s === shown[i - p])).toBe(false);
      }
    }
  });

  it('shape every a, colour every b, each on its own', () => {
    const shapes = SHAPE_BLOCKS[2]!.findIndex((x) => x.join() === '2,0'); // ▲●
    const colours = COLOUR_BLOCKS[3]!.findIndex((x) => x.join() === '0,1,2'); // red blue green
    const q: Pattern = {
      kind: 'shape2',
      a: 2,
      b: 3,
      c: shapes * COLOUR_BLOCKS[3]!.length + colours,
    };
    expect(isValidQuestion(q)).toBe(true);
    expect(shape2Blocks(q)).toEqual({ shapes: [2, 0], colours: [0, 1, 2] });
    expect(sequenceShapes(q)).toEqual([2, 0, 2, 0, 2, 0]);
    expect(sequenceColours(q)).toEqual([0, 1, 2, 0, 1, 2]);
    expect(nextOf(q)).toBe(tokenOf(0, 2)); // a green circle
    expect(fillsOf(q)).toEqual([0, 1, 2, -1]); // red solid, blue striped, green outline
  });

  it('never depends on colour alone: tokens of one question differ by shape or fill', () => {
    const problems: string[] = []; // One `expect` for all pairs (TASK-0068).
    for (let seed = 1; seed <= 300; seed++) {
      for (const q of makeRound(6, seededRng(seed))) {
        if (q.kind !== 'shape2') continue;
        const fills = fillsOf(q);
        const tokens = [...termsOf(q), nextOf(q), ...q.options];
        for (const x of tokens)
          for (const y of tokens) {
            if (x === y) continue;
            const pair = `seed ${seed}: ${patternKey(q)} ${x} ${y}`;
            const sameShape = shapeOfToken(x) === shapeOfToken(y);
            const fill = fills[colourOfToken(x)];
            if (!(fill !== undefined && fill >= 0)) problems.push(`${pair}: no fill`);
            if (sameShape && fill === fills[colourOfToken(y)])
              problems.push(`${pair}: only the colour differs`);
          }
      }
    }
    expect(problems).toEqual([]);
  });

  it('options: the answer, right shape wrong colour, right colour wrong shape, both wrong', () => {
    const q = makeRound(6, seededRng(5)).find((x) => x.kind === 'shape2')!;
    const answer = nextOf(q);
    const o = q.options;
    expect(o).toHaveLength(4);
    expect(o).toContain(answer);
    const others = o.filter((x) => x !== answer);
    expect(others.filter((x) => shapeOfToken(x) === shapeOfToken(answer))).toHaveLength(1);
    expect(others.filter((x) => colourOfToken(x) === colourOfToken(answer))).toHaveLength(1);
  });

  it('bounds the periods, the block index and the token', () => {
    expect(isValidQuestion({ kind: 'shape2', a: 3, b: 3, c: 0 })).toBe(false);
    expect(isValidQuestion({ kind: 'shape2', a: 4, b: 2, c: 0 })).toBe(false);
    expect(isValidQuestion({ kind: 'shape2', a: 2, b: 4 })).toBe(false);
    expect(isValidQuestion({ kind: 'shape2', a: 2, b: 4, c: shape2Count(2, 4) })).toBe(false);
    expect(isValidQuestion({ kind: 'shape2', a: 2, b: 4, c: shape2Count(2, 4) - 1 })).toBe(true);
    const q: Pattern = { kind: 'shape2', a: 2, b: 3, c: 0 };
    expect(isValidChoice(q, SHAPES.length * COLOURS.length - 1)).toBe(true);
    expect(isValidChoice(q, SHAPES.length * COLOURS.length)).toBe(false);
  });
});

const sequenceShapes = (q: Pattern) => [...termsOf(q), nextOf(q)].map(shapeOfToken);
const sequenceColours = (q: Pattern) => [...termsOf(q), nextOf(q)].map(colourOfToken);
