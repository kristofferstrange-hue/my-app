import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { RoundReward } from '../../../shared/rewards';
import { REWARDS_PATH } from '../../router';
import { Mascot } from '../mascot';
import { RewardPicture } from './RewardPicture';
import './rewards.css';

export type CapLine = 'full' | 'short' | null;

/**
 * ENH-0043: which "today's reward XP is full" text a round gets. The full, kind message only on
 * the round that filled the cap; a one-line hint on later rounds that still earned game XP; and
 * nothing for a 0 XP round. The server decides `capped` / `capReachedNow`; nothing is counted here.
 */
export function capLine(reward: RoundReward, xpAwarded: number): CapLine {
  if (!reward.capped || xpAwarded <= 0) return null;
  return reward.capReachedNow ? 'full' : 'short';
}

/** Whether a round's reward is worth a notice: something unlocked, or a cap line to show. */
export function hasRewardNews(
  reward: RoundReward | undefined | null,
  xpAwarded: number,
): reward is RoundReward {
  return !!reward && (reward.unlocked.length > 0 || capLine(reward, xpAwarded) !== null);
}

/**
 * Shown by the app host above any game's result screen (ENH-0035), so every game gets it with no
 * app code: "New reward: <name>!" with its picture and Otto cheering, and/or the daily-cap line
 * (ENH-0043, see `capLine`). `role="status"` announces it without moving focus away from the game's result.
 * The pop-in animation is CSS and is off with reduced motion (Otto handles his own).
 */
export function RewardNotice({
  reward,
  xpAwarded,
  onClose,
}: {
  reward: RoundReward;
  /** The round's game XP (the server's `xpAwarded`), for ENH-0043's "no cap text at 0 XP". */
  xpAwarded: number;
  onClose: () => void;
}) {
  const { t } = useTranslation('rewards');
  const unlocked = reward.unlocked;
  const cap = capLine(reward, xpAwarded);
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
      {cap && (
        <p className="reward-notice__capped" data-cap={cap}>
          {t(cap === 'full' ? 'notice.capFull' : 'notice.capShort')}
        </p>
      )}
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
