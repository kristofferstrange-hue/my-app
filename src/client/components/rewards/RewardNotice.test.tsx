import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RoundReward } from '../../../shared/rewards';
import { createI18n } from '../../i18n';
import { RewardNotice, capLine, hasRewardNews } from './RewardNotice';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const reward = (r: Partial<RoundReward>): RoundReward => ({
  xpAdded: 0,
  capped: false,
  capReachedNow: false,
  unlocked: [],
  ...r,
});

function render(r: RoundReward, xpAwarded: number, lng: 'en' | 'nb' | 'fr' = 'en') {
  const i18n = createI18n({ lng });
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <RewardNotice reward={r} xpAwarded={xpAwarded} onClose={() => {}} />
        </MemoryRouter>
      </I18nextProvider>,
    ),
  );
  return container.querySelector('[data-testid="reward-notice"]');
}

const FULL_EN =
  'You have collected all your reward XP for today! New rewards start again tomorrow. You can still play and level up.';
const SHORT_EN = 'Reward XP is full for today. Game XP and levels still count.';

describe('capLine (ENH-0043)', () => {
  it('full message only on the round that fills the cap', () => {
    expect(capLine(reward({ xpAdded: 52, capped: true, capReachedNow: true }), 116)).toBe('full');
  });
  it('short line on later rounds that still earned game XP', () => {
    expect(capLine(reward({ capped: true }), 116)).toBe('short');
  });
  it('nothing for a 0 XP round, or below the cap', () => {
    expect(capLine(reward({ capped: true }), 0)).toBeNull();
    expect(capLine(reward({ xpAdded: 30 }), 30)).toBeNull();
  });
  it('hasRewardNews: no notice for a 0 XP round on a full day', () => {
    expect(hasRewardNews(reward({ capped: true }), 0)).toBe(false);
    expect(hasRewardNews(reward({ capped: true }), 10)).toBe(true);
    expect(hasRewardNews(reward({ unlocked: ['anchor'] }), 0)).toBe(true);
  });
});

describe('RewardNotice cap text (ENH-0043)', () => {
  it('shows the full, kind message on the round that reaches the cap', () => {
    const notice = render(reward({ xpAdded: 52, capped: true, capReachedNow: true }), 116);
    const p = notice?.querySelector('.reward-notice__capped');
    expect(p?.textContent).toBe(FULL_EN);
    expect(p?.getAttribute('data-cap')).toBe('full');
    expect(notice?.textContent).not.toContain('Come back tomorrow');
  });

  it('shows only the short line on later rounds', () => {
    const notice = render(reward({ capped: true }), 116);
    expect(notice?.querySelector('.reward-notice__capped')?.textContent).toBe(SHORT_EN);
    expect(notice?.textContent).not.toContain(FULL_EN);
  });

  it('shows no cap text for a 0 XP round (even next to a new reward)', () => {
    const notice = render(reward({ capped: true, unlocked: ['anchor'] }), 0);
    expect(notice?.querySelector('.reward-notice__capped')).toBeNull();
  });

  it('is translated (nb, fr)', () => {
    expect(render(reward({ capped: true }), 10, 'nb')?.textContent).toContain(
      'Premie-XP er full for i dag. Spill-XP og nivåer teller fortsatt.',
    );
    expect(
      render(reward({ xpAdded: 5, capped: true, capReachedNow: true }), 10, 'fr')?.textContent,
    ).toContain('Tu peux continuer à jouer et monter de niveau.');
  });
});
