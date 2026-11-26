import { LOCALES, type Locale } from '../../shared/i18n/locales';

/**
 * Translation parity checks (docs/testing.md section 2.4). Pure functions, used by the
 * release-blocking `catalogs.test.ts`. Every problem is reported as one readable line that
 * names the namespace, the key and the locale, e.g.
 *
 *   common: "hello.title" is missing in nb
 */

export type Catalog = Record<string, unknown>;

/** Flattens nested catalog objects to dotted keys: `{ a: { b: 'x' } }` -> `a.b`. */
export function flattenCatalog(catalog: Catalog, prefix = ''): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const [key, value] of Object.entries(catalog)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      for (const [k, v] of flattenCatalog(value as Catalog, path)) out.set(k, v);
    } else {
      out.set(path, value);
    }
  }
  return out;
}

/** Interpolation placeholder names in a string: `"Hi {{ name }}, {{count}}"` -> `count,name`. */
export function placeholders(text: string): string[] {
  const names = new Set<string>();
  for (const match of text.matchAll(/\{\{\s*([^}\s,]+)[^}]*\}\}/g)) names.add(match[1] as string);
  return [...names].sort();
}

/**
 * Compares one namespace across all locales. Returns an empty list when the catalogs are in
 * parity: same keys everywhere, every value a non-empty string, same placeholders.
 */
export function checkNamespaceParity(
  namespace: string,
  byLocale: Partial<Record<Locale, Catalog>>,
  locales: readonly Locale[] = LOCALES,
): string[] {
  const problems: string[] = [];
  const flat = new Map<Locale, Map<string, unknown>>();

  for (const locale of locales) {
    const catalog = byLocale[locale];
    if (!catalog) {
      problems.push(`${namespace}: the whole namespace is missing in ${locale}`);
      continue;
    }
    flat.set(locale, flattenCatalog(catalog));
  }

  const allKeys = new Set<string>();
  for (const keys of flat.values()) for (const key of keys.keys()) allKeys.add(key);

  for (const key of [...allKeys].sort()) {
    let reference: { locale: Locale; names: string[] } | undefined;
    for (const [locale, keys] of flat) {
      if (!keys.has(key)) {
        problems.push(`${namespace}: "${key}" is missing in ${locale}`);
        continue;
      }
      const value = keys.get(key);
      if (typeof value !== 'string') {
        problems.push(`${namespace}: "${key}" in ${locale} is not a string`);
        continue;
      }
      if (value.trim() === '') {
        problems.push(`${namespace}: "${key}" is empty in ${locale}`);
        continue;
      }
      const names = placeholders(value);
      if (!reference) {
        reference = { locale, names };
      } else if (names.join(',') !== reference.names.join(',')) {
        problems.push(
          `${namespace}: "${key}" has placeholders [${names.join(', ')}] in ${locale} ` +
            `but [${reference.names.join(', ')}] in ${reference.locale}`,
        );
      }
    }
  }
  return problems;
}

/** Runs `checkNamespaceParity` for every namespace in `{ [namespace]: { [locale]: catalog } }`. */
export function checkParity(
  namespaces: Record<string, Partial<Record<Locale, Catalog>>>,
  locales: readonly Locale[] = LOCALES,
): string[] {
  return Object.keys(namespaces)
    .sort()
    .flatMap((ns) => checkNamespaceParity(ns, namespaces[ns] ?? {}, locales));
}
