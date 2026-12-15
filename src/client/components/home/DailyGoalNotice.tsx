import { useTranslation } from 'react-i18next';
import type { DailyGoalView } from '../../../shared/daily-goal';
import { GoalStar } from './DailyGoal';
import './home.css';

/**
 * ENH-0020: shown by the app host on the one round that reaches today's goal (the server's
 * `dailyGoal.justMet`), next to the reward notice: "Today's goal reached!" and, from 2 days on,
 * "N days in a row". `role="status"` announces it without moving focus from the game's result.
 * Games do not know about it.
 */
export function DailyGoalNotice({ view }: { view: DailyGoalView }) {
  const { t } = useTranslation('home');
  return (
    <section className="daily-goal-notice" role="status" data-testid="daily-goal-notice">
      <GoalStar />
      <p className="daily-goal-notice__text">
        <span className="daily-goal-notice__reached">{t('dailyGoal.reached')}</span>
        {view.daysInRow >= 2 && (
          <>
            {' '}
            <span data-testid="daily-goal-notice-days">
              {t('dailyGoal.daysInRow', { count: view.daysInRow })}
            </span>
          </>
        )}
      </p>
    </section>
  );
}
