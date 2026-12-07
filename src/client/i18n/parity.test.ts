import { describe, expect, it } from 'vitest';
import { checkNamespaceParity, checkParity, flattenCatalog, placeholders } from './parity';

/** The fixtures below are two-locale catalogs; the real catalogs use every locale (default). */
const EN_NB = ['en', 'nb'] as const;

describe('flattenCatalog', () => {
  it('turns nested objects into dotted keys', () => {
    const flat = flattenCatalog({ a: { b: 'x', c: { d: 'y' } }, e: 'z' });
    expect([...flat.entries()]).toEqual([
      ['a.b', 'x'],
      ['a.c.d', 'y'],
      ['e', 'z'],
    ]);
  });
});

describe('placeholders', () => {
  it('finds i18next {{name}} placeholders, sorted and de-duplicated', () => {
    expect(placeholders('Hi {{name}}, you have {{ count }} stars, {{name}}!')).toEqual([
      'count',
      'name',
    ]);
    expect(placeholders('{{when, datetime}}')).toEqual(['when']);
    expect(placeholders('no placeholders')).toEqual([]);
  });
});

describe('checkNamespaceParity', () => {
  it('passes when both locales have the same non-empty keys', () => {
    expect(
      checkNamespaceParity(
        'common',
        {
          en: { a: { b: 'Hello {{name}}' } },
          nb: { a: { b: 'Hei {{name}}' } },
        },
        EN_NB,
      ),
    ).toEqual([]);
  });

  it('fails naming a key that exists in en but not in nb', () => {
    expect(
      checkNamespaceParity(
        'common',
        {
          en: { hello: { title: 'Hello!', body: 'Hi' } },
          nb: { hello: { body: 'Hei' } },
        },
        EN_NB,
      ),
    ).toEqual(['common: "hello.title" is missing in nb']);
  });

  it('fails naming a key that exists in nb but not in en', () => {
    expect(checkNamespaceParity('auth', { en: {}, nb: { extra: 'Ekstra' } }, EN_NB)).toEqual([
      'auth: "extra" is missing in en',
    ]);
  });

  it('fails naming an empty or whitespace-only value', () => {
    expect(
      checkNamespaceParity('common', { en: { a: 'A', b: 'B' }, nb: { a: '', b: '   ' } }, EN_NB),
    ).toEqual(['common: "a" is empty in nb', 'common: "b" is empty in nb']);
  });

  it('fails on values that are not strings', () => {
    expect(checkNamespaceParity('common', { en: { a: 'A' }, nb: { a: 3 } }, EN_NB)).toEqual([
      'common: "a" in nb is not a string',
    ]);
  });

  it('fails when placeholders differ between locales', () => {
    expect(
      checkNamespaceParity(
        'common',
        { en: { a: 'Hi {{name}}' }, nb: { a: 'Hei {{navn}}' } },
        EN_NB,
      ),
    ).toEqual(['common: "a" has placeholders [navn] in nb but [name] in en']);
  });

  it('checks en, nb and fr by default (ENH-0036)', () => {
    expect(checkNamespaceParity('home', { en: { a: 'A' }, nb: { a: 'A' } })).toEqual([
      'home: the whole namespace is missing in fr',
    ]);
    expect(
      checkNamespaceParity('home', { en: { a: 'A' }, nb: { a: 'A' }, fr: { b: 'B' } }),
    ).toEqual([
      'home: "a" is missing in fr',
      'home: "b" is missing in en',
      'home: "b" is missing in nb',
    ]);
  });

  it('fails when a whole locale catalog is missing', () => {
    expect(checkNamespaceParity('admin', { en: { a: 'A' } }, EN_NB)).toEqual([
      'admin: the whole namespace is missing in nb',
    ]);
  });
});

describe('checkParity', () => {
  it('checks every namespace', () => {
    expect(
      checkParity(
        {
          common: { en: { a: 'A' }, nb: { a: 'A' } },
          'app.demo': { en: { title: 'Demo' }, nb: {} },
        },
        EN_NB,
      ),
    ).toEqual(['app.demo: "title" is missing in nb']);
  });
});
