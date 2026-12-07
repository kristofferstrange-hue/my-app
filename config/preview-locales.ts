/**
 * Release gate for preview languages (ENH-0041), baked into the client and Worker bundles as
 * `__PREVIEW_LOCALES_ON__` (see `PREVIEW_LOCALES` in src/shared/i18n/locales.ts).
 *
 * Like `PREVIEW_APPS` for games: a preview language is offered on local dev, CI e2e and
 * staging, never on production. Every deploy builds per environment with CLOUDFLARE_ENV
 * (.github/workflows/_deploy.yml), so the production bundle never offers it. Fail-closed: any
 * environment name other than "" (local, CI) or "staging" turns preview languages off.
 * Pass `process.env` (no default, so src/ tests can import this without Node types).
 */
export function previewLocalesOn(env: Record<string, string | undefined>): boolean {
  const target = (env.CLOUDFLARE_ENV ?? '').trim();
  return target === '' || target === 'staging';
}
