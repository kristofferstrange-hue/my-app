import type { i18n as I18n } from 'i18next';
import { LOCALES, type AppCatalogs, type Locale } from '../../shared/i18n/locales';
import type { Catalog } from './parity';

/**
 * The part of a learning-app manifest the i18n layer needs at start-up (docs/architecture.md
 * section 4): the card texts. Every `AppManifest` satisfies this type, so the registry
 * (TASK-0007) can pass its manifests straight in.
 */
export interface AppCardSource {
  id: string;
  card: AppCatalogs<Catalog>;
}

/** A game's own texts, loaded when it is opened (`AppManifest.loadTexts`, ADR-0007). */
export interface AppCatalogSource {
  id: string;
  i18n: AppCatalogs<Catalog>;
}

/** Namespace of a learning app: `app.<id>`, e.g. `app.tell-time`. */
export function appNamespace(id: string): `app.${string}` {
  return `app.${id}`;
}

/**
 * Registers each app's catalogs as namespace `app.<id>` in every locale. Catalogs are merged, so
 * a game's texts join the card texts already there, and calling it again is safe. A locale the app
 * does not ship gets an empty bundle, so i18next falls back to English for that game.
 */
export function registerAppNamespaces(i18n: I18n, apps: readonly AppCatalogSource[]): void {
  for (const app of apps) {
    const ns = appNamespace(app.id);
    for (const locale of LOCALES) {
      i18n.addResourceBundle(locale, ns, app.i18n[locale] ?? {}, true, true);
    }
  }
}

/** Registers title and description of every app, so home and admin never wait for a game. */
export function registerAppCards(i18n: I18n, apps: readonly AppCardSource[]): void {
  registerAppNamespaces(
    i18n,
    apps.map(({ id, card }) => ({ id, i18n: card })),
  );
}

/** The app catalogs in the shape `checkParity` expects: `{ 'app.<id>': { en, nb } }`. */
export function appCatalogsForParity(
  apps: readonly AppCatalogSource[],
): Record<string, Partial<Record<Locale, Catalog>>> {
  return Object.fromEntries(apps.map((app) => [appNamespace(app.id), app.i18n]));
}
