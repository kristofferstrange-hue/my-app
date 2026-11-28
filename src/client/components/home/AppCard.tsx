import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { appNamespace } from '../../i18n';
import { appPath } from '../../router';
import type { HomeApp } from './apps';

/**
 * One learning app on the home page (ENH-0004): a large tappable card with the app's icon,
 * translated title and description, and the kid's level and XP ("New!" before the first round).
 * The whole card is one link to `/apps/<id>`. Its accessible name is all of its visible text,
 * title first: title, description, progress, "Play". WCAG 2.5.3 (axe
 * `label-content-name-mismatch`) needs a link's visible text to be part of its name. The `{' '}`
 * between the parts keep words apart in that comparison; flex and grid layout ignore them.
 */
export function AppCard({ app }: { app: HomeApp }) {
  const { t } = useTranslation('home');
  const { manifest } = app;
  const ns = appNamespace(manifest.id) as never;
  const title = t(manifest.titleKey as never, { ns }) as string;
  const description = t(manifest.descriptionKey as never, { ns }) as string;
  const base = `app-card-${manifest.id}`;

  return (
    <li className="app-card__item">
      <Link
        to={appPath(manifest.id)}
        className="app-card"
        data-app-id={manifest.id}
        aria-labelledby={`${base}-title ${base}-description ${base}-progress ${base}-play`}
      >
        {manifest.icon ? (
          <img className="app-card__icon" src={manifest.icon} alt="" width={72} height={72} />
        ) : (
          <span className="app-card__icon app-card__icon--fallback" aria-hidden="true">
            {title.charAt(0)}
          </span>
        )}
        <span className="app-card__body">
          <span className="app-card__title" id={`${base}-title`}>
            {title}
          </span>{' '}
          <span className="app-card__description" id={`${base}-description`}>
            {description}
          </span>{' '}
          <span className="app-card__progress" id={`${base}-progress`}>
            {app.isNew ? (
              <span className="app-card__badge app-card__badge--new">{t('card.new')}</span>
            ) : (
              <>
                <span className="app-card__badge">{t('card.level', { level: app.level })}</span>{' '}
                <span className="app-card__xp">{t('card.xp', { xp: app.xp })}</span>
              </>
            )}
          </span>
        </span>{' '}
        <span className="app-card__play" id={`${base}-play`}>
          {t('card.play')}
        </span>
      </Link>
    </li>
  );
}
