import {
  answerAmount,
  compareSide,
  slipOf,
  type Choice,
  type Question,
  type SlipKey,
} from './generate';
import {
  dimensionOf,
  factorOf,
  hundredthsOf,
  ladderUnits,
  metricSteps,
  mixedParts,
  pow10,
  type Amount,
  type Dimension,
  type Unit,
} from './units';

/**
 * "Let's measure it together" after a wrong answer (ENH-0058). Pure: returns what to draw and
 * i18n keys (namespace `app.measure-lab`, under `why.`) with typed values the client formats in
 * the kid's language (amounts with the unit's full name as their accessible name).
 *
 * - convert (metric): the unit staircase (km .. mm; kg .. g; l .. ml), every step x 10, with the
 *   from and to steps lit; "One step down the staircase is x 10.", "From m to cm is 2 steps
 *   down, so multiply by 100." and the worked line "3 m = 300 cm.";
 * - compare: the same staircase with both units lit, the bigger unit turned into the smaller one
 *   ("0,8 kg = 800 g.") and which is more ("800 g is more than 750 g.");
 * - time: the ladder h -> min -> s (x 60 each) and the worked line ("2 h = 120 min,
 *   120 + 15 = 135 min.");
 * - plus the named slip, when the kid's pick is one (`generate.ts`, `slipOf`).
 */

/** A value in a line: an amount, a plain number (as hundredths, so 2,5 = 250) or a unit symbol. */
export type Param =
  | { type: 'amount'; amount: Amount }
  | { type: 'number'; hundredths: number }
  | { type: 'unit'; unit: Unit };

export interface Line {
  key: string;
  params: Record<string, Param>;
  /** Picks the plural form of the line by this number (`down.one` / `down.other`). */
  count?: number;
}

export type Explanation =
  | {
      type: 'stairs';
      dimension: Exclude<Dimension, 'time'>;
      from: Unit[];
      to: Unit[];
      lines: Line[];
    }
  | { type: 'ladder'; from: Unit[]; to: Unit[]; lines: Line[] };

const amount = (a: Amount): Param => ({ type: 'amount', amount: a });
const num = (n: number): Param => ({ type: 'number', hundredths: n * 100 });
const unit = (u: Unit): Param => ({ type: 'unit', unit: u });

/** "From m to cm is 2 steps down, so multiply by 100." and "3 m = 300 cm." */
function stepLines(a: Amount, to: Unit): Line[] {
  const steps = metricSteps(a.unit, to) ?? 0;
  const params = {
    from: unit(a.unit),
    to: unit(to),
    steps: num(Math.abs(steps)),
    factor: num(pow10(Math.abs(steps))),
  };
  return [
    { key: steps > 0 ? 'down' : 'up', params, count: Math.abs(steps) },
    { key: 'equals', params: { a: amount(a), b: amount({ base: a.base, unit: to }) } },
  ];
}

function slipLine(q: Question, chosen: Choice | undefined): Line[] {
  if (chosen === undefined) return [];
  const slip = slipOf(q, chosen);
  if (!slip) return [];
  const key: string = `slip.${slip.key}`;
  if (slip.key === 'factorTimes' || slip.key === 'factorDivide') {
    return [{ key, params: { used: num(slip.used!), factor: num(slip.factor!) } }];
  }
  if (slip.key === 'comma') {
    return [
      {
        key,
        params: {
          a: amount(q.q),
          right: amount(answerAmount(q)),
          wrong: amount({ base: slip.base, unit: q.to! }),
        },
      },
    ];
  }
  return [{ key, params: {} }];
}

/** The worked line of a time question. */
function timeLines(q: Question): Line[] {
  const a = q.q;
  const to = q.to!;
  const b = answerAmount(q);
  const v = (x: Amount) => hundredthsOf(x)! / 100;
  switch (`${a.unit}>${to}`) {
    case 'h>min':
    case 'min>s':
      // 3 min = 3 x 60 s = 180 s (2,5 h = 2,5 x 60 min = 150 min).
      return [
        {
          key: 'time.times',
          params: {
            a: amount(a),
            n: { type: 'number', hundredths: hundredthsOf(a)! },
            unit: unit(to),
            b: amount(b),
          },
        },
      ];
    case 's>min':
    case 'min>h':
      // 300 : 60 = 5, so 300 s = 5 min.
      return [
        {
          key: 'time.divide',
          params: { n: num(v(a)), m: num(v(b)), a: amount(a), b: amount(b) },
        },
      ];
    case 'hmin>min':
    case 'mins>s': {
      // 2 h = 120 min, 120 + 15 = 135 min.
      const [big, small] = mixedParts(a);
      const bigUnit: Unit = a.unit === 'hmin' ? 'h' : 'min';
      const whole: Amount = { base: big * factorOf(bigUnit), unit: bigUnit };
      const wholeIn: Amount = { base: whole.base, unit: to };
      return [
        {
          key: 'time.fromMixed',
          params: {
            whole: amount(whole),
            wholeIn: amount(wholeIn),
            n: num(v(wholeIn)),
            m: num(small),
            b: amount(b),
          },
        },
      ];
    }
    case 'min>hmin':
    case 's>mins': {
      // 150 min = 120 min + 30 min = 2 h 30 min.
      const bigFactor = to === 'hmin' ? 3600 : 60;
      const wholeBase = Math.floor(a.base / bigFactor) * bigFactor;
      return [
        {
          key: 'time.toMixed',
          params: {
            a: amount(a),
            whole: amount({ base: wholeBase, unit: a.unit }),
            rest: amount({ base: a.base - wholeBase, unit: a.unit }),
            b: amount(b),
          },
        },
      ];
    }
    case 'h>hmin': {
      // 0,5 h = 30 min, so 2,5 h = 2 h 30 min.
      const part = a.base % 3600;
      return [
        {
          key: 'time.decimalHours',
          params: {
            part: amount({ base: part, unit: 'h' }),
            partIn: amount({ base: part, unit: 'min' }),
            a: amount(a),
            b: amount(b),
          },
        },
      ];
    }
    default:
      return [];
  }
}

export function explain(q: Question, chosen?: Choice): Explanation {
  if (q.kind === 'time') {
    return {
      type: 'ladder',
      from: ladderUnits(q.q.unit),
      to: ladderUnits(q.to!),
      lines: [{ key: 'time.rule', params: {} }, ...timeLines(q), ...slipLine(q, chosen)],
    };
  }
  const dimension = dimensionOf(q.q.unit) as Exclude<Dimension, 'time'>;
  if (q.kind === 'compare') {
    const [l, r] = [q.q, q.b!];
    // Turn the amount in the bigger unit into the smaller unit, then compare whole numbers.
    const [big, small] = factorOf(l.unit) > factorOf(r.unit) ? [l, r] : [r, l];
    const turned: Amount = { base: big.base, unit: small.unit };
    const side = compareSide(q);
    const [more, less] = l.base >= r.base ? [l, r] : [r, l];
    const inSmall = (x: Amount): Amount => ({ base: x.base, unit: small.unit });
    return {
      type: 'stairs',
      dimension,
      from: [big.unit],
      to: [small.unit],
      lines: [
        { key: 'rule', params: {} },
        ...stepLines(big, small.unit),
        side === 'same'
          ? { key: 'compare.same', params: { a: amount(turned), b: amount(small) } }
          : {
              key: 'compare.more',
              params: { more: amount(inSmall(more)), less: amount(inSmall(less)) },
            },
      ],
    };
  }
  return {
    type: 'stairs',
    dimension,
    from: [q.q.unit],
    to: [q.to!],
    lines: [{ key: 'rule', params: {} }, ...stepLines(q.q, q.to!), ...slipLine(q, chosen)],
  };
}

/** Every line key `explain` can give (for the translation and e2e coverage tests). */
export const LINE_KEYS = [
  'rule',
  'down',
  'up',
  'equals',
  'compare.same',
  'compare.more',
  'time.rule',
  'time.times',
  'time.divide',
  'time.fromMixed',
  'time.toMixed',
  'time.decimalHours',
  ...(
    [
      'factorTimes',
      'factorDivide',
      'directionDown',
      'directionUp',
      'comma',
      'hour100',
      'minute100',
    ] satisfies SlipKey[]
  ).map((k) => `slip.${k}`),
] as const;
