import { countryByCode } from '../data/europe';
import { flagOf, type ColourName, type FlagLayout } from '../data/flags';
import { areLookalikes } from '../data/lookalikes';
import type { QuestionKind } from './questions';

/**
 * What a wrong answer teaches (ENH-0045). Data-driven, so there is no per-country prose to
 * translate: every line is one i18n key (namespace `app.world-trip`, under `why.`) filled with
 * names from `country.<CODE>`, `capital.<CODE>` and `region.<R>`.
 *
 * - `fact`: "Ljubljana is the capital of Slovenia, in Southern Europe."
 * - `pickedCapital` / `pickedCountry`: what the kid's pick really is: "You picked Bratislava:
 *   that is the capital of Slovakia." / "You picked Slovakia: its capital is Bratislava."
 * - `mixUp`: when the two are in the look-alike table: "Slovakia and Slovenia are easy to mix up."
 * The card under the lines shows "Country → Capital" for both (`card`).
 */
export type WhyKey = 'fact' | 'pickedCapital' | 'pickedCountry' | 'mixUp';

export interface WhyLine {
  key: WhyKey;
  /** The country the line is about (for `mixUp`: the right one). */
  country: string;
  /** `mixUp` only: the country the kid picked. */
  other?: string;
}

export interface Explanation {
  lines: WhyLine[];
  /** Country codes for the "Country → Capital" card: the right one first, then the pick. */
  card: string[];
}

export function explainWrong(q: {
  kind: QuestionKind;
  country: string;
  chosen: string;
}): Explanation {
  const lines: WhyLine[] = [{ key: 'fact', country: q.country }];
  const card = [q.country];
  if (q.chosen !== q.country && countryByCode(q.chosen)) {
    lines.push({
      key: q.kind === 'capitalOf' ? 'pickedCapital' : 'pickedCountry',
      country: q.chosen,
    });
    card.push(q.chosen);
    if (areLookalikes(q.country, q.chosen)) {
      lines.push({ key: 'mixUp', country: q.country, other: q.chosen });
    }
  }
  return { lines, card };
}

/** Looks up a key in the app namespace (the client passes i18next's `t`). */
export type Lookup = (key: string) => string;

/** The interpolation values for one line, as names in the current language. */
export function whyParams(line: WhyLine, t: Lookup): Record<string, string> {
  const country = (c: string) => t(`country.${c}`);
  const capital = (c: string) => t(`capital.${c}`);
  if (line.key === 'mixUp') return { a: country(line.country), b: country(line.other ?? '') };
  const params: Record<string, string> = {
    country: country(line.country),
    capital: capital(line.country),
  };
  if (line.key === 'fact') params.region = t(`region.${countryByCode(line.country)?.region}`);
  return params;
}

/** Which of Otto's 3 gentle lines after a wrong answer: varies with the question number. */
export const ottoWrongLine = (index: number): 1 | 2 | 3 =>
  ((Math.abs(Math.trunc(index)) % 3) + 1) as 1 | 2 | 3;

// ---- flags (ENH-0050) ----

/**
 * The one hint after a wrong flag pick, from the two flags' data (no per-country prose):
 * - `emblem`: same stripes, the emblem is the difference (Romania / Andorra / Moldova,
 *   Slovakia / Slovenia / Russia);
 * - `direction`: stripes across vs. up and down (Belgium / Germany, France / Netherlands);
 * - `order`: same colours, other order (Monaco / Poland, Russia / Serbia);
 * - `pattern`: same colours, other shapes (Denmark / Switzerland);
 * - `colours`: anything else (Ireland / Italy, Netherlands / Luxembourg).
 */
export type FlagHint = 'emblem' | 'direction' | 'order' | 'pattern' | 'colours';

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);
const sameSet = (a: readonly string[], b: readonly string[]) => {
  const sa = new Set(a);
  const sb = new Set(b);
  return sa.size === sb.size && [...sa].every((x) => sb.has(x));
};
const striped = (layout: FlagLayout) => layout === 'h' || layout === 'v';

export function flagHint(right: string, picked: string): FlagHint {
  const a = flagOf(right);
  const b = flagOf(picked);
  if (!a || !b) return 'colours';
  if (a.layout === b.layout && sameList(a.colours, b.colours)) return 'emblem';
  if (striped(a.layout) && striped(b.layout) && a.layout !== b.layout) return 'direction';
  if (sameSet(a.colours, b.colours)) {
    if (a.layout !== b.layout) return 'pattern';
    return striped(a.layout) ? 'order' : 'colours';
  }
  return 'colours';
}

export interface FlagColoursLine {
  country: string;
  colours: readonly ColourName[];
  emblem: boolean;
}

export interface FlagExplanation {
  hint: FlagHint;
  /** The right flag first, then the picked one: both shown side by side, with these colours. */
  flags: FlagColoursLine[];
}

export function explainWrongFlag(q: { country: string; chosen: string }): FlagExplanation {
  const flags = [q.country, q.chosen]
    .filter((c, i) => i === 0 || (c !== q.country && flagOf(c)))
    .map((country) => {
      const spec = flagOf(country);
      return { country, colours: spec?.colours ?? [], emblem: spec?.emblem ?? false };
    });
  return { hint: flagHint(q.country, q.chosen), flags };
}

/** "Ireland: green, white, orange." in the current language (`why.flagColours[Emblem]`). */
export function flagColoursParams(line: FlagColoursLine, t: Lookup): Record<string, string> {
  return {
    country: t(`country.${line.country}`),
    colours: line.colours.map((c) => t(`colour.${c}`)).join(', '),
  };
}
