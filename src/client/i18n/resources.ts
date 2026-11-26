import type { Locale } from '../../shared/i18n/locales';
import enCommon from './en/common.json';
import nbCommon from './nb/common.json';

/**
 * Core namespaces, bundled with the SPA. One JSON file per locale per namespace:
 * `src/client/i18n/<locale>/<namespace>.json`.
 *
 * Adding a namespace (e.g. `auth` in ENH-0002, `setup` in TASK-0013, `admin` in ENH-0007):
 * 1. create `en/<ns>.json` and `nb/<ns>.json`,
 * 2. import both below and add them to `coreResources`,
 * 3. `npm test`: the parity test checks the files on disk against this list.
 *
 * Learning-app namespaces (`app.<id>`) are NOT listed here; they come from each app's
 * manifest (see `apps.ts`).
 */
export const coreResources = {
  en: { common: enCommon },
  nb: { common: nbCommon as typeof enCommon },
} satisfies Record<Locale, Record<string, unknown>>;

export type CoreNamespace = keyof (typeof coreResources)['en'];

export const CORE_NAMESPACES = Object.keys(coreResources.en) as CoreNamespace[];

export const DEFAULT_NAMESPACE = 'common' satisfies CoreNamespace;
