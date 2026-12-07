import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { RoundReward } from '../../../shared/rewards';
import { REWARDS_PATH } from '../../router';
import { Mascot } from '../mascot';
import { RewardPicture } from './RewardPicture';
import './rewards.css';

/** Whether a round's reward is worth a notice: something unlocked, or today's cap is full. */
export function hasRewardNews(reward: RoundReward | undefined | null): reward is RoundReward {
  return !!reward && (reward.unlocked.length > 0 || reward.capped);
}

/**
 * Shown by the app host above any game's result screen (ENH-0035), so every game gets it with no
 * app code: "New reward: <name>!" with its picture and Otto cheering, and/or "Today's reward XP
 * is full". `role="status"` announces it without moving focus away from the game's result.
 * The pop-in animation is CSS and is off with reduced motion (Otto handles his own).
 */
export function RewardNotice({ reward, onClose }: { reward: RoundReward; onClose: () => void }) {
  const { t } = useTranslation('rewards');
  const unlocked = reward.unlocked;
  return (
    <section className="reward-notice" role="status" data-testid="reward-notice">
      {unlocked.length > 0 && (
        <div className="reward-notice__new">
          <Mascot mood="cheer" size="m" />
          <ul className="reward-notice__list">
            {unlocked.map((id) => {
              const name = t(`items.${id}` as never) as string;
              return (
                <li key={id} className="reward-notice__item" data-reward-id={id}>
                  <RewardPicture id={id} label={name} size={88} />
                  <p className="reward-notice__title">{t('notice.newReward', { name })}</p>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {reward.capped && <p className="reward-notice__capped">{t('notice.capped')}</p>}
      <div className="reward-notice__actions">
        {unlocked.length > 0 && (
          <Link className="button button--secondary" to={REWARDS_PATH}>
            {t('notice.see')}
          </Link>
        )}
        <button type="button" className="button button--secondary" onClick={onClose}>
          {t('notice.close')}
        </button>
      </div>
    </section>
  );
}
