import type { AnyAppManifest, AppsListResponse } from '../../../apps/types';

/** One card on the home page: the app's client manifest plus the signed-in user's progress. */
export interface HomeApp {
  manifest: AnyAppManifest;
  xp: number;
  level: number;
  /**
   * Never played: the card shows "New!" instead of level and XP. From the API's `played`
   * (ENH-0026), not from XP, so a round that scored 0 still counts as played.
   */
  isNew: boolean;
}

export type AppSummary = AppsListResponse['apps'][number];

/**
 * Joins the bundled manifests (title, icon, client) with `GET /api/apps` (progress), in
 * registry order. An app only gets a card when both sides know it: during a deploy the SPA and
 * the Worker can briefly disagree, and an app the API does not list could not be played anyway.
 */
export function joinApps(
  manifests: readonly AnyAppManifest[],
  summaries: readonly AppSummary[],
): HomeApp[] {
  const byId = new Map(summaries.map((s) => [s.id, s]));
  const out: HomeApp[] = [];
  for (const manifest of manifests) {
    const summary = byId.get(manifest.id);
    if (!summary) continue;
    out.push({ manifest, xp: summary.xp, level: summary.level, isNew: !summary.played });
  }
  return out;
}
