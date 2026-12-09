import {
  answerOf,
  compareTypeOf,
  firstOf,
  HALF,
  isSwapped,
  secondOf,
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
 *   8 is bigger, but the pieces are smaller).
 */

export interface Line {
  key: string;
  params: Record<string, number>;
}

export type Explanation =
  | { type: 'slices'; shape: Shape; fraction: Fraction; lines: Line[] }
  | { type: 'bars'; bars: [Fraction, Fraction]; lines: Line[] };

const HALF_KEY: Record<Relation, string> = { gt: 'more', lt: 'less', eq: 'exactly' };

export function explain(q: Question, chosen?: Choice): Explanation {
  const f = firstOf(q);
  switch (q.kind) {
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
  }
}
