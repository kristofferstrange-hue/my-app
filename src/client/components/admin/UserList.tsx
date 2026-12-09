import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AdminUser } from '../../../shared/admin';
import { LOCALE_NAMES } from '../../../shared/i18n/locales';
import { useLanguage } from '../../i18n';
import { UserProgress, type ProgressView } from './UserProgress';

/**
 * "Nov 26, 2026" / "26. nov. 2026": the created date in the active UI language and the
 * browser's time zone. `timeZone` is for tests only.
 */
export function formatCreated(iso: string, locale: string, timeZone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone }).format(date);
}

/**
 * Whole minutes left of a sign-in lock (at least 1), or null when not locked at `now`.
 * The card shows "Locked (N min)" up to an hour, else whole hours, e.g. "Locked (24 h)" for the
 * daily lock (BUG-0038).
 */
export function lockMinutesLeft(lockedUntil: string | null | undefined, now: Date): number | null {
  if (!lockedUntil) return null;
  const ms = new Date(lockedUntil).getTime() - now.getTime();
  if (Number.isNaN(ms) || ms <= 0) return null;
  return Math.max(1, Math.ceil(ms / 60_000));
}

/** What a card's buttons do (ENH-0008). Without them the list is read-only (ENH-0007). */
export interface UserActions {
  onEdit: (user: AdminUser) => void;
  onDelete: (user: AdminUser) => void;
  onUnlock: (user: AdminUser) => void;
}

export interface UserListProps {
  users: readonly AdminUser[];
  actions?: UserActions;
  /** For "Locked (N min)": when the list was loaded. Without it no lock is shown. */
  now?: Date;
  /** ENH-0018: everyone's games. With it, each card has a "Progress" toggle. */
  progress?: ProgressView;
}

/**
 * Every user as a card list (ENH-0007): username, role (Kid / Grown-up), language and the
 * created date. A list of cards instead of a table, so it fits a 375 px phone without
 * sideways scrolling. The parent sorts the users.
 *
 * ENH-0008: "Locked (N min)" after too many wrong PINs, and Edit / Unlock / Delete buttons.
 * Each button's accessible name includes the username ("Edit kari").
 *
 * ENH-0018: a "Progress" toggle (aria-expanded) shows the user's games under the buttons.
 */
export function UserList({ users, actions, now, progress }: UserListProps) {
  const { t } = useTranslation('admin');
  const { language } = useLanguage();
  const [openProgress, setOpenProgress] = useState<ReadonlySet<number>>(new Set());

  const toggleProgress = (id: number) =>
    setOpenProgress((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  if (users.length === 0) return <p>{t('users.empty')}</p>;
  return (
    <ul className="user-list">
      {users.map((user) => {
        const minutes = now ? lockMinutesLeft(user.lockedUntil, now) : null;
        const name = user.username;
        const progressId = `user-progress-${user.id}`;
        const progressOpen = progress !== undefined && openProgress.has(user.id);
        return (
          <li key={user.id} className="user-card">
            <p className="user-card__name">{name}</p>
            <dl className="user-card__facts">
              <div>
                <dt>{t('users.role')}</dt>
                <dd>{t(`roles.${user.role}`)}</dd>
              </div>
              <div>
                <dt>{t('users.language')}</dt>
                <dd lang={user.language}>{LOCALE_NAMES[user.language]}</dd>
              </div>
              <div>
                <dt>{t('users.created')}</dt>
                <dd>
                  <time dateTime={user.createdAt}>{formatCreated(user.createdAt, language)}</time>
                </dd>
              </div>
            </dl>
            {minutes !== null ? (
              <span className="user-card__locked">
                {minutes > 60
                  ? t('users.lockedHours', { hours: Math.ceil(minutes / 60) })
                  : t('users.locked', { minutes })}
              </span>
            ) : null}
            {actions || progress ? (
              <div
                className="user-card__actions"
                role="group"
                aria-label={t('users.actions', { name })}
              >
                {progress ? (
                  <button
                    type="button"
                    className="button button--small button--outline"
                    aria-label={t('users.progressLabel', { name })}
                    aria-expanded={progressOpen}
                    aria-controls={progressId}
                    onClick={() => toggleProgress(user.id)}
                  >
                    {t('users.progress')}
                  </button>
                ) : null}
                {actions ? (
                  <button
                    type="button"
                    className="button button--small button--outline"
                    aria-label={t('users.editLabel', { name })}
                    onClick={() => actions.onEdit(user)}
                  >
                    {t('users.edit')}
                  </button>
                ) : null}
                {actions && minutes !== null ? (
                  <button
                    type="button"
                    className="button button--small button--outline"
                    aria-label={t('users.unlockLabel', { name })}
                    onClick={() => actions.onUnlock(user)}
                  >
                    {t('users.unlock')}
                  </button>
                ) : null}
                {actions ? (
                  <button
                    type="button"
                    className="button button--small button--danger-outline"
                    aria-label={t('users.deleteLabel', { name })}
                    onClick={() => actions.onDelete(user)}
                  >
                    {t('users.delete')}
                  </button>
                ) : null}
              </div>
            ) : null}
            {progress && progressOpen ? (
              <UserProgress id={progressId} name={name} view={progress} userId={user.id} />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
