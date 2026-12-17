import { fractionBakery } from './fraction-bakery/manifest';
import { math } from './math/manifest';
import { measureLab } from './measure-lab/manifest';
import { patternHunt } from './pattern-hunt/manifest';
import { tellTime } from './tell-time/manifest';
import { worldTrip } from './world-trip/manifest';
import type { AnyAppDefinition } from './types';

/**
 * The single list of installed learning apps (docs/architecture.md section 4), used by the
 * Worker (`/api/apps/*`) and the SPA (`/apps/:appId`, the landing page). Server-safe: it only
 * imports each app's `manifest.ts`, never React or game UI.
 *
 * Installing an app is one import plus one entry below, e.g. for ENH-0010:
 *
 *   import { tellTime } from './tell-time/manifest';
 *   export const APPS: readonly AnyAppDefinition[] = [tellTime];
 *
 * The app's `client/App.tsx` and `icon.svg` are picked up by convention (`./client.ts`).
 * `registry.test.ts` checks every entry (id format, unique ids, i18n keys, client and icon).
 */
export const APPS: readonly AnyAppDefinition[] = [
  tellTime,
  math,
  worldTrip,
  patternHunt,
  fractionBakery,
  measureLab,
];

/** The installed app with this id, or undefined. */
export function findApp<T extends { id: string }>(apps: readonly T[], id: string): T | undefined {
  return apps.find((app) => app.id === id);
}
