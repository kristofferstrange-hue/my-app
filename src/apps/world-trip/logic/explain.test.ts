import { describe, expect, it } from 'vitest';
import en from '../i18n/en.json';
import fr from '../i18n/fr.json';
import nb from '../i18n/nb.json';
import { explainWrong, whyParams, type WhyLine } from './explain';

/** A tiny i18next stand-in: dotted keys and {{name}} placeholders. */
function translator(catalog: Record<string, unknown>) {
  const get = (key: string) =>
    key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], catalog);
  const lookup = (key: string) => String(get(key));
  const say = (line: WhyLine) =>
    lookup(`why.${line.key}`).replace(
      /\{\{(\w+)\}\}/g,
      (_, k: string) => whyParams(line, lookup)[k]!,
    );
  return { lookup, say };
}

describe('explainWrong', () => {
  it('a look-alike pick: the fact, what the pick is, and the mix-up line (en)', () => {
    const { lines, card } = explainWrong({ kind: 'capitalOf', country: 'SI', chosen: 'SK' });
    const { say } = translator(en);
    expect(lines.map(say)).toEqual([
      'Ljubljana is the capital of Slovenia, in Southern Europe.',
      'You picked Bratislava: that is the capital of Slovakia.',
      'Slovenia and Slovakia are easy to mix up.',
    ]);
    expect(card).toEqual(['SI', 'SK']);
  });

  it('a country pick explains the capital of the picked country', () => {
    const { lines } = explainWrong({ kind: 'countryOf', country: 'NO', chosen: 'IT' });
    const { say } = translator(en);
    expect(lines.map(say)).toEqual([
      'Oslo is the capital of Norway, in Northern Europe.',
      'You picked Italy: its capital is Rome.',
    ]);
  });

  it('no mix-up line for countries that are not look-alikes', () => {
    const { lines } = explainWrong({ kind: 'capitalOf', country: 'SI', chosen: 'CZ' });
    expect(lines.map((l) => l.key)).toEqual(['fact', 'pickedCapital']);
  });

  it('nb and fr read with their own names and regions (no "de la/du/des" in fr)', () => {
    const lines = explainWrong({ kind: 'capitalOf', country: 'FI', chosen: 'SE' }).lines;
    expect(lines.map(translator(nb).say)).toEqual([
      'Helsingfors er hovedstaden i Finland, i Nord-Europa.',
      'Du valgte Stockholm: det er hovedstaden i Sverige.',
      'Finland og Sverige er lette å blande sammen.',
    ]);
    const frLines = explainWrong({ kind: 'capitalOf', country: 'PT', chosen: 'NL' }).lines;
    expect(frLines.map(translator(fr).say)).toEqual([
      'Lisbonne est la capitale de ce pays : Portugal (Europe du Sud).',
      'Tu as choisi Amsterdam : c’est la capitale de ce pays : Pays-Bas.',
    ]);
  });

  it('French questions never put "de la / du / des" before a country', () => {
    for (const s of [fr.question.capitalOf, fr.question.countryOf, ...Object.values(fr.why)]) {
      expect(s).not.toMatch(/\b(de la|du|des|de l’|de) \{\{(country|a|b)\}\}/);
    }
  });
});
