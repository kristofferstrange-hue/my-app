import { useTranslation } from 'react-i18next';
import { APPS, findApp } from '../../../apps/registry';
import type { AdminAppProgress } from '../../../shared/admin';
import { appNamespace, useLanguage, type UiErrorCode } from '../../i18n';
import { ErrorMessage } from '../ErrorMessage';

/** What the page knows about everyone's progress (`GET /api/admin/progress`, ENH-0018). */
export type ProgressView =
  | { status: 'loading' }
  | { status: 'error'; code: UiErrorCode }
  | { status: 'ready'; byUser: ReadonlyMap<number, readonly AdminAppProgress[]>; loadedAt: Date };

/** Calendar day number of `date` in `timeZone` (the browser's when undefined). */
function dayNumber(date: Date, timeZone?: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(date);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(part('year'), part('month') - 1, part('day')) / 86_400_000;
}

/**
 * Whole calendar days between `iso` and `now` in the browser's time zone (0 = today), or null
 * for an unreadable date. A time slightly in the future (clock skew) counts as today.
 * `timeZone` is for tests only.
 */
export function daysAgo(iso: string, now: Date, timeZone?: string): number | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return Math.max(0, dayNumber(now, timeZone) - dayNumber(date, timeZone));
}

/** "Dec 6, 2026" / "6. des. 2026" in the browser's time zone (same style as "Created"). */
function formatDay(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(iso));
}

/**
 * Key of "today" / "yesterday" / "N days ago" in the `admin` namespace (with `count`).
 * Our own words, not Intl.RelativeTimeFormat: its Norwegian says "døgn", not "dager".
 */
export function daysAgoKey(days: number) {
  if (days === 0) return 'progress.today' as const;
  if (days === 1) return 'progress.yesterday' as const;
  return 'progress.daysAgo' as const;
}

/** The game's translated title, or its id for a game this build no longer has. */
function useGameTitle() {
  const { t, i18n } = useTranslation('admin');
  return (appId: string): string => {
    const app = findApp(APPS, appId);
    // App namespaces (`app.<id>`) are registered at runtime, so they are not in the typed list.
    const ns = appNamespace(appId) as never;
    if (!app || !i18n.exists(app.titleKey, { ns })) return appId;
    return t(app.titleKey as never, { ns }) as string;
  };
}

/**
 * One user's games in the admin console (ENH-0018): for each game played, the translated name,
 * level, XP and when it was last played ("Dec 6, 2026 (yesterday)"). Games never opened are not
 * listed; a user with none gets "Has not played yet". Read-only.
 */
export function UserProgress({
  id,
  name,
  view,
  userId,
}: {
  id: string;
  name: string;
  view: ProgressView;
  userId: number;
}) {
  const { t } = useTranslation('admin');
  const { language } = useLanguage();
  const gameTitle = useGameTitle();

  let body;
  if (view.status === 'loading') {
    body = <p className="user-progress__empty">{t('progress.loading')}</p>;
  } else if (view.status === 'error') {
    body = <ErrorMessage code={view.code} />;
  } else {
    const apps = view.byUser.get(userId) ?? [];
    body =
      apps.length === 0 ? (
        <p className="user-progress__empty">{t('progress.none')}</p>
      ) : (
        <ul className="user-progress__list">
          {apps.map((app) => {
            const days = daysAgo(app.lastPlayedAt, view.loadedAt);
            return (
              <li key={app.appId} className="user-progress__game" data-app-id={app.appId}>
                <p className="user-progress__title">{gameTitle(app.appId)}</p>
                <dl className="user-card__facts">
                  <div>
                    <dt>{t('progress.level')}</dt>
                    <dd>{app.level}</dd>
                  </div>
                  <div>
                    <dt>{t('progress.xp')}</dt>
                    <dd>{app.xp}</dd>
                  </div>
                  <div>
                    <dt>{t('progress.lastPlayed')}</dt>
                    <dd>
                      <time dateTime={app.lastPlayedAt}>
                        {days === null
                          ? app.lastPlayedAt
                          : t('progress.when', {
                              date: formatDay(app.lastPlayedAt, language),
                              relative: t(daysAgoKey(days), { count: days }),
                            })}
                      </time>
                    </dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ul>
      );
  }

  return (
    <div id={id} className="user-progress" role="group" aria-label={t('progress.title', { name })}>
      {body}
    </div>
  );
}
