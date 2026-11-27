import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnyAppManifest } from '../../../apps/types';
import { AppCard } from './AppCard';
import { joinApps } from './apps';
import { useAppSummaries } from './useAppSummaries';
import './home.css';

/**
 * "Your games" on the home page (ENH-0004): loading, a friendly error with "Try again", a warm
 * empty state while no game is installed, or one card per installed app.
 */
export function GameList({ apps }: { apps: readonly AnyAppManifest[] }) {
  const { t } = useTranslation('home');
  const { state, reload } = useAppSummaries();
  const heading = useRef<HTMLHeadingElement>(null);
  const retried = useRef(false);

  // After "Try again" the button is gone, so keep keyboard focus in the section.
  useEffect(() => {
    if (retried.current && state.status !== 'loading') {
      retried.current = false;
      heading.current?.focus();
    }
  }, [state.status]);

  function retry() {
    retried.current = true;
    reload();
  }

  let body;
  if (state.status === 'loading') {
    body = (
      <p className="games__status" aria-busy="true">
        {t('games.loading')}
      </p>
    );
  } else if (state.status === 'error') {
    body = (
      <div className="games__message">
        <p className="error-message" role="alert">
          {t(state.code === 'NETWORK' ? 'error.network' : 'error.body')}
        </p>
        <button type="button" className="button button--primary" onClick={retry}>
          {t('error.retry')}
        </button>
      </div>
    );
  } else {
    const cards = joinApps(apps, state.apps);
    body =
      cards.length === 0 ? (
        <div className="games__message games__empty" data-testid="games-empty">
          <EmptyArt />
          <p className="games__empty-title">{t('empty.title')}</p>
          <p>{t('empty.body')}</p>
        </div>
      ) : (
        <ul className="games__list">
          {cards.map((app) => (
            <AppCard key={app.manifest.id} app={app} />
          ))}
        </ul>
      );
  }

  return (
    <section className="games" aria-labelledby="games-title">
      <h2 id="games-title" className="games__title" ref={heading} tabIndex={-1}>
        {t('games.title')}
      </h2>
      {body}
    </section>
  );
}

/** Decorative "coming soon" picture for the empty state: a sparkling treasure chest. */
function EmptyArt() {
  return (
    <svg className="games__empty-art" viewBox="0 0 96 80" aria-hidden="true" focusable="false">
      <path d="M14 34h68v36a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z" fill="#f59e0b" />
      <path d="M14 34c0-14 10-22 34-22s34 8 34 22z" fill="#d97706" />
      <rect x="14" y="32" width="68" height="6" fill="#92400e" />
      <rect x="42" y="36" width="12" height="14" rx="2" fill="#fde68a" />
      <path d="M78 4l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#4338ca" />
      <path d="M12 6l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#4338ca" />
    </svg>
  );
}
