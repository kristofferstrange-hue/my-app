import { describe, expect, it } from 'vitest';
import en from '../i18n/en.json';
import fr from '../i18n/fr.json';
import nb from '../i18n/nb.json';
import { ALL_CODES, CAPITAL_CODES, EUROPE, REGIONS } from './europe';
import { LOOKALIKES, areLookalikes, lookalikesOf } from './lookalikes';

const CATALOGS = { en, nb, fr } as const;
type Lang = keyof typeof CATALOGS;
const LANGS = Object.keys(CATALOGS) as Lang[];

describe('the Europe table (ADR-0006)', () => {
  it('has the 44 UN M49 Europe states plus Cyprus, each once, as ISO alpha-2 codes', () => {
    expect(EUROPE).toHaveLength(45);
    expect(new Set(ALL_CODES).size).toBe(45);
    for (const c of EUROPE) {
      expect(c.code).toMatch(/^[A-Z]{2}$/);
      expect(REGIONS).toContain(c.region);
    }
    expect(ALL_CODES).toContain('CY');
    // No disputed territories in slice 1.
    for (const disputed of ['XK', 'GI', 'FO', 'AX', 'IM', 'JE', 'GG', 'SJ']) {
      expect(ALL_CODES).not.toContain(disputed);
    }
  });

  it('the four city-states have no capital question; the other 41 do', () => {
    expect(EUROPE.filter((c) => !c.capitalQuestion).map((c) => c.code)).toEqual([
      'LU',
      'MC',
      'SM',
      'VA',
    ]);
    expect(CAPITAL_CODES).toHaveLength(41);
  });

  it.each(LANGS)('every code has a country and a capital name in %s', (lang) => {
    const cat = CATALOGS[lang];
    expect(Object.keys(cat.country).sort()).toEqual([...ALL_CODES].sort());
    expect(Object.keys(cat.capital).sort()).toEqual([...ALL_CODES].sort());
    for (const code of ALL_CODES) {
      const country = cat.country[code as keyof typeof cat.country];
      const capital = cat.capital[code as keyof typeof cat.capital];
      expect(country.trim()).not.toBe('');
      expect(capital.trim()).not.toBe('');
    }
  });

  it.each(LANGS)('no two countries or two asked capitals share a name in %s', (lang) => {
    const cat = CATALOGS[lang];
    const countries = ALL_CODES.map((c) => cat.country[c as keyof typeof cat.country]);
    const capitals = CAPITAL_CODES.map((c) => cat.capital[c as keyof typeof cat.capital]);
    expect(new Set(countries).size).toBe(countries.length);
    expect(new Set(capitals).size).toBe(capitals.length);
  });

  it('keeps the names from the item table (spot checks, incl. the two nb names to confirm)', () => {
    expect(en.country.BA).toBe('Bosnia and Herzegovina');
    expect(nb.country.MK).toBe('Nord-Makedonia');
    expect(fr.capital.AD).toBe('Andorre-la-Vieille');
    expect(nb.capital.FI).toBe('Helsingfors');
    expect(nb.capital.RO).toBe('Bucuresti');
    expect(fr.capital.MD).toBe('Chișinău');
  });
});

/**
 * ADR-0006: our names are checked against `Intl.DisplayNames` in Node, a free second opinion
 * that is never used at runtime. Every difference must be on this reviewed allowlist. An entry
 * may stop differing on another ICU version; that is fine (allowed, not required).
 */
const INTL_ALLOWLIST: Record<Lang, Record<string, string>> = {
  en: { BA: 'we write "and", ICU writes "&"' },
  nb: { LU: 'item table uses Luxembourg (ICU: Luxemburg); to confirm in the Norwegian check' },
  fr: { VA: 'kid-friendly "Vatican" (ICU: État de la Cité du Vatican)' },
};

describe('names cross-checked with Intl.DisplayNames (Node, test only)', () => {
  it.each(LANGS)('every %s country name matches ICU or is on the allowlist', (lang) => {
    const intl = new Intl.DisplayNames([lang], { type: 'region' });
    const cat = CATALOGS[lang];
    const differs = ALL_CODES.filter(
      (code) => intl.of(code) !== cat.country[code as keyof typeof cat.country],
    );
    const unexpected = differs.filter((code) => !(code in INTL_ALLOWLIST[lang]));
    expect(
      unexpected.map(
        (c) => `${c}: ours ${cat.country[c as keyof typeof cat.country]}, ICU ${intl.of(c)}`,
      ),
    ).toEqual([]);
  });

  it('the allowlist only names real codes', () => {
    for (const lang of LANGS) {
      for (const code of Object.keys(INTL_ALLOWLIST[lang])) expect(ALL_CODES).toContain(code);
    }
  });
});

describe('look-alikes', () => {
  it('only use codes from the table', () => {
    for (const group of LOOKALIKES) for (const c of group) expect(ALL_CODES).toContain(c);
  });

  it('finds every partner across groups', () => {
    expect(lookalikesOf('SK').sort()).toEqual(['CZ', 'SI']);
    expect(lookalikesOf('NO').sort()).toEqual(['DK', 'FI', 'SE']);
    expect(lookalikesOf('AL')).toEqual([]);
    expect(areLookalikes('SK', 'SI')).toBe(true);
    expect(areLookalikes('SI', 'SK')).toBe(true);
    expect(areLookalikes('SI', 'CZ')).toBe(false);
    expect(areLookalikes('SK', 'SK')).toBe(false);
  });
});
