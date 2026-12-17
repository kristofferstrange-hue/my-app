import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import {
  REWARDS,
  canEquip,
  findReward,
  nextReward,
  type EquipResponse,
  type MyRewardsResponse,
} from '../../shared/rewards';
import { api } from '../api';
import { Mascot, useSetOttoOutfit } from '../components/mascot';
import { PageTop } from '../components/sound';
import { RewardPicture } from '../components/rewards/RewardPicture';
import { ReportButton } from '../components/report/ReportButton';
import '../components/rewards/rewards.css';
import { HOME_PATH } from '../router';

type Rewards = MyRewardsResponse['rewards'];

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; rewards: Rewards };

/**
 * `/rewards` "My rewards" (ENH-0035), signed in only. All rewards of the track in order:
 * unlocked ones in colour with their name, locked ones greyed with "Unlocks at N XP", and the
 * way to the next one as text ("X / Y XP to the next reward"), never by colour alone. The data
 * is `GET /api/me/rewards`; which rewards are unlocked is the server's answer.
 *
 * ENH-0040: Otto outfits are on the same track. An unlocked outfit has a "Put on" / "Take off"
 * button, a locked one a disabled "Unlocks at N XP" button. "Otto's outfit" at the top shows
 * Otto wearing the choice and has "No outfit". Choices are stored with `PATCH /api/me/rewards`
 * (the server checks the unlock) and then shown at once on every Otto (`SetOttoOutfitContext`).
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
      <PageTop />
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
      {state.status === 'ready' && (
        <RewardTrack
          rewards={state.rewards}
          onEquipped={(equipped) =>
            setState({ status: 'ready', rewards: { ...state.rewards, equipped } })
          }
        />
      )}
      <Link className="button button--secondary rewards__back" to={HOME_PATH}>
        {t('back')}
      </Link>
      <ReportButton />
    </main>
  );
}

function RewardTrack({
  rewards,
  onEquipped,
}: {
  rewards: Rewards;
  onEquipped: (equipped: string | null) => void;
}) {
  const { t } = useTranslation(['rewards', 'common']);
  const setOttoOutfit = useSetOttoOutfit();
  const unlocked = new Set(rewards.unlocked);
  const next = nextReward(rewards.rewardXp);
  const equipped = rewards.equipped ?? null;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const name = (id: string) => t(findReward(id)!.nameKey as never) as string;

  const choose = async (outfit: string | null) => {
    setSaving(true);
    setError(null);
    const res = await api<EquipResponse>('/api/me/rewards', {
      method: 'PATCH',
      body: { equipped: outfit },
    });
    setSaving(false);
    if (res.ok) {
      onEquipped(res.data.equipped);
      setOttoOutfit(res.data.equipped);
    } else {
      setError(res.code === 'NOT_UNLOCKED' ? t('common:errors.NOT_UNLOCKED') : t('outfit.error'));
    }
  };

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

      <section className="rewards__outfit" aria-labelledby="rewards-outfit-title">
        <h2 id="rewards-outfit-title">{t('outfit.title')}</h2>
        {/* Decorative: the line below says what Otto wears. */}
        <Mascot mood="idle" size="m" outfit={equipped} animate={false} />
        <p data-testid="outfit-wearing" aria-live="polite">
          {equipped ? t('outfit.wearing', { name: name(equipped) }) : t('outfit.wearingNone')}
        </p>
        <p className="rewards__outfit-hint">{t('outfit.hint')}</p>
        <button
          type="button"
          className="button button--secondary"
          disabled={saving || equipped === null}
          onClick={() => void choose(null)}
        >
          {t('outfit.none')}
        </button>
        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}
      </section>

      <ol className="rewards__track">
        {REWARDS.map((r) => {
          const isUnlocked = unlocked.has(r.id);
          const rewardName = t(r.nameKey as never) as string;
          const isOutfit = r.kind === 'outfit';
          const worn = isOutfit && equipped === r.id;
          return (
            <li
              key={r.id}
              className={`reward${isUnlocked ? '' : ' reward--locked'}${worn ? ' reward--worn' : ''}`}
              data-reward-id={r.id}
              data-state={isUnlocked ? 'unlocked' : 'locked'}
            >
              <RewardPicture id={r.id} label={rewardName} locked={!isUnlocked} />
              <span className="reward__name">{rewardName}</span>
              {!isOutfit && (
                <span className="reward__state">
                  {isUnlocked ? t('unlocked') : t('unlocksAt', { xp: r.threshold })}
                </span>
              )}
              {isOutfit && worn && <span className="reward__state">{t('outfit.worn')}</span>}
              {isOutfit &&
                (isUnlocked && canEquip(rewards.rewardXp, r.id) ? (
                  <button
                    type="button"
                    className="button button--primary reward__wear"
                    disabled={saving}
                    aria-label={t(worn ? 'outfit.takeOffName' : 'outfit.putOnName', {
                      name: rewardName,
                    })}
                    onClick={() => void choose(worn ? null : r.id)}
                  >
                    {t(worn ? 'outfit.takeOff' : 'outfit.putOn')}
                  </button>
                ) : (
                  <button type="button" className="button reward__wear" disabled>
                    {t('unlocksAt', { xp: r.threshold })}
                  </button>
                ))}
            </li>
          );
        })}
      </ol>
    </>
  );
}
