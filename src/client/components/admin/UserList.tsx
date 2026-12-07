import { useTranslation } from 'react-i18next';
import type { AdminUser } from '../../../shared/admin';
import { LOCALE_NAMES } from '../../../shared/i18n/locales';
import { useLanguage } from '../../i18n';

/**
 * "Nov 26, 2026" / "26. nov. 2026": the created date in the active UI language and the
 * browser's time zone. `timeZone` is for tests only.
 */
export function formatCreated(iso: string, locale: string, timeZone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone }).format(date);
}

/** Whole minutes left of a sign-in lock (at least 1), or null when not locked at `now`. */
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
}

/**
 * Every user as a card list (ENH-0007): username, role (Kid / Grown-up), language and the
 * created date. A list of cards instead of a table, so it fits a 375 px phone without
 * sideways scrolling. The parent sorts the users.
 *
 * ENH-0008: "Locked (N min)" after too many wrong PINs, and Edit / Unlock / Delete buttons.
 * Each button's accessible name includes the username ("Edit kari"). More per-user views
 * (e.g. progress, ENH-0018) can be added as further buttons in `.user-card__actions`.
 */
export function UserList({ users, actions, now }: UserListProps) {
  const { t } = useTranslation('admin');
  const { language } = useLanguage();

  if (users.length === 0) return <p>{t('users.empty')}</p>;
  return (
    <ul className="user-list">
      {users.map((user) => {
        const minutes = now ? lockMinutesLeft(user.lockedUntil, now) : null;
        const name = user.username;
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
              <span className="user-card__locked">{t('users.locked', { minutes })}</span>
            ) : null}
            {actions ? (
              <div
                className="user-card__actions"
                role="group"
                aria-label={t('users.actions', { name })}
              >
                <button
                  type="button"
                  className="button button--small button--outline"
                  aria-label={t('users.editLabel', { name })}
                  onClick={() => actions.onEdit(user)}
                >
                  {t('users.edit')}
                </button>
                {minutes !== null ? (
                  <button
                    type="button"
                    className="button button--small button--outline"
                    aria-label={t('users.unlockLabel', { name })}
                    onClick={() => actions.onUnlock(user)}
                  >
                    {t('users.unlock')}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="button button--small button--danger-outline"
                  aria-label={t('users.deleteLabel', { name })}
                  onClick={() => actions.onDelete(user)}
                >
                  {t('users.delete')}
                </button>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
