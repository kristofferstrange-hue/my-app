import { isLocale, type Locale } from '../shared/i18n/locales';
import { APPS } from './registry';
import type { AnyAppDefinition, AnyAppManifest, AppManifest, AppTexts } from './types';

/**
 * Client side of the registry: joins each registered definition with its UI, found by
 * convention, into the documented `AppManifest`. Browser bundle only (uses `import.meta.glob`).
 *
 * - `src/apps/<id>/client/App.tsx` is lazy: Vite emits one chunk per app, loaded on first
 *   visit to `/apps/<id>`.
 * - `src/apps/<id>/icon.svg` is bundled (small SVGs are inlined as `data:`, which the CSP allows).
 * - `src/apps/<id>/i18n/<locale>.json` is lazy too: `loadTexts` fetches every language of one game
 *   together, so switching language in a round needs no network (ADR-0007). `card.json` is not
 *   part of it (the manifest has it), and these files must not be imported statically anywhere
 *   else: the bundler would then move them into the main chunk.
 */
type ClientModule = Awaited<ReturnType<AnyAppManifest['loadClient']>>;

const clientModules = import.meta.glob<ClientModule>('./*/client/App.tsx');
const iconUrls = import.meta.glob<string>('./*/icon.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});

const textModules = import.meta.glob<Record<string, unknown>>(
  ['./*/i18n/*.json', '!./*/i18n/card.json'],
  { import: 'default' },
);

/** `./tell-time/client/App.tsx` -> `tell-time` */
function byAppId<T>(files: Record<string, T>): Map<string, T> {
  return new Map(
    Object.entries(files).map(([path, value]) => [path.split('/')[1] as string, value]),
  );
}

export const CLIENT_LOADERS = byAppId(clientModules);
export const ICON_URLS = byAppId(iconUrls);

type TextFiles = ReadonlyMap<Locale, () => Promise<Record<string, unknown>>>;

/** Per app id, one loader per language file on disk. */
export const TEXT_FILES: ReadonlyMap<string, TextFiles> = (() => {
  const out = new Map<string, Map<Locale, () => Promise<Record<string, unknown>>>>();
  for (const [path, load] of Object.entries(textModules)) {
    const [, id = '', , file = ''] = path.split('/');
    const locale = file.replace(/\.json$/, '');
    if (!isLocale(locale)) throw new Error(`game texts for an unsupported language: ${path}`);
    out.set(id, (out.get(id) ?? new Map()).set(locale, load));
  }
  return out;
})();

/** All languages of one game, or a rejection if any of them fails (never half the texts). */
async function loadAll(files: TextFiles): Promise<AppTexts> {
  const entries = await Promise.all(
    [...files].map(async ([locale, load]) => [locale, await load()] as const),
  );
  return Object.fromEntries(entries) as AppTexts;
}

/** Builds the full manifest of one app. Tests use it for the fixture app. */
export function toManifest<Result, Data>(
  definition: AnyAppDefinition,
  loadClient: AppManifest<Result, Data>['loadClient'],
  icon: string,
  loadTexts: AppManifest['loadTexts'] = () =>
    Promise.reject(new Error(`learning app "${definition.id}" has no loadTexts`)),
): AnyAppManifest {
  return { ...definition, icon, loadClient, loadTexts };
}

/** Every registered app as a full manifest. An app without a client or texts is a build bug. */
export function buildManifests(
  apps: readonly AnyAppDefinition[],
  loaders: ReadonlyMap<string, () => Promise<ClientModule>> = CLIENT_LOADERS,
  icons: ReadonlyMap<string, string> = ICON_URLS,
  texts: ReadonlyMap<string, TextFiles> = TEXT_FILES,
): AnyAppManifest[] {
  return apps.map((app) => {
    const load = loaders.get(app.id);
    if (!load) throw new Error(`learning app "${app.id}" has no client/App.tsx`);
    const files = texts.get(app.id);
    if (!files) throw new Error(`learning app "${app.id}" has no i18n/<locale>.json`);
    return toManifest(app, load, icons.get(app.id) ?? '', () => loadAll(files));
  });
}

export const APP_MANIFESTS: readonly AnyAppManifest[] = buildManifests(APPS);
