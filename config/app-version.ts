/**
 * Version string baked into the client and Worker bundles as `__APP_VERSION__`.
 * CI sets APP_VERSION to the short git SHA; local builds report "dev".
 */
export function appVersion(): string {
  const raw = process.env.APP_VERSION ?? process.env.GITHUB_SHA ?? 'dev';
  return raw.slice(0, 12);
}
