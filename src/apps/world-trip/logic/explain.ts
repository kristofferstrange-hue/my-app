import { countryByCode } from '../data/europe';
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
