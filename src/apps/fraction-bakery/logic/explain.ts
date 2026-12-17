import {
  answerOf,
  compareTypeOf,
  firstOf,
  gcd,
  HALF,
  hundredthsOf,
  isDecimalKind,
  isSwapped,
  sameValue,
  scaledOf,
  secondOf,
  simplest,
  slipOf,
  type Choice,
  type Fraction,
  type Question,
  type Relation,
  type Shape,
} from './fractions';

/**
 * "Let's look at the slices" after a wrong answer (ENH-0044). Pure: returns what to draw and
 * i18n keys (namespace `app.fraction-bakery`, under `why.`) with their values. The client draws:
 *
 * - name / pick: the picture again with every slice numbered 1..d and the coloured ones
 *   counted, "The pizza is cut into 8 equal slices. 3 are coloured, so it is 3/8.", what the
 *   top and bottom numbers mean and, when the kid swapped them (8/3), one more line;
 * - half: the fraction and 1/2 as two bars of the same length, and "double the coloured
 *   slices" (whole numbers, also for an odd cut);
 * - compare: both fractions as bars of the same length, one above the other, and the rule
 *   (same bottom: same size slices; same top: more slices means smaller slices; 1/8 vs 1/4:
 *   8 is bigger, but the pieces are smaller);
 * - equiv and simplify (ENH-0048): the two pictures side by side, the finer one made by cutting
 *   every slice of the other into k (thin cut lines), so the coloured area is visibly the same,
 *   and the equation line `2/4 = (2 × 2)/(4 × 2) = 4/8` or `6/8 = (6 : 2)/(8 : 2) = 3/4`.
 *   Simplify also says "You can still divide by 4." when the kid picked 12/16 for 6/8.
 * - percent and decimal (ENH-0049): the 10 x 10 chocolate bar with h of its 100 squares coloured
 *   (whole columns are tenths), the chain `3/4 = 75/100 = 75 % = 0.75`, "3/4 of the bar is 75 of
 *   the 100 squares", "Percent means "out of 100"" or "0.75 is 75 hundredths", and for the
 *   tenths/hundredths slip (0.04 or 4/100 for 0.4) "Not 4 hundredths: that is 0.04". The client
 *   formats the percents and decimals for the locale (`h`, `wrong` are whole hundredths).
 */

export interface Line {
  key: string;
  params: Record<string, number>;
}

/** `from = (from.n op k)/(from.d op k) = to`. */
export interface Equation {
  from: Fraction;
  op: 'times' | 'divide';
  k: number;
  to: Fraction;
}

export type Explanation =
  | { type: 'slices'; shape: Shape; fraction: Fraction; lines: Line[] }
  | { type: 'bars'; bars: [Fraction, Fraction]; lines: Line[] }
  | {
      type: 'cut';
      shape: Shape;
      /** The two pictures in the order shown; `cut` is the finer one, cut into `k`. */
      pictures: [{ fraction: Fraction; cut: number }, { fraction: Fraction; cut: number }];
      equation: Equation;
      lines: Line[];
    }
  | {
      type: 'hundred';
      /** The fraction asked about, and the same amount in hundredths (1..99). */
      fraction: Fraction;
      h: number;
      lines: Line[];
    };

const HALF_KEY: Record<Relation, string> = { gt: 'more', lt: 'less', eq: 'exactly' };

/** The kid's pick as whole hundredths, if it is a percent, a decimal or a fraction of 100. */
function pickedHundredths(chosen: Choice | undefined): number | null {
  if (typeof chosen === 'number') return chosen;
  if (chosen && typeof chosen === 'object' && 100 % chosen.d === 0) {
    return hundredthsOf(chosen);
  }
  return null;
}

export function explain(q: Question, chosen?: Choice): Explanation {
  const f = firstOf(q);
  switch (q.kind) {
    case 'toPercent':
    case 'fromPercent':
    case 'toDecimal':
    case 'fromDecimal': {
      const h = hundredthsOf(f);
      const lines: Line[] = [{ key: 'hundred', params: { count: h, h } }];
      if (isDecimalKind(q.kind)) {
        lines.push({ key: 'decimalIs', params: { count: h, h } });
        const slip = slipOf(h);
        if (slip !== null && pickedHundredths(chosen) === slip) {
          lines.push({ key: 'slip', params: { count: slip, wrong: slip } });
        }
      } else {
        lines.push({ key: 'percentMeans', params: {} });
      }
      return { type: 'hundred', fraction: f, h, lines };
    }
    case 'name':
    case 'pick': {
      const lines: Line[] = [
        { key: `cut.${q.shape}`, params: { count: f.n, n: f.n, d: f.d } },
        { key: `numbers.${q.shape}`, params: {} },
      ];
      if (chosen !== undefined && isSwapped(q, chosen)) lines.push({ key: 'swapped', params: {} });
      return { type: 'slices', shape: q.shape, fraction: f, lines };
    }
    case 'half': {
      const rel = answerOf(q) as Relation;
      return {
        type: 'bars',
        bars: [f, HALF],
        lines: [{ key: `half.${HALF_KEY[rel]}`, params: { n: f.n, twice: 2 * f.n, d: f.d } }],
      };
    }
    case 'compare': {
      const b = secondOf(q);
      const type = compareTypeOf(q);
      const lines: Line[] = [];
      if (type === 'sameD') lines.push({ key: 'rule.sameD', params: {} });
      else if (type === 'halves') lines.push({ key: 'rule.halves', params: {} });
      else {
        lines.push({ key: 'rule.sameN', params: {} });
        if (type === 'unit') {
          lines.push({
            key: 'rule.unit',
            params: { big: Math.max(f.d, b.d), small: Math.min(f.d, b.d) },
          });
        }
      }
      return { type: 'bars', bars: [f, b], lines };
    }
    case 'equiv': {
      const k = q.k ?? 1;
      const big = scaledOf(q);
      return {
        type: 'cut',
        shape: q.shape,
        pictures: [
          { fraction: f, cut: 1 },
          { fraction: big, cut: k },
        ],
        equation: { from: f, op: 'times', k, to: big },
        lines: [{ key: 'cutEvery', params: { k } }],
      };
    }
    case 'simplify': {
      const g = gcd(f.n, f.d);
      const small = simplest(f);
      const lines: Line[] = [{ key: 'divide', params: { g } }];
      // 12/16 for 6/8: the right size, but not simplest yet.
      if (chosen !== undefined && typeof chosen === 'object' && sameValue(chosen, f)) {
        const left = gcd(chosen.n, chosen.d);
        if (left > 1) lines.push({ key: 'still', params: { g: left } });
      }
      return {
        type: 'cut',
        shape: q.shape,
        pictures: [
          { fraction: f, cut: g },
          { fraction: small, cut: 1 },
        ],
        equation: { from: f, op: 'divide', k: g, to: small },
        lines,
      };
    }
  }
}
