/**
 * The countries of World trip (ENH-0045, ADR-0006): the 44 states of the UN M49 "Europe"
 * region plus Cyprus. Codes are ISO 3166-1 alpha-2 and are what travels to the server; names
 * live in `../i18n/*.json` under `country.<CODE>` and `capital.<CODE>` (our own strings, never
 * `Intl.DisplayNames` at runtime).
 *
 * `region` is the UN M49 subregion (N/W/S/E; Cyprus counted as S). `capitalQuestion` is false
 * for the four city-states whose capital has the country's name: they stay in the table for the
 * flags slice (ENH-0050) but get no capital question and are never an option.
 */
export type Region = 'N' | 'W' | 'S' | 'E';

export interface Country {
  code: string;
  region: Region;
  capitalQuestion: boolean;
}

export const EUROPE: readonly Country[] = [
  { code: 'AL', region: 'S', capitalQuestion: true },
  { code: 'AD', region: 'S', capitalQuestion: true },
  { code: 'AT', region: 'W', capitalQuestion: true },
  { code: 'BY', region: 'E', capitalQuestion: true },
  { code: 'BE', region: 'W', capitalQuestion: true },
  { code: 'BA', region: 'S', capitalQuestion: true },
  { code: 'BG', region: 'E', capitalQuestion: true },
  { code: 'HR', region: 'S', capitalQuestion: true },
  { code: 'CY', region: 'S', capitalQuestion: true },
  { code: 'CZ', region: 'E', capitalQuestion: true },
  { code: 'DK', region: 'N', capitalQuestion: true },
  { code: 'EE', region: 'N', capitalQuestion: true },
  { code: 'FI', region: 'N', capitalQuestion: true },
  { code: 'FR', region: 'W', capitalQuestion: true },
  { code: 'DE', region: 'W', capitalQuestion: true },
  { code: 'GR', region: 'S', capitalQuestion: true },
  { code: 'HU', region: 'E', capitalQuestion: true },
  { code: 'IS', region: 'N', capitalQuestion: true },
  { code: 'IE', region: 'N', capitalQuestion: true },
  { code: 'IT', region: 'S', capitalQuestion: true },
  { code: 'LV', region: 'N', capitalQuestion: true },
  { code: 'LI', region: 'W', capitalQuestion: true },
  { code: 'LT', region: 'N', capitalQuestion: true },
  { code: 'LU', region: 'W', capitalQuestion: false },
  { code: 'MT', region: 'S', capitalQuestion: true },
  { code: 'MD', region: 'E', capitalQuestion: true },
  { code: 'MC', region: 'W', capitalQuestion: false },
  { code: 'ME', region: 'S', capitalQuestion: true },
  { code: 'NL', region: 'W', capitalQuestion: true },
  { code: 'MK', region: 'S', capitalQuestion: true },
  { code: 'NO', region: 'N', capitalQuestion: true },
  { code: 'PL', region: 'E', capitalQuestion: true },
  { code: 'PT', region: 'S', capitalQuestion: true },
  { code: 'RO', region: 'E', capitalQuestion: true },
  { code: 'RU', region: 'E', capitalQuestion: true },
  { code: 'SM', region: 'S', capitalQuestion: false },
  { code: 'RS', region: 'S', capitalQuestion: true },
  { code: 'SK', region: 'E', capitalQuestion: true },
  { code: 'SI', region: 'S', capitalQuestion: true },
  { code: 'ES', region: 'S', capitalQuestion: true },
  { code: 'SE', region: 'N', capitalQuestion: true },
  { code: 'CH', region: 'W', capitalQuestion: true },
  { code: 'UA', region: 'E', capitalQuestion: true },
  { code: 'GB', region: 'N', capitalQuestion: true },
  { code: 'VA', region: 'S', capitalQuestion: false },
];

export const REGIONS: readonly Region[] = ['N', 'W', 'S', 'E'];

/** Every code in the table (45). */
export const ALL_CODES: readonly string[] = EUROPE.map((c) => c.code);

/** The 41 countries that get capital questions: the only codes a round can ask or choose. */
export const CAPITAL_CODES: readonly string[] = EUROPE.filter((c) => c.capitalQuestion).map(
  (c) => c.code,
);

const BY_CODE = new Map(EUROPE.map((c) => [c.code, c]));

/** The country with this code, or undefined. */
export const countryByCode = (code: string): Country | undefined => BY_CODE.get(code);

/** A code that can be asked about or chosen (one of the 41). */
export const isCapitalCode = (code: string): boolean => BY_CODE.get(code)?.capitalQuestion === true;
