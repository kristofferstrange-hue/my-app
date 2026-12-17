import { describe, expect, it } from 'vitest';
import {
  answerOf,
  canShow,
  isChoiceAt,
  isQuestionAt,
  isRightChoice,
  levelsOf,
  makeRound,
  OPTION_COUNT,
  roundKey,
  roundLevel,
  ROUND_LENGTH,
  seededRng,
  SIDES,
  slipOf,
  slipsOf,
  type Question,
} from './generate';
import {
  factorOf,
  hasAtMostDecimals,
  hundredthsOf,
  isDecimal,
  metricSteps,
  mixedParts,
  UNIT_INFO,
  UNITS,
} from './units';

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

describe('units (ENH-0058)', () => {
  it('has the factor table from the item (whole base units: mm, g, ml, s)', () => {
    expect(Object.fromEntries(UNITS.map((u) => [u, factorOf(u)]))).toEqual({
      mm: 1,
      cm: 10,
      dm: 100,
      m: 1000,
      km: 1_000_000,
      g: 1,
      kg: 1000,
      ml: 1,
      cl: 10,
      dl: 100,
      l: 1000,
      s: 1,
      min: 60,
      h: 3600,
      hmin: 60,
      mins: 1,
    });
    for (const info of Object.values(UNIT_INFO)) expect(Number.isInteger(info.factor)).toBe(true);
  });

  it('shows an amount as whole hundredths, or not at all past 2 decimals', () => {
    expect(hundredthsOf({ base: 1500, unit: 'm' })).toBe(150);
    expect(hundredthsOf({ base: 250, unit: 'kg' })).toBe(25);
    expect(hundredthsOf({ base: 1_050_000, unit: 'km' })).toBe(105);
    expect(hundredthsOf({ base: 1005, unit: 'kg' })).toBeNull(); // 1,005 kg
    expect(hundredthsOf({ base: 9000, unit: 'h' })).toBe(250); // 2,5 h
    expect(isDecimal({ base: 1500, unit: 'm' })).toBe(true);
    expect(isDecimal({ base: 3000, unit: 'm' })).toBe(false);
    expect(hasAtMostDecimals({ base: 1500, unit: 'm' }, 0)).toBe(false);
    expect(hasAtMostDecimals({ base: 1500, unit: 'm' }, 2)).toBe(true);
  });

  it('round-trips every unit: n of a unit is n x factor base units and back', () => {
    for (const u of UNITS.filter((x) => x !== 'hmin' && x !== 'mins')) {
      for (const n of [1, 2, 7, 15, 250]) {
        expect(hundredthsOf({ base: n * factorOf(u), unit: u })).toBe(n * 100);
      }
    }
  });

  it('splits the mixed forms into whole parts', () => {
    expect(mixedParts({ base: 8100, unit: 'hmin' })).toEqual([2, 15]);
    expect(mixedParts({ base: 150, unit: 'mins' })).toEqual([2, 30]);
  });

  it('counts metric steps (x 10 each), whole numbers only; time is not metric', () => {
    expect(metricSteps('m', 'cm')).toBe(2);
    expect(metricSteps('cm', 'm')).toBe(-2);
    expect(metricSteps('km', 'm')).toBe(3);
    expect(metricSteps('kg', 'g')).toBe(3);
    expect(metricSteps('l', 'dl')).toBe(1);
    expect(metricSteps('ml', 'l')).toBe(-3);
    expect(metricSteps('kg', 'ml')).toBeNull();
    expect(metricSteps('min', 's')).toBeNull();
  });
});

describe('questions per level', () => {
  it('level 1 asks whole lengths in m, cm and mm only', () => {
    expect(isQuestionAt(convert(3000, 'm', 'cm'), 1)).toBe(true);
    expect(isQuestionAt(convert(40, 'mm', 'cm'), 1)).toBe(true);
    expect(isQuestionAt(convert(1500, 'm', 'cm'), 1)).toBe(false); // 1,5 m
    expect(isQuestionAt(convert(45, 'mm', 'cm'), 1)).toBe(false); // 4,5 cm
    expect(isQuestionAt(convert(2000, 'kg', 'g'), 1)).toBe(false);
    expect(isQuestionAt(convert(3_000_000, 'km', 'm'), 1)).toBe(false);
  });

  it('level 3 needs a decimal comma in the question or the answer', () => {
    expect(isQuestionAt(convert(1500, 'm', 'cm'), 3)).toBe(true);
    expect(isQuestionAt(convert(250, 'g', 'kg'), 3)).toBe(true);
    expect(isQuestionAt(convert(2_300_000, 'km', 'm'), 3)).toBe(true);
    expect(isQuestionAt(convert(3000, 'm', 'cm'), 3)).toBe(false);
  });

  it('never mixes kinds of measure, never shows more than 2 decimals or huge amounts', () => {
    expect(isQuestionAt(convert(2000, 'kg', 'ml'), 2)).toBe(false);
    expect(isQuestionAt(convert(1005, 'kg', 'g'), 3)).toBe(false);
    expect(isQuestionAt(convert(20_000, 'kg', 'g'), 2)).toBe(false);
    expect(
      isQuestionAt(
        { kind: 'compare', q: { base: 800, unit: 'kg' }, b: { base: 750, unit: 'ml' } },
        4,
      ),
    ).toBe(false);
    expect(
      isQuestionAt(
        { kind: 'compare', q: { base: 800, unit: 'kg' }, b: { base: 750, unit: 'g' } },
        4,
      ),
    ).toBe(true);
    // The same unit on both sides is not a unit question.
    expect(
      isQuestionAt(
        { kind: 'compare', q: { base: 800, unit: 'g' }, b: { base: 750, unit: 'g' } },
        4,
      ),
    ).toBe(false);
  });

  it('level 5 asks time, with the mixed forms', () => {
    expect(levelsOf(time(8100, 'hmin', 'min'))).toEqual([5]);
    expect(levelsOf(time(9000, 'min', 'hmin'))).toEqual([5]); // 150 min
    expect(levelsOf(time(9000, 'h', 'hmin'))).toEqual([5]); // 2,5 h
    expect(isQuestionAt(time(7200, 'h', 'hmin'), 5)).toBe(false); // 2 h: nothing to do
    expect(isQuestionAt(time(7200, 'min', 'hmin'), 5)).toBe(false); // 120 min = 2 h
    expect(isQuestionAt(time(180, 'min', 's'), 3)).toBe(false);
    expect(isQuestionAt(convert(180, 'min', 's'), 5)).toBe(false);
  });

  it('shows only amounts the level can: whole numbers on 1, 2 and 5; quarter hours', () => {
    expect(canShow({ base: 300, unit: 'cm' }, 1, 1e9)).toBe(true);
    expect(canShow({ base: 305, unit: 'cm' }, 1, 1e9)).toBe(false);
    expect(canShow({ base: 305, unit: 'cm' }, 3, 1e9)).toBe(true);
    expect(canShow({ base: 0, unit: 'cm' }, 1, 1e9)).toBe(false);
    expect(canShow({ base: -10, unit: 'cm' }, 1, 1e9)).toBe(false);
    expect(canShow({ base: 2700, unit: 'h' }, 5, 1e9)).toBe(true); // 0,75 h
    expect(canShow({ base: 600, unit: 'h' }, 5, 1e9)).toBe(false);
    expect(canShow({ base: 1800, unit: 'hmin' }, 5, 1e9)).toBe(false); // 0 h 30 min
  });
});

describe('makeRound (property test over seeds)', () => {
  for (let level = 1; level <= 5; level++) {
    it(`level ${level}: 10 different questions of the level, options that fit`, () => {
      for (let seed = 0; seed < 300; seed++) {
        const round = makeRound(level, seededRng(seed));
        expect(round).toHaveLength(ROUND_LENGTH);
        expect(new Set(round.map(roundKey)).size).toBe(ROUND_LENGTH);
        for (const q of round) {
          expect(isQuestionAt(q, level), JSON.stringify(q)).toBe(true);
          if (q.kind === 'compare') {
            expect(q.options).toEqual([...SIDES]);
            continue;
          }
          expect(q.options).toHaveLength(OPTION_COUNT);
          expect(new Set(q.options).size).toBe(OPTION_COUNT);
          expect(q.options.filter((o) => isRightChoice(q, o))).toHaveLength(1);
          for (const o of q.options) {
            expect(typeof o === 'number' && o > 0).toBe(true);
            expect(isChoiceAt(q, o, level), `${JSON.stringify(q)} ${o}`).toBe(true);
          }
        }
        // The server sees this exact round as one of `level`.
        const played = round.map((q) => ({ ...q, chosen: q.options[0]! }));
        expect(roundLevel(played)).toBe(level);
      }
    });
  }

  it('distractors come from the named slips first, where the level can show them', () => {
    let withSlip = 0;
    for (let level = 1; level <= 5; level++) {
      if (level === 4) continue;
      for (let seed = 0; seed < 100; seed++) {
        for (const q of makeRound(level, seededRng(seed))) {
          const showable = new Set(
            slipsOf(q)
              .map((s) => s.base)
              .filter((b) => isChoiceAt(q, b, level)),
          );
          const offered = q.options.filter((o) => showable.has(o as number));
          expect(offered.length).toBe(Math.min(showable.size, OPTION_COUNT - 1));
          if (offered.length > 0) withSlip++;
        }
      }
    }
    // Most questions carry at least one named slip.
    expect(withSlip).toBeGreaterThan(0.75 * 4 * 100 * ROUND_LENGTH);
  });

  it('level 4 has all three answers over a few rounds (left, right, the same)', () => {
    const sides = new Set<string>();
    for (let seed = 0; seed < 20; seed++)
      for (const q of makeRound(4, seededRng(seed))) sides.add(answerOf(q) as string);
    expect([...sides].sort()).toEqual(['left', 'right', 'same']);
  });
});

describe('named slips', () => {
  const slip = (q: Question, chosen: number) => slipOf(q, chosen)?.key ?? null;

  it('wrong factor: x 10 too much or too little', () => {
    const q = convert(3000, 'm', 'cm'); // 3 m = 300 cm
    expect(slipOf(q, 30_000)).toMatchObject({ key: 'factorTimes', used: 1000, factor: 100 });
    expect(slipOf(q, 300)).toMatchObject({ key: 'factorTimes', used: 10, factor: 100 });
    const up = convert(3000, 'cm', 'm'); // 300 cm = 3 m
    expect(slipOf(up, 30_000)).toMatchObject({ key: 'factorDivide', used: 10, factor: 100 });
  });

  it('wrong direction: divided instead of multiplied, and the other way', () => {
    expect(slip(convert(40, 'mm', 'cm'), 4000)).toBe('directionUp'); // 40 mm -> 400 cm
    expect(slip(convert(200, 'cm', 'mm'), 2)).toBe('directionDown'); // 20 cm -> 2 mm
  });

  it('comma slip: 1,5 m read as 105 cm; 1,05 km read as 1,5 km', () => {
    expect(slip(convert(1500, 'm', 'cm'), 1050)).toBe('comma');
    expect(slip(convert(1_050_000, 'm', 'km'), 1_500_000)).toBe('comma');
  });

  it('time in hundreds: an hour has 60 minutes, a minute 60 seconds', () => {
    expect(slip(time(9000, 'min', 'hmin'), 6600)).toBe('hour100'); // 150 min -> 1 h 50 min
    expect(slip(time(9000, 'h', 'hmin'), 10_200)).toBe('hour100'); // 2,5 h -> 2 h 50 min
    expect(slip(time(8100, 'hmin', 'min'), 12_900)).toBe('hour100'); // 2 h 15 min -> 215 min
    expect(slip(time(180, 'min', 's'), 300)).toBe('minute100'); // 3 min -> 300 s
    expect(slip(time(150, 'mins', 's'), 230)).toBe('minute100'); // 2 min 30 s -> 230 s
  });

  it('never names the right answer or an unknown pick', () => {
    expect(slipOf(convert(3000, 'm', 'cm'), 3000)).toBeNull();
    expect(slipOf(convert(3000, 'm', 'cm'), 3100)).toBeNull();
    expect(
      slipOf({ kind: 'compare', q: { base: 1, unit: 'm' }, b: { base: 1, unit: 'cm' } }, 'left'),
    ).toBeNull();
    for (const q of [convert(3000, 'm', 'cm'), time(9000, 'min', 'hmin')]) {
      for (const s of slipsOf(q)) {
        expect(s.base).toBeGreaterThan(0);
        expect(s.base).not.toBe(q.q.base);
      }
    }
  });
});

describe('roundLevel (forged rounds)', () => {
  const real = (level: number, seed = 1) =>
    makeRound(level, seededRng(seed)).map((q) => ({
      ...q,
      chosen: q.options[0]! as number | string,
    }));

  it('a round mixing two levels is no round', () => {
    const a = real(1);
    const b = real(2);
    expect(roundLevel([...a.slice(0, 9), b[0]!])).toBeNull();
  });

  it('a pick the level cannot show is refused (4,5 cm on level 1)', () => {
    const a = real(1);
    const i = a.findIndex((x) => x.to === 'cm');
    a[i] = { ...a[i]!, chosen: a[i]!.q.base + 5 };
    expect(roundLevel(a)).toBeNull();
  });

  it('a compare answer must be a side; a convert answer a whole base number', () => {
    const c = real(4);
    expect(roundLevel([{ ...c[0]!, chosen: 'bigger' }, ...c.slice(1)])).toBeNull();
    const a = real(1);
    expect(roundLevel([{ ...a[0]!, chosen: 'left' }, ...a.slice(1)])).toBeNull();
    expect(roundLevel([{ ...a[0]!, chosen: 1.5 }, ...a.slice(1)])).toBeNull();
  });
});
