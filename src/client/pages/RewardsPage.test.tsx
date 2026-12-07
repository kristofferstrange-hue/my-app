import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REWARDS } from '../../shared/rewards';
import { REWARD_PICTURE_IDS } from '../components/rewards/RewardPicture';
import { coreResources } from '../i18n/resources';
import { createI18n } from '../i18n';
import { RewardsPage } from './RewardsPage';

// ENH-0035: "My rewards".

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

let container: HTMLDivElement;
let root: Root;
let answer: () => Response;

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) =>
      String(input) === '/api/me/rewards' ? answer() : json(404, {}),
    ),
  );
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function render(lng: 'en' | 'nb' = 'en') {
  const i18n = createI18n({ lng, apps: [] });
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/rewards']}>
          <RewardsPage />
        </MemoryRouter>
      </I18nextProvider>,
    ),
  );
  for (let i = 0; i < 10 && container.querySelector('[aria-busy="true"]'); i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

const rewards = (rewardXp: number, unlocked: string[], todayXp = 0) =>
  json(200, { rewards: { rewardXp, todayXp, dailyCap: 400, unlocked } });

describe('RewardsPage', () => {
  it('shows all 10 rewards in order, unlocked and locked, and the way to the next one', async () => {
    answer = () => rewards(700, ['anchor', 'shell'], 120);
    await render();
    const items = [...container.querySelectorAll('.rewards__track > li')];
    expect(items.map((li) => li.getAttribute('data-reward-id'))).toEqual(REWARDS.map((r) => r.id));
    expect(items.map((li) => li.getAttribute('data-state'))).toEqual([
      'unlocked',
      'unlocked',
      ...Array(8).fill('locked'),
    ]);
    expect(items[0]?.textContent).toContain('Anchor sticker');
    expect(items[0]?.textContent).toContain('Unlocked');
    expect(items[2]?.textContent).toContain('Unlocks at 1000 XP');
    expect(items[2]?.querySelector('.reward-picture--locked')).not.toBeNull();
    expect(container.querySelector('[data-testid="rewards-next"]')?.textContent).toBe(
      '700 / 1000 XP to the next reward',
    );
    expect(container.textContent).toContain('Today: 120 / 400 reward XP');
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/');
  });

  it('says so when every reward is unlocked', async () => {
    answer = () =>
      rewards(
        9000,
        REWARDS.map((r) => r.id),
      );
    await render('nb');
    expect(container.querySelector('[data-testid="rewards-next"]')?.textContent).toBe(
      'Du har låst opp alle premiene. Fantastisk!',
    );
  });

  it('shows an error with "Try again" when the request fails', async () => {
    answer = () => json(500, { error: { code: 'INTERNAL' } });
    await render();
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      "Oops! We couldn't load your rewards.",
    );
    answer = () => rewards(0, []);
    const retry = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Try again',
    );
    await act(async () => retry?.click());
    await render();
    expect(container.querySelectorAll('.rewards__track > li')).toHaveLength(10);
  });
});

describe('reward catalogue on the client', () => {
  it('every reward has its own picture and a translated name in en and nb', () => {
    for (const r of REWARDS) {
      expect(REWARD_PICTURE_IDS).toContain(r.id);
      expect(coreResources.en.rewards.items).toHaveProperty([r.id]);
      expect(coreResources.nb.rewards.items).toHaveProperty([r.id]);
    }
  });
});
