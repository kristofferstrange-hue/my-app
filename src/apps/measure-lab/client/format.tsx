import { Fragment, type ReactNode } from 'react';
import type { Locale } from '../../types';
import type { Param } from '../logic/explain';
import { hundredthsOf, isMixed, mixedParts, type Amount, type Unit } from '../logic/units';

/**
 * Numbers and amounts in the kid's language (ENH-0058). Display only: the game and the server
 * work with whole base units; here a number is shown from its whole number of hundredths.
 *
 * - `Intl.NumberFormat` with our locale: a decimal comma in nb and fr, a point in en.
 * - A non-breaking space between a number and its unit (`1,5 m`), so they never wrap apart.
 * - Every amount has an accessible name with the full unit word and the right plural from our
 *   own catalog (Intl unit formatting has no decilitre): "1,5 metres", "1,5 meter",
 *   "1,5 mètre" (French: below 2 is singular), "2 hours 15 minutes".
 */

export type T = (key: string, options?: Record<string, unknown>) => string;

export const NBSP = '\u00a0';

const TAGS: Record<Locale, string> = { en: 'en-GB', nb: 'nb-NO', fr: 'fr-FR' };

const numberFormats = new Map<Locale, Intl.NumberFormat>();
const pluralRules = new Map<Locale, Intl.PluralRules>();

function numberFormat(locale: Locale): Intl.NumberFormat {
  let f = numberFormats.get(locale);
  if (!f) {
    f = new Intl.NumberFormat(TAGS[locale], { maximumFractionDigits: 2 });
    numberFormats.set(locale, f);
  }
  return f;
}

/** "one" or "other": our catalogs carry those two forms (French "many" is only for millions). */
export function pluralOf(locale: Locale, n: number): 'one' | 'other' {
  let r = pluralRules.get(locale);
  if (!r) {
    r = new Intl.PluralRules(TAGS[locale]);
    pluralRules.set(locale, r);
  }
  return r.select(n) === 'one' ? 'one' : 'other';
}

/** A number given in hundredths (`250` -> "2,5" in nb/fr, "2.5" in en). */
export const formatHundredths = (locale: Locale, hundredths: number): string =>
  numberFormat(locale).format(hundredths / 100);

/** A whole number ("1 000" in fr). */
export const formatNumber = (locale: Locale, n: number): string => numberFormat(locale).format(n);

const symbol = (t: T, u: Unit) => t(`unit.${u}`);
const word = (t: T, locale: Locale, u: Unit, value: number) =>
  t(`unitName.${u}.${pluralOf(locale, value)}`);

/** The parts of a mixed amount with their units: `2 h 15 min` -> [[2, h], [15, min]]. */
function mixedPieces(a: Amount): [number, Unit][] {
  const [big, small] = mixedParts(a);
  return a.unit === 'hmin'
    ? [
        [big, 'h'],
        [small, 'min'],
      ]
    : [
        [big, 'min'],
        [small, 's'],
      ];
}

/** What is shown: "1,5 m", "2 h 15 min" (number and unit glued by a no-break space). */
export function amountText(t: T, locale: Locale, a: Amount): string {
  if (isMixed(a.unit)) {
    return mixedPieces(a)
      .map(([n, u]) => `${formatNumber(locale, n)}${NBSP}${symbol(t, u)}`)
      .join(' ');
  }
  return `${formatHundredths(locale, hundredthsOf(a) ?? 0)}${NBSP}${symbol(t, a.unit)}`;
}

/** What is read out: "1,5 metres", "2 hours 15 minutes". */
export function amountName(t: T, locale: Locale, a: Amount): string {
  if (isMixed(a.unit)) {
    return mixedPieces(a)
      .map(([n, u]) => `${formatNumber(locale, n)} ${word(t, locale, u, n)}`)
      .join(' ');
  }
  const h = hundredthsOf(a) ?? 0;
  return `${formatHundredths(locale, h)} ${word(t, locale, a.unit, h / 100)}`;
}

/** An amount on screen, named with the full unit word. */
export function AmountView({
  a,
  t,
  locale,
  className,
}: {
  a: Amount;
  t: T;
  locale: Locale;
  className?: string;
}) {
  return (
    <span
      className={['ml-amount', className].filter(Boolean).join(' ')}
      role="img"
      aria-label={amountName(t, locale, a)}
      data-testid="ml-amount"
    >
      {amountText(t, locale, a)}
    </span>
  );
}

/**
 * Marks an amount in a translated string, replaced by its element afterwards. A private-use
 * character (never in our catalogs), as Fraction bakery's FRACTION_MARK.
 */
const MARK = '\uE000';
const MARK_RE = /\uE000(\d+)\uE000/;

/**
 * A translated line with amounts drawn as `AmountView` (any word order in any language) and
 * numbers and unit symbols as text. Punctuation right after an amount ("." or " ?") stays
 * on its line.
 */
export function rich(
  t: T,
  locale: Locale,
  key: string,
  params: Record<string, Param | string>,
): ReactNode {
  const values: Record<string, string> = {};
  const nodes: Amount[] = [];
  for (const [name, p] of Object.entries(params)) {
    if (typeof p === 'string') values[name] = p;
    else if (p.type === 'unit') values[name] = symbol(t, p.unit);
    else if (p.type === 'number') values[name] = formatHundredths(locale, p.hundredths);
    else {
      values[name] = `${MARK}${nodes.length}${MARK}`;
      nodes.push(p.amount);
    }
  }
  const parts = t(key, values).split(MARK_RE);
  if (parts.length === 1) return parts[0];
  // parts: text, index, text, index, ..., text
  const out: ReactNode[] = [parts[0]];
  for (let i = 1; i < parts.length; i += 2) {
    const amount = nodes[Number(parts[i])]!;
    const rest = parts[i + 1] ?? '';
    const glued = /^[^ \t\n]*/.exec(rest)?.[0] ?? '';
    out.push(
      <Fragment key={i}>
        <span className="ml-nowrap">
          <AmountView a={amount} t={t} locale={locale} />
          {glued}
        </span>
        {rest.slice(glued.length)}
      </Fragment>,
    );
  }
  return out;
}
