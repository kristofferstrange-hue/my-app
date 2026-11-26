import { APPS } from './registry';
import type { AnyAppDefinition, AnyAppManifest, AppManifest } from './types';

/**
 * Client side of the registry: joins each registered definition with its UI, found by
 * convention, into the documented `AppManifest`. Browser bundle only (uses `import.meta.glob`).
 *
 * - `src/apps/<id>/client/App.tsx` is lazy: Vite emits one chunk per app, loaded on first
 *   visit to `/apps/<id>`.
 * - `src/apps/<id>/icon.svg` is bundled (small SVGs are inlined as `data:`, which the CSP allows).
 */
type ClientModule = Awaited<ReturnType<AnyAppManifest['loadClient']>>;

const clientModules = import.meta.glob<ClientModule>('./*/client/App.tsx');
const iconUrls = import.meta.glob<string>('./*/icon.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** `./tell-time/client/App.tsx` -> `tell-time` */
function byAppId<T>(files: Record<string, T>): Map<string, T> {
  return new Map(
    Object.entries(files).map(([path, value]) => [path.split('/')[1] as string, value]),
  );
}

export const CLIENT_LOADERS = byAppId(clientModules);
export const ICON_URLS = byAppId(iconUrls);

/** Builds the full manifest of one app. Tests use it for the fixture app. */
export function toManifest<Result, Data>(
  definition: AnyAppDefinition,
  loadClient: AppManifest<Result, Data>['loadClient'],
  icon: string,
): AnyAppManifest {
  return { ...definition, icon, loadClient };
}

/** Every registered app as a full manifest. An app without a client part is a build bug. */
export function buildManifests(
  apps: readonly AnyAppDefinition[],
  loaders: ReadonlyMap<string, () => Promise<ClientModule>> = CLIENT_LOADERS,
  icons: ReadonlyMap<string, string> = ICON_URLS,
): AnyAppManifest[] {
  return apps.map((app) => {
    const load = loaders.get(app.id);
    if (!load) throw new Error(`learning app "${app.id}" has no client/App.tsx`);
    return toManifest(app, load, icons.get(app.id) ?? '');
  });
}

export const APP_MANIFESTS: readonly AnyAppManifest[] = buildManifests(APPS);
