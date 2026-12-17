import { describe, expect, it } from 'vitest';
import { explain, LINE_KEYS, type Line } from './explain';
import { makeRound, seededRng, slipsOf, type Question } from './generate';

const keys = (lines: Line[]) => lines.map((l) => l.key);
const convert = (base: number, unit: Question['q']['unit'], to: Question['to']): Question => ({
  kind: 'convert',
  q: { base, unit },
  to,
});
const time = (base: number, unit: Question['q']['unit'], to: Question['to']): Question => ({
  kind: 'time',
  q: { base, unit },
  to,
});

describe('explain (ENH-0058)', () => {
  it('metric down: the staircase with m and cm lit, 2 steps down, x 100, 3 m = 300 cm', () => {
    const why = explain(convert(3000, 'm', 'cm'));
    expect(why).toMatchObject({ type: 'stairs', dimension: 'length', from: ['m'], to: ['cm'] });
    expect(keys(why.lines)).toEqual(['rule', 'down', 'equals']);
    expect(why.lines[1]).toEqual({
      key: 'down',
      count: 2,
      params: {
        from: { type: 'unit', unit: 'm' },
        to: { type: 'unit', unit: 'cm' },
        steps: { type: 'number', hundredths: 200 },
        factor: { type: 'number', hundredths: 10_000 },
      },
    });
    expect(why.lines[2]!.params).toEqual({
      a: { type: 'amount', amount: { base: 3000, unit: 'm' } },
      b: { type: 'amount', amount: { base: 3000, unit: 'cm' } },
    });
  });

  it('metric up: steps up, divide; 1 step uses the singular form', () => {
    const why = explain(convert(1500, 'dl', 'l'));
    expect(why.lines[1]).toMatchObject({ key: 'up', count: 1 });
    expect(explain(convert(250, 'g', 'kg')).lines[1]).toMatchObject({ key: 'up', count: 3 });
  });

  it('adds the named slip line only when the pick is one', () => {
    const q = convert(3000, 'm', 'cm');
    expect(keys(explain(q, 30_000).lines)).toEqual(['rule', 'down', 'equals', 'slip.factorTimes']);
    expect(explain(q, 30_000).lines[3]!.params).toEqual({
      used: { type: 'number', hundredths: 100_000 },
      factor: { type: 'number', hundredths: 10_000 },
    });
    expect(keys(explain(q, 3100).lines)).toEqual(['rule', 'down', 'equals']);
    const comma = explain(convert(1500, 'm', 'cm'), 1050).lines.at(-1)!;
    expect(comma.key).toBe('slip.comma');
    expect(comma.params.wrong).toEqual({ type: 'amount', amount: { base: 1050, unit: 'cm' } });
    expect(keys(explain(convert(40, 'mm', 'cm'), 4000).lines).at(-1)).toBe('slip.directionUp');
  });

  it('compare: both units lit, the bigger unit turned into the smaller, then which is more', () => {
    const q: Question = {
      kind: 'compare',
      q: { base: 800, unit: 'kg' },
      b: { base: 750, unit: 'g' },
    };
    const why = explain(q);
    expect(why).toMatchObject({ type: 'stairs', dimension: 'mass', from: ['kg'], to: ['g'] });
    expect(keys(why.lines)).toEqual(['rule', 'down', 'equals', 'compare.more']);
    expect(why.lines[3]!.params).toEqual({
      more: { type: 'amount', amount: { base: 800, unit: 'g' } },
      less: { type: 'amount', amount: { base: 750, unit: 'g' } },
    });
    const same = explain({
      kind: 'compare',
      q: { base: 1000, unit: 'ml' },
      b: { base: 1000, unit: 'l' },
    });
    expect(keys(same.lines).at(-1)).toBe('compare.same');
  });

  it('time: the ladder with the mixed units lit and the worked line', () => {
    const mixed = explain(time(8100, 'hmin', 'min'));
    expect(mixed).toMatchObject({ type: 'ladder', from: ['h', 'min'], to: ['min'] });
    expect(keys(mixed.lines)).toEqual(['time.rule', 'time.fromMixed']);
    // 2 h = 120 min, and 120 + 15 = 135 min.
    expect(mixed.lines[1]!.params).toEqual({
      whole: { type: 'amount', amount: { base: 7200, unit: 'h' } },
      wholeIn: { type: 'amount', amount: { base: 7200, unit: 'min' } },
      n: { type: 'number', hundredths: 12_000 },
      m: { type: 'number', hundredths: 1500 },
      b: { type: 'amount', amount: { base: 8100, unit: 'min' } },
    });
    expect(keys(explain(time(180, 'min', 's')).lines)).toEqual(['time.rule', 'time.times']);
    expect(keys(explain(time(300, 's', 'min')).lines)).toEqual(['time.rule', 'time.divide']);
    expect(keys(explain(time(9000, 'min', 'hmin')).lines)).toEqual(['time.rule', 'time.toMixed']);
    expect(keys(explain(time(150, 's', 'mins')).lines)).toEqual(['time.rule', 'time.toMixed']);
    const decimal = explain(time(9000, 'h', 'hmin'), 10_200);
    expect(keys(decimal.lines)).toEqual(['time.rule', 'time.decimalHours', 'slip.hour100']);
    expect(decimal.lines[1]!.params.part).toEqual({
      type: 'amount',
      amount: { base: 1800, unit: 'h' },
    });
  });

  it('every kind on every level gets a picture and known lines, also for every slip', () => {
    const seen = new Set<string>();
    for (let level = 1; level <= 5; level++) {
      for (let seed = 0; seed < 60; seed++) {
        for (const q of makeRound(level, seededRng(seed))) {
          for (const chosen of [undefined, ...slipsOf(q).map((s) => s.base)]) {
            const why = explain(q, chosen);
            expect(why.lines.length).toBeGreaterThanOrEqual(2);
            for (const k of keys(why.lines)) {
              expect(LINE_KEYS as readonly string[]).toContain(k);
              seen.add(k);
            }
          }
        }
      }
    }
    // Every line the game can say is said somewhere.
    expect([...seen].sort()).toEqual([...LINE_KEYS].sort());
  });
});
