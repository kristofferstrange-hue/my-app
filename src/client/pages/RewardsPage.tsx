import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { REWARDS, nextReward, type MyRewardsResponse } from '../../shared/rewards';
import { api } from '../api';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { RewardPicture } from '../components/rewards/RewardPicture';
import '../components/rewards/rewards.css';
import { HOME_PATH } from '../router';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; rewards: MyRewardsResponse['rewards'] };

/**
 * `/rewards` "My rewards" (ENH-0035), signed in only. All rewards of the track in order:
 * unlocked ones in colour with their name, locked ones greyed with "Unlocks at N XP", and the
 * way to the next one as text ("X / Y XP to the next reward"), never by colour alone. The data
 * is `GET /api/me/rewards`; which rewards are unlocked is the server's answer.
 */
export function RewardsPage() {
  const { t } = useTranslation('rewards');
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void api<MyRewardsResponse>('/api/me/rewards').then((res) => {
      if (cancelled) return;
      setState(
        res.ok && res.data?.rewards
          ? { status: 'ready', rewards: res.data.rewards }
          : { status: 'error' },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return (
    <main className="rewards">
      <LanguageSwitcher />
      <h1>{t('title')}</h1>
      {state.status === 'loading' && <p aria-busy="true">{t('loading')}</p>}
      {state.status === 'error' && (
        <>
          <p className="error-message" role="alert">
            {t('error')}
          </p>
          <button type="button" className="button button--primary" onClick={retry}>
            {t('retry')}
          </button>
        </>
      )}
      {state.status === 'ready' && <RewardTrack rewards={state.rewards} />}
      <Link className="button button--secondary rewards__back" to={HOME_PATH}>
        {t('back')}
      </Link>
    </main>
  );
}

function RewardTrack({ rewards }: { rewards: MyRewardsResponse['rewards'] }) {
  const { t } = useTranslation('rewards');
  const unlocked = new Set(rewards.unlocked);
  const next = nextReward(rewards.rewardXp);

  return (
    <>
      <p className="rewards__intro">{t('intro', { cap: rewards.dailyCap })}</p>
      <div className="rewards__status">
        {next ? (
          <>
            <p className="rewards__next" data-testid="rewards-next">
              {t('next', { xp: rewards.rewardXp, target: next.threshold })}
            </p>
            <progress
              className="rewards__bar"
              max={next.threshold}
              value={rewards.rewardXp}
              aria-hidden="true"
            />
          </>
        ) : (
          <p className="rewards__next" data-testid="rewards-next">
            {t('complete')}
          </p>
        )}
        <p className="rewards__today">
          {t('today', { xp: rewards.todayXp, cap: rewards.dailyCap })}
        </p>
      </div>
      <ol className="rewards__track">
        {REWARDS.map((r) => {
          const isUnlocked = unlocked.has(r.id);
          const name = t(r.nameKey as never) as string;
          return (
            <li
              key={r.id}
              className={`reward${isUnlocked ? '' : ' reward--locked'}`}
              data-reward-id={r.id}
              data-state={isUnlocked ? 'unlocked' : 'locked'}
            >
              <RewardPicture id={r.id} label={name} locked={!isUnlocked} />
              <span className="reward__name">{name}</span>
              <span className="reward__state">
                {isUnlocked ? t('unlocked') : t('unlocksAt', { xp: r.threshold })}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}
