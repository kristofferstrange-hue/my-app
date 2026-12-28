import type { i18n as I18n } from 'i18next';
import { createI18n as createHostI18n, registerAppNamespaces } from '../client/i18n';
import type { Locale } from '../shared/i18n/locales';
import type { AnyAppDefinition, AppTexts } from './types';

/**
 * TEST-ONLY: `createI18n` for a game's own tests. Same call as the real one, but the games' full
 * texts are registered at once, as `AppHost` does before a game's first render (ADR-0007). Never
 * import this from app code: it pulls every game's texts in statically.
 */
const files = import.meta.glob<Record<string, unknown>>(
  ['./*/i18n/*.json', './__fixtures__/*/i18n/*.json', '!./**/card.json'],
  { eager: true, import: 'default' },
);

/** The texts on disk of one game (`src/apps/<id>/i18n/<locale>.json`), every language. */
export function gameTexts(id: string): AppTexts {
  const texts: Record<string, Record<string, unknown>> = {};
  for (const [path, catalog] of Object.entries(files)) {
    const parts = path.split('/');
    if (parts.at(-3) === id) texts[parts.at(-1)!.replace(/\.json$/, '')] = catalog;
  }
  if (Object.keys(texts).length === 0) throw new Error(`no game texts on disk for "${id}"`);
  return texts as AppTexts;
}

export function createI18n({
  lng,
  apps,
}: {
  lng: Locale;
  apps: readonly AnyAppDefinition[];
}): I18n {
  const i18n = createHostI18n({ lng, apps });
  registerAppNamespaces(
    i18n,
    apps.map(({ id }) => ({ id, i18n: gameTexts(id) })),
  );
  return i18n;
}
