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

/**
 * Every user as a card list (ENH-0007): username, role (Kid / Grown-up), language and the
 * created date. A list of cards instead of a table, so it fits a 375 px phone without
 * sideways scrolling. The parent sorts the users.
 */
export function UserList({ users }: { users: readonly AdminUser[] }) {
  const { t } = useTranslation('admin');
  const { language } = useLanguage();

  if (users.length === 0) return <p>{t('users.empty')}</p>;
  return (
    <ul className="user-list">
      {users.map((user) => (
        <li key={user.id} className="user-card">
          <p className="user-card__name">{user.username}</p>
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
        </li>
      ))}
    </ul>
  );
}
