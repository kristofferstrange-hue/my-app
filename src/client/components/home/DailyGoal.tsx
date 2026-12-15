import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DailyGoalResponse, DailyGoalView } from '../../../shared/daily-goal';
import { api } from '../../api';
import './home.css';

/**
 * ENH-0020: "Today's goal: 3 rounds" on the home page, under the greeting. Round markers
 * (filled = a counted round today) and one line of text that says the same thing, so the markers
 * have no accessible name of their own. "N days in a row" only from 2 days on.
 *
 * No pressure: no clock or countdown, no "streak lost", no red, never "0 days". While loading
 * only the title and empty markers show; if the request fails the card is left out quietly.
 * Fetched on every visit, so coming back from a game shows the new count.
 */
export function DailyGoal() {
  const { t } = useTranslation('home');
  const [state, setState] = useState<
    { status: 'loading' } | { status: 'error' } | { status: 'ready'; view: DailyGoalView }
  >({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    void api<DailyGoalResponse>('/api/me/daily-goal').then((res) => {
      if (cancelled) return;
      setState(
        res.ok && res.data?.dailyGoal
          ? { status: 'ready', view: res.data.dailyGoal }
          : { status: 'error' },
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.status === 'error') return null;
  const view = state.status === 'ready' ? state.view : null;
  const goal = view?.goal ?? 3;
  const done = Math.min(view?.today ?? 0, goal);

  return (
    <section
      className="daily-goal"
      aria-labelledby="daily-goal-title"
      aria-busy={view ? undefined : true}
      data-testid="daily-goal"
      data-met={view?.metToday ? 'true' : undefined}
    >
      <h2 id="daily-goal-title" className="daily-goal__title">
        {t('dailyGoal.title', { goal })}
      </h2>
      <div className="daily-goal__markers" aria-hidden="true">
        {Array.from({ length: goal }, (_, i) => (
          <span
            key={i}
            className={`daily-goal__marker${i < done ? ' daily-goal__marker--done' : ''}`}
            data-testid="daily-goal-marker"
            data-done={i < done ? 'true' : 'false'}
          />
        ))}
      </div>
      {view && (
        <p className="daily-goal__text" data-testid="daily-goal-text">
          {view.metToday
            ? t('dailyGoal.met')
            : t('dailyGoal.progress', { count: done, goal: view.goal })}
        </p>
      )}
      {view && view.daysInRow >= 2 && <DaysInRow count={view.daysInRow} />}
    </section>
  );
}

/** "4 days in a row" with a small star. Only rendered for 2 or more days. */
export function DaysInRow({ count }: { count: number }) {
  const { t } = useTranslation('home');
  return (
    <p className="daily-goal__days" data-testid="daily-goal-days">
      <GoalStar />
      <span>{t('dailyGoal.daysInRow', { count })}</span>
    </p>
  );
}

export function GoalStar() {
  return (
    <svg className="daily-goal__star" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"
        fill="#f59e0b"
        stroke="#b45309"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
