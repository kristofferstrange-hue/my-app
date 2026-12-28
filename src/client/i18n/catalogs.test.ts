import { describe, expect, it } from 'vitest';
import { API_ERROR_CODES } from '../../shared/errors';
import {
  LOCALES,
  OFFERED_LOCALES,
  appCatalogLocales,
  type Locale,
} from '../../shared/i18n/locales';
import { UI_ERROR_CODES } from './errors';
import { checkNamespaceParity, checkParity, flattenCatalog, type Catalog } from './parity';
import { CORE_NAMESPACES, coreResources } from './resources';

/**
 * RELEASE-BLOCKING translation parity test (docs/testing.md section 2.4).
 *
 * Reads the catalog files from disk, so a new file is covered the moment it exists:
 * - core namespaces: `src/client/i18n/<locale>/<namespace>.json`
 * - learning apps:   `src/apps/<appId>/i18n/<locale>.json` -> namespace `app.<appId>`
 * - their cards:     `src/apps/<appId>/i18n/card.json`, all languages in one file (ADR-0007)
 * A failure message names the namespace, the key and the locale.
 */

type Namespaces = Record<string, Partial<Record<Locale, Catalog>>>;

const coreFiles = import.meta.glob<Catalog>('./*/*.json', { eager: true, import: 'default' });
const appFiles = import.meta.glob<Catalog>(
  ['../../apps/*/i18n/*.json', '!../../apps/*/i18n/card.json'],
  { eager: true, import: 'default' },
);
const cardFiles = import.meta.glob<Partial<Record<Locale, Catalog>>>(
  '../../apps/*/i18n/card.json',
  { eager: true, import: 'default' },
);

function collect(files: Record<string, Catalog>, pattern: RegExp, prefix: string): Namespaces {
  const out: Namespaces = {};
  for (const [path, catalog] of Object.entries(files)) {
    const match = pattern.exec(path);
    if (!match?.groups) throw new Error(`Unexpected catalog file: ${path}`);
    const { ns, locale } = match.groups as { ns: string; locale: string };
    if (!(LOCALES as readonly string[]).includes(locale)) {
      throw new Error(`Catalog for unsupported locale "${locale}": ${path}`);
    }
    (out[prefix + ns] ??= {})[locale as Locale] = catalog;
  }
  return out;
}

const core = collect(coreFiles, /^\.\/(?<locale>[^/]+)\/(?<ns>[^/]+)\.json$/, '');
const apps = collect(appFiles, /\/apps\/(?<ns>[^/]+)\/i18n\/(?<locale>[^/]+)\.json$/, 'app.');
const cards: Namespaces = Object.fromEntries(
  Object.entries(cardFiles).map(([path, card]) => [`app.${path.split('/').at(-3)}`, card]),
);

describe('translation catalogs (release-blocking)', () => {
  it('found the core catalogs on disk', () => {
    expect(Object.keys(core)).toContain('common');
  });

  it('core: every key exists in every locale (en, nb, fr), no value is empty, placeholders match', () => {
    expect(Object.keys(core.common ?? {}).sort()).toEqual([...LOCALES].sort());
    const problems = checkParity(core, LOCALES);
    expect(problems, `Translation problems:\n${problems.join('\n')}`).toEqual([]);
  });

  // ENH-0036: an app must be complete in every OFFERED language plus any language it ships.
  // A game without French therefore blocks offering French (no English fallback in a fr game).
  it('apps: complete in every offered language and in every language they ship', () => {
    const problems = Object.keys(apps)
      .sort()
      .flatMap((ns) => checkNamespaceParity(ns, apps[ns] ?? {}, appCatalogLocales(apps[ns] ?? {})));
    expect(problems, `Translation problems:\n${problems.join('\n')}`).toEqual([]);
  });

  it('app cards: every game has title and description in every offered language', () => {
    expect(Object.keys(cards).sort()).toEqual(Object.keys(apps).sort());
    const problems = Object.entries(cards).flatMap(([ns, card]) => {
      const locales = appCatalogLocales(card);
      const missing = locales.flatMap((l) =>
        ['title', 'description']
          .filter((key) => !(key in (card[l] ?? {})))
          .map((key) => `${ns} card: "${key}" is missing in ${l}`),
      );
      return missing.length ? missing : checkNamespaceParity(`${ns} card`, card, locales);
    });
    expect(problems, `Translation problems:\n${problems.join('\n')}`).toEqual([]);
  });

  it('app cards: each text has one home (card.json or <locale>.json, not both)', () => {
    const twice = Object.entries(cards).flatMap(([ns, card]) =>
      LOCALES.flatMap((l) =>
        Object.keys(card[l] ?? {})
          .filter((key) => key in (apps[ns]?.[l] ?? {}))
          .map((key) => `${ns}: "${key}" is in card.json and ${l}.json`),
      ),
    );
    expect(twice).toEqual([]);
  });

  it('offers only supported languages, English first', () => {
    expect(OFFERED_LOCALES[0]).toBe('en');
    for (const l of OFFERED_LOCALES) expect(LOCALES).toContain(l);
  });

  it('every core namespace file on disk is bundled in resources.ts', () => {
    expect([...CORE_NAMESPACES].sort()).toEqual(Object.keys(core).sort());
    for (const locale of LOCALES) {
      expect(Object.keys(coreResources[locale]).sort()).toEqual(Object.keys(core).sort());
    }
  });

  it.each(LOCALES)('every error code has text in common.errors (%s)', (locale) => {
    const keys = flattenCatalog(core.common?.[locale] ?? {});
    const missing = UI_ERROR_CODES.filter((code) => !keys.has(`errors.${code}`));
    expect(missing, `missing common.errors.* in ${locale}`).toEqual([]);
    expect(UI_ERROR_CODES).toEqual(expect.arrayContaining([...API_ERROR_CODES]));
  });
});
