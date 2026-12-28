import { appCatalogLocales, type Locale } from '../shared/i18n/locales';
import { APP_ID_MAX_LENGTH, APP_ID_PATTERN, type AnyAppDefinition } from './types';

/** Looks up a dotted key (`round.title`) in a nested catalog. */
function hasKey(catalog: Record<string, unknown>, key: string): boolean {
  let node: unknown = catalog;
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object') return false;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' && node.trim() !== '';
}

/**
 * Problems with a list of app definitions plus what was found on disk for each id: a client, an
 * icon and the languages with a text file (`i18n/<locale>.json`). Pure, so
 * the registry test can run it on the real registry and on broken examples. Empty means fine.
 */
export function checkApps(
  apps: readonly AnyAppDefinition[],
  {
    clientIds,
    iconIds,
    textLocales,
  }: {
    clientIds: ReadonlySet<string>;
    iconIds: ReadonlySet<string>;
    textLocales: ReadonlyMap<string, ReadonlySet<Locale>>;
  },
): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const app of apps) {
    const id = app.id;
    if (!APP_ID_PATTERN.test(id) || id.length < 2 || id.length > APP_ID_MAX_LENGTH)
      problems.push(`${id}: id must be kebab-case, 2 to ${APP_ID_MAX_LENGTH} characters`);
    if (seen.has(id)) problems.push(`${id}: registered twice`);
    seen.add(id);
    if (!Number.isInteger(app.version) || app.version < 1)
      problems.push(`${id}: version must be a whole number >= 1`);
    for (const locale of appCatalogLocales(app.card)) {
      const catalog = app.card[locale] ?? {};
      for (const key of [app.titleKey, app.descriptionKey]) {
        if (!hasKey(catalog, key)) problems.push(`${id}: "${key}" is missing in ${locale}`);
      }
      if (!textLocales.get(id)?.has(locale))
        problems.push(`${id}: no src/apps/${id}/i18n/${locale}.json`);
    }
    if (!clientIds.has(id)) problems.push(`${id}: no src/apps/${id}/client/App.tsx`);
    if (!iconIds.has(id)) problems.push(`${id}: no src/apps/${id}/icon.svg`);
    const initial = app.server.initialProgress();
    if (!Number.isInteger(initial.xp) || !Number.isInteger(initial.level))
      problems.push(`${id}: initialProgress() xp and level must be whole numbers`);
  }
  return problems;
}
