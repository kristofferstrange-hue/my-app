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
  json(200, { rewards: { rewardXp, todayXp, dailyCap: 400, unlocked, equipped: null } });

describe('RewardsPage', () => {
  it('shows all 15 rewards in order, unlocked and locked, and the way to the next one', async () => {
    answer = () => rewards(700, ['anchor', 'shell'], 120);
    await render();
    const items = [...container.querySelectorAll('.rewards__track > li')];
    expect(items.map((li) => li.getAttribute('data-reward-id'))).toEqual(REWARDS.map((r) => r.id));
    expect(items.map((li) => li.getAttribute('data-state'))).toEqual([
      'unlocked',
      'unlocked',
      ...Array(13).fill('locked'),
    ]);
    expect(items[0]?.textContent).toContain('Anchor sticker');
    expect(items[0]?.textContent).toContain('Unlocked');
    expect(items[3]?.textContent).toContain('Unlocks at 1000 XP');
    expect(items[3]?.querySelector('.reward-picture--locked')).not.toBeNull();
    expect(container.querySelector('[data-testid="rewards-next"]')?.textContent).toBe(
      '700 / 800 XP to the next reward',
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
    expect(container.querySelectorAll('.rewards__track > li')).toHaveLength(15);
  });
});

describe('reward catalogue on the client', () => {
  it('every reward has its own picture and a translated name in en and nb', () => {
    for (const r of REWARDS) {
      expect(REWARD_PICTURE_IDS).toContain(r.id);
      expect(coreResources.en.rewards.items).toHaveProperty([r.id]);
      expect(coreResources.nb.rewards.items).toHaveProperty([r.id]);
      expect(coreResources.fr.rewards.items).toHaveProperty([r.id]);
    }
  });
});

describe('choosing Otto’s outfit (ENH-0040)', () => {
  let patches: unknown[];
  let patchAnswer: (body: { equipped: unknown }) => Response;

  beforeEach(() => {
    patches = [];
    patchAnswer = (body) => json(200, { equipped: body.equipped });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input) !== '/api/me/rewards') return json(404, {});
        if (init?.method === 'PATCH') {
          const body = JSON.parse(String(init.body)) as { equipped: unknown };
          patches.push(body);
          return patchAnswer(body);
        }
        return answer();
      }),
    );
  });

  const ready = (rewardXp: number, equipped: string | null) =>
    json(200, {
      rewards: {
        rewardXp,
        todayXp: 0,
        dailyCap: 400,
        unlocked: REWARDS.filter((r) => rewardXp >= r.threshold).map((r) => r.id),
        equipped,
      },
    });
  const item = (id: string) => container.querySelector(`[data-reward-id="${id}"]`)!;
  const button = (id: string) => item(id).querySelector('button')!;
  const wearing = () => container.querySelector('[data-testid="outfit-wearing"]')?.textContent;
  const preview = () => container.querySelector('.rewards__outfit svg')!;
  const click = async (el: Element) => {
    await act(async () => {
      (el as HTMLElement).click();
      await new Promise((r) => setTimeout(r, 0));
    });
  };

  it('an unlocked outfit has "Put on"; a locked one a disabled "Unlocks at N XP"', async () => {
    answer = () => ready(900, null);
    await render();
    expect(wearing()).toBe('Otto is wearing no outfit.');
    expect(button('scarf').textContent).toBe('Put on');
    expect(button('scarf').getAttribute('aria-label')).toBe('Put on: Striped scarf for Otto');
    expect(button('scarf').disabled).toBe(false);
    expect(button('life-ring').textContent).toBe('Unlocks at 1800 XP');
    expect(button('life-ring').disabled).toBe(true);
    expect(item('life-ring').getAttribute('data-state')).toBe('locked');
    // Stickers and medals have no button.
    expect(item('anchor').querySelector('button')).toBeNull();
    expect(item('scarf').querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe(
      'Striped scarf for Otto',
    );
  });

  it('Put on stores it, Otto wears it, and Take off / No outfit remove it', async () => {
    answer = () => ready(5000, null);
    await render();
    await click(button('telescope'));
    expect(patches).toEqual([{ equipped: 'telescope' }]);
    expect(wearing()).toBe('Otto is wearing: Telescope for Otto');
    expect(preview().getAttribute('data-outfit')).toBe('telescope');
    expect(button('telescope').textContent).toBe('Take off');
    expect(item('telescope').textContent).toContain('Otto is wearing this');

    await click(button('telescope'));
    expect(patches.at(-1)).toEqual({ equipped: null });
    expect(wearing()).toBe('Otto is wearing no outfit.');

    await click(button('scarf'));
    const none = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'No outfit',
    )!;
    await click(none);
    expect(patches.at(-1)).toEqual({ equipped: null });
    expect(preview().hasAttribute('data-outfit')).toBe(false);
  });

  it('a refused choice (409 NOT_UNLOCKED) shows a kind message and changes nothing', async () => {
    answer = () => ready(900, 'scarf');
    patchAnswer = () => json(409, { error: { code: 'NOT_UNLOCKED' } });
    await render();
    await click(button('scarf'));
    expect(container.querySelector('.rewards__outfit [role="alert"]')?.textContent).toBe(
      'You have not unlocked that yet. Keep playing!',
    );
    expect(wearing()).toBe('Otto is wearing: Striped scarf for Otto');
  });

  it('in nb the names and buttons are translated', async () => {
    answer = () => ready(900, 'scarf');
    await render('nb');
    expect(wearing()).toBe('Otto har på seg: Stripete skjerf til Otto');
    expect(button('scarf').textContent).toBe('Ta av');
  });
});
