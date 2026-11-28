import type { ZodError } from '../../shared/zod';
import { MAX_XP_PER_ROUND, type AnyAppDefinition, type AppProgress } from '../../apps/types';
import type { StoredProgress } from '../db/progress';

/**
 * The host side of the plug-in contract (TASK-0007): how stored rows become `AppProgress`, and
 * the guard rails around an app's `applyResult`. Pure; the routes in `apps.ts` do the I/O.
 */

/** Largest result body we read, in bytes. A game round is a few hundred bytes. */
export const MAX_RESULT_BYTES = 16 * 1024;

/**
 * Apps that are still a preview (ENH-0010): installed in the code, but only offered where the
 * `PREVIEW_APPS` Worker var lists their id (comma separated; wrangler.jsonc sets it per
 * environment). Elsewhere they behave as not installed: left out of `GET /api/apps` and
 * `404 APP_NOT_FOUND` on `/api/apps/<id>/*`, so the SPA shows no card and no game.
 * Releasing an app to everyone = removing its id here. Empty right now: "Tell the time" was
 * released to production after the stakeholder's go (ENH-0010, sprint 01).
 */
export const PREVIEW_ONLY_APP_IDS: ReadonlySet<string> = new Set<string>();

/** Ids listed in a `PREVIEW_APPS` value such as `"tell-time, other-app"`. */
export function parsePreviewApps(value: unknown): Set<string> {
  if (typeof value !== 'string') return new Set();
  return new Set(
    value
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  );
}

/** The apps this environment offers: every app, minus previews it does not enable. */
export function enabledApps<T extends { id: string }>(
  apps: readonly T[],
  previewApps: unknown,
  previewOnly: ReadonlySet<string> = PREVIEW_ONLY_APP_IDS,
): T[] {
  const enabled = parsePreviewApps(previewApps);
  return apps.filter((app) => !previewOnly.has(app.id) || enabled.has(app.id));
}

/** Thrown when an app breaks the contract (a bug in the app, answered with 500 INTERNAL). */
export class AppContractError extends Error {
  constructor(appId: string, message: string) {
    super(`learning app "${appId}": ${message}`);
    this.name = 'AppContractError';
  }
}

/**
 * The progress an app sees:
 * - no row yet: `initialProgress()` (nothing is stored until the first result);
 * - row from the current version: as stored;
 * - row from an older version: `migrate(fromVersion, data)`, or the initial `data` when the app
 *   has no `migrate` (XP and level are always kept);
 * - row from a NEWER version (a rollback): refused, so an old build never overwrites it.
 */
export function resolveProgress(
  app: AnyAppDefinition,
  stored: StoredProgress | null,
): AppProgress<unknown> {
  if (!stored) return app.server.initialProgress();
  const { xp, level, schemaVersion, data } = stored;
  if (schemaVersion === app.version) return { xp, level, data };
  if (schemaVersion > app.version) {
    throw new AppContractError(
      app.id,
      `stored progress is version ${schemaVersion}, app is version ${app.version}`,
    );
  }
  const migrated = app.server.migrate
    ? app.server.migrate(schemaVersion, data)
    : app.server.initialProgress().data;
  return { xp, level, data: migrated };
}

const isWholeNumber = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0;

/** Runs the app's reducer and checks what it returns before anything is stored. */
export function applyAppResult(
  app: AnyAppDefinition,
  prev: AppProgress<unknown>,
  result: unknown,
  now: Date,
): { next: AppProgress<unknown>; xpAwarded: number } {
  const out = app.server.applyResult(prev, result, now);
  const { next, xpAwarded } = out ?? {};
  if (!isWholeNumber(xpAwarded) || xpAwarded > MAX_XP_PER_ROUND) {
    throw new AppContractError(app.id, `xpAwarded must be a whole number 0..${MAX_XP_PER_ROUND}`);
  }
  if (!next || !isWholeNumber(next.xp) || !isWholeNumber(next.level)) {
    throw new AppContractError(app.id, 'next.xp and next.level must be whole numbers >= 0');
  }
  if (next.data === undefined) throw new AppContractError(app.id, 'next.data is missing');
  return { next: { xp: next.xp, level: next.level, data: next.data }, xpAwarded };
}

/** Zod issues as `details.fields` (dotted paths, like the other VALIDATION answers). */
export function fieldsFromZodError(error: ZodError): string[] {
  const fields = error.issues.map((issue) => (issue.path.length ? issue.path.join('.') : 'body'));
  return [...new Set(fields)].slice(0, 20);
}
