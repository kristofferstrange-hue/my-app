import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { i18n as I18n } from 'i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoCounter } from '../../apps/__fixtures__/demo-counter/manifest';
import type { DemoCounterData } from '../../apps/__fixtures__/demo-counter/server';
import { toManifest } from '../../apps/client';
import { gameTexts } from '../../apps/test-i18n';
import {
  AppResultError,
  type AnyAppManifest,
  type AppComponentProps,
  type AppProgress,
} from '../../apps/types';
import { createI18n } from '../i18n';
import { APP_PATH, HOME_PATH } from '../router';
import { AppHost } from './AppHost';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Props = AppComponentProps<DemoCounterData>;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const START: AppProgress<DemoCounterData> = {
  xp: 40,
  level: 1,
  data: { rounds: 4, best: 3, lastPlayedAt: null },
};

interface Fake {
  calls: { path: string; method: string; body: unknown }[];
  progressStatus: number;
  resultStatus: number;
  /** ENH-0035: the reward part of the results answer. */
  reward?: unknown;
  /** ENH-0020: the daily goal part of the results answer (one per round, in order). */
  dailyGoals?: unknown[];
  /** BUG-0044: the `Idempotency-Key` of every results POST, in order (null = no header). */
  keys: (string | null)[];
  /** BUG-0044: the next results POSTs fail like this, one entry per request (then 200). */
  failures: ('network' | 'session-ended')[];
}

function installFakeApi(fake: Fake) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const path = String(input);
      const method = init.method ?? 'GET';
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      fake.calls.push({ path, method, body });
      if (path === '/api/me') return json(401, { error: { code: 'AUTH_REQUIRED' } });
      if (path === '/api/apps/demo-counter/results' && method === 'POST') {
        fake.keys.push(new Headers(init.headers).get('idempotency-key'));
        const failure = fake.failures.shift();
        if (failure === 'network') throw new TypeError('Failed to fetch');
        if (failure === 'session-ended') return json(401, { error: { code: 'AUTH_REQUIRED' } });
      }
      if (path === '/api/apps/demo-counter/progress') {
        return fake.progressStatus === 200
          ? json(200, { progress: START })
          : json(fake.progressStatus, { error: { code: 'INTERNAL' } });
      }
      if (path === '/api/apps/demo-counter/results' && method === 'POST') {
        if (fake.resultStatus !== 200) {
          return json(400, { error: { code: 'VALIDATION', details: { fields: ['correct'] } } });
        }
        const { correct } = body as { correct: number };
        const xp = START.xp + correct * 10;
        return json(200, {
          progress: { xp, level: 1, data: { ...START.data, rounds: 5 } },
          xpAwarded: correct * 10,
          ...(fake.reward ? { reward: fake.reward } : {}),
          ...(fake.dailyGoals?.length ? { dailyGoal: fake.dailyGoals.shift() } : {}),
        });
      }
      return json(404, { error: { code: 'NOT_FOUND' } });
    }),
  );
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

describe('AppHost (/apps/:appId)', () => {
  let container: HTMLDivElement;
  let root: Root;
  let i18n: I18n;
  let fake: Fake;
  let loadClient: ReturnType<typeof vi.fn>;
  let loadTexts: ReturnType<typeof vi.fn>;
  let manifest: AnyAppManifest;
  /** The props the fixture app received on its last render. */
  let seen: Props | null;

  beforeEach(() => {
    fake = { calls: [], progressStatus: 200, resultStatus: 200, keys: [], failures: [] };
    installFakeApi(fake);
    seen = null;
    loadClient = vi.fn(async () => {
      const mod = await import('../../apps/__fixtures__/demo-counter/client/App');
      const Real = mod.default;
      return {
        default: (props: Props) => {
          seen = props;
          return <Real {...props} />;
        },
      };
    });
    loadTexts = vi.fn(async () => gameTexts('demo-counter'));
    manifest = toManifest(
      demoCounter,
      loadClient as AnyAppManifest['loadClient'],
      '',
      loadTexts as AnyAppManifest['loadTexts'],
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

  /** The host on a page of its own, with a fresh i18n instance (card texts only, as in main.tsx). */
  function tree(path: string, lng: 'en' | 'nb') {
    i18n = createI18n({ lng, apps: [manifest] });
    return (
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={HOME_PATH} element={<p>home page</p>} />
            <Route path={APP_PATH} element={<AppHost apps={[manifest]} />} />
          </Routes>
          <Where />
        </MemoryRouter>
      </I18nextProvider>
    );
  }

  async function render(path: string, lng: 'en' | 'nb' = 'en') {
    act(() => root.render(tree(path, lng)));
    // Done when nothing is loading any more (progress fetched, chunk imported or failed).
    await waitUntil(() => !container.querySelector('[aria-busy="true"]'));
  }

  /** Settles React until `done()` holds; the dynamic import takes longer on a busy machine. */
  async function waitUntil(done: () => boolean, timeoutMs = 5000) {
    const until = Date.now() + timeoutMs;
    await settle();
    while (!done()) {
      if (Date.now() > until) throw new Error('timed out waiting for the app host');
      await settle();
    }
  }

  const text = () => container.textContent ?? '';
  const button = (name: string) => {
    const found = [...container.querySelectorAll('button')].find((b) => b.textContent === name);
    if (!found) throw new Error(`no button "${name}"`);
    return found;
  };

  it('lazy-loads the app only when its route is opened', async () => {
    await render(HOME_PATH);
    expect(loadClient).not.toHaveBeenCalled();
    expect(loadTexts).not.toHaveBeenCalled();
    act(() => root.unmount());
    root = createRoot(container);
    await render('/apps/demo-counter');
    expect(loadClient).toHaveBeenCalledTimes(1);
    expect(loadTexts).toHaveBeenCalledTimes(1);
  });

  describe('game texts load with the game (ENH-0061)', () => {
    it('shows the title and "loading", never a raw key, until the texts are here', async () => {
      let arrive!: () => void;
      loadTexts.mockImplementation(
        () => new Promise((resolve) => (arrive = () => resolve(gameTexts('demo-counter')))),
      );
      act(() => root.render(tree('/apps/demo-counter', 'nb')));
      await waitUntil(() => fake.calls.length > 0 && loadClient.mock.settledResults.length > 0);
      await settle();
      // The code and the progress are here, the texts are not: no game yet.
      expect(loadClient).toHaveBeenCalledTimes(1);
      expect(seen).toBeNull();
      expect(container.querySelector('h1')?.textContent).toBe('Demoteller');
      expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
      arrive();
      await waitUntil(() => !container.querySelector('[aria-busy="true"]'));
      expect(button('Spill en runde')).toBeTruthy();
    });

    it('texts that fail to load show "did not load" with a way home, not raw keys', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      loadTexts.mockRejectedValue(new TypeError('Failed to fetch dynamically imported module'));
      await render('/apps/demo-counter');
      expect(container.querySelector('[role="alert"]')?.textContent).toContain("didn't load");
      expect(container.querySelector('a')?.getAttribute('href')).toBe('/');
      expect(seen).toBeNull();
      expect(container.querySelector('[data-testid="demo-counter"]')).toBeNull();
      log.mockRestore();
    });

    it('switching to every language mid-round keeps the round and loads nothing more', async () => {
      await render('/apps/demo-counter');
      await act(async () => button('Answer one').click());
      for (const [language, answer] of [
        ['Norsk (bokmål)', 'Svar på én'],
        ['Français', 'Répondre à une'],
        ['English', 'Answer one'],
      ] as const) {
        await act(async () => button(language).click());
        await settle();
        expect(button(answer)).toBeTruthy();
        expect(container.querySelector('[data-testid="demo-answered"]')?.textContent).toBe('1');
      }
      expect(loadTexts).toHaveBeenCalledTimes(1);
      document.cookie = 'lang=; Path=/; Max-Age=0';
    });
  });

  it('renders the app with locale, the loaded progress, submitResult and exit', async () => {
    await render('/apps/demo-counter', 'nb');
    expect(fake.calls[0]).toMatchObject({ path: '/api/apps/demo-counter/progress', method: 'GET' });
    expect(seen?.locale).toBe('nb');
    expect(seen?.progress).toEqual(START);
    expect(typeof seen?.submitResult).toBe('function');
    expect(typeof seen?.exit).toBe('function');
    expect(container.querySelector('h1')?.textContent).toBe('Demoteller');
    expect(text()).toContain('XP 40, nivå 1, runder 4');
  });

  it('switching language mid-game switches the game text, keeping its state (ENH-0005)', async () => {
    await render('/apps/demo-counter');
    await act(async () => button('Play a round').click());
    await settle();
    expect(text()).toContain('You got 30 XP');
    const game = container.querySelector('[data-testid="demo-counter"]');

    await act(async () => button('Norsk (bokmål)').click());
    await settle();

    expect(seen?.locale).toBe('nb');
    expect(container.querySelector('h1')?.textContent).toBe('Demoteller');
    expect(text()).toContain('Du fikk 30 XP');
    expect(text()).toContain('XP 70, nivå 1, runder 5');
    expect(button('Spill en runde')).toBeTruthy();
    // The same game instance: not remounted, so a round in progress is not lost.
    expect(container.querySelector('[data-testid="demo-counter"]')).toBe(game);
    expect(loadClient).toHaveBeenCalledTimes(1);
    // No new progress fetch either.
    expect(fake.calls.filter((c) => c.path.endsWith('/progress'))).toHaveLength(1);
    document.cookie = 'lang=; Path=/; Max-Age=0';
  });

  it('submitResult posts the result and the app re-renders with the new progress', async () => {
    await render('/apps/demo-counter');
    await act(async () => button('Play a round').click());
    await settle();

    expect(fake.calls.at(-1)).toEqual({
      path: '/api/apps/demo-counter/results',
      method: 'POST',
      body: { total: 4, correct: 3 },
    });
    expect(text()).toContain('You got 30 XP');
    expect(seen?.progress.xp).toBe(70);
    expect(text()).toContain('XP 70, level 1, rounds 5');
  });

  describe('daily goal notice (ENH-0020)', () => {
    const goal = (today: number, justMet: boolean, daysInRow: number) => ({
      view: { goal: 3, today, metToday: today >= 3, daysInRow },
      justMet,
    });
    const notice = () => container.querySelector('[data-testid="daily-goal-notice"]');

    it('shows once, on the round that reaches the goal; not before, not on the next round', async () => {
      fake.dailyGoals = [goal(2, false, 0), goal(3, true, 4), goal(3, false, 4)];
      await render('/apps/demo-counter');
      await act(async () => button('Play a round').click());
      await settle();
      expect(notice()).toBeNull();
      await act(async () => {
        await seen?.submitResult({ total: 4, correct: 3 });
      });
      await settle();
      expect(notice()?.getAttribute('role')).toBe('status');
      expect(notice()?.textContent).toBe("Today's goal reached! 4 days in a row");
      await act(async () => {
        await seen?.submitResult({ total: 4, correct: 3 });
      });
      await settle();
      expect(notice()).toBeNull();
    });

    it('sits next to the reward notice when both have news (translated)', async () => {
      fake.reward = { xpAdded: 30, capped: false, capReachedNow: false, unlocked: ['anchor'] };
      fake.dailyGoals = [goal(3, true, 1)];
      await render('/apps/demo-counter', 'nb');
      await act(async () => button('Spill en runde').click());
      await settle();
      expect(container.querySelector('[data-testid="reward-notice"]')).not.toBeNull();
      expect(notice()?.textContent).toBe('Dagens mål er nådd!');
    });

    it('shows nothing for a round without dailyGoal (0 XP)', async () => {
      await render('/apps/demo-counter');
      await act(async () => button('Play a round').click());
      await settle();
      expect(notice()).toBeNull();
    });
  });

  describe('reward notice (ENH-0035)', () => {
    it('shows nothing when the round unlocked nothing and the cap is not reached', async () => {
      fake.reward = { xpAdded: 30, capped: false, capReachedNow: false, unlocked: [] };
      await render('/apps/demo-counter');
      await act(async () => button('Play a round').click());
      await settle();
      expect(container.querySelector('[data-testid="reward-notice"]')).toBeNull();
    });

    it('shows "New reward" with the picture and Otto cheering, until closed', async () => {
      fake.reward = { xpAdded: 30, capped: false, capReachedNow: false, unlocked: ['anchor'] };
      await render('/apps/demo-counter');
      await act(async () => button('Play a round').click());
      await settle();
      const notice = container.querySelector('[data-testid="reward-notice"]');
      expect(notice?.getAttribute('role')).toBe('status');
      expect(notice?.textContent).toContain('New reward: Anchor sticker!');
      expect(notice?.querySelector('svg[aria-label="Anchor sticker"]')).not.toBeNull();
      expect(notice?.querySelector('.mascot[data-mood="cheer"]')).not.toBeNull();
      expect(notice?.querySelector('a')?.getAttribute('href')).toBe('/rewards');
      await act(async () => button('OK').click());
      expect(container.querySelector('[data-testid="reward-notice"]')).toBeNull();
    });

    it("says once, kindly, that today's reward XP is full (translated)", async () => {
      fake.reward = { xpAdded: 30, capped: true, capReachedNow: true, unlocked: [] };
      await render('/apps/demo-counter', 'nb');
      await act(async () => button('Spill en runde').click());
      await settle();
      expect(text()).toContain(
        'Du har samlet all premie-XP for i dag! I morgen kan du samle mer. Du kan fortsatt spille og gå opp i nivå.',
      );
      expect(text()).not.toContain('Kom tilbake i morgen');
    });

    it('ENH-0043: later rounds get the short line; no cap text for a 0 XP round', async () => {
      fake.reward = { xpAdded: 0, capped: true, capReachedNow: false, unlocked: [] };
      await render('/apps/demo-counter');
      await act(async () => button('Play a round').click());
      await settle();
      expect(container.querySelector('.reward-notice__capped')?.textContent).toBe(
        'Reward XP is full for today. Game XP and levels still count.',
      );
      // demo-counter gives 10 XP per right answer: 0 right is a 0 XP round.
      await act(async () => {
        await seen?.submitResult({ total: 4, correct: 0 });
      });
      await settle();
      expect(container.querySelector('[data-testid="reward-notice"]')).toBeNull();
    });
  });

  it('submitResult rejects with AppResultError carrying the API code', async () => {
    await render('/apps/demo-counter');
    fake.resultStatus = 400;
    let error: unknown;
    await act(async () => {
      await seen?.submitResult({ total: 4, correct: 9 }).catch((e: unknown) => (error = e));
    });
    expect(error).toBeInstanceOf(AppResultError);
    expect((error as AppResultError).code).toBe('VALIDATION');
    expect((error as AppResultError).details).toEqual({ fields: ['correct'] });
    expect(seen?.progress).toEqual(START);
  });

  describe('Idempotency-Key (BUG-0044)', () => {
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    const ROUND = { total: 4, correct: 3 };

    async function submit(result: unknown): Promise<unknown> {
      let outcome: unknown;
      await act(async () => {
        outcome = await seen!.submitResult(result).catch((e: unknown) => e);
      });
      return outcome;
    }

    it('sends a new UUID with every successful round, even with identical answers', async () => {
      await render('/apps/demo-counter');
      await submit(ROUND);
      await submit(ROUND);
      expect(fake.keys).toHaveLength(2);
      expect(fake.keys[0]).toMatch(UUID);
      expect(fake.keys[1]).toMatch(UUID);
      expect(fake.keys[1]).not.toBe(fake.keys[0]);
    });

    it('"Try again" after a lost answer resends the same body with the same key', async () => {
      await render('/apps/demo-counter');
      fake.failures = ['network', 'network'];
      expect(await submit(ROUND)).toMatchObject({ code: 'NETWORK' });
      expect(await submit(ROUND)).toMatchObject({ code: 'NETWORK' });
      expect(await submit(ROUND)).toMatchObject({ xpAwarded: 30 });
      expect(fake.keys).toHaveLength(3);
      expect(new Set(fake.keys).size).toBe(1);
      // A success clears it: the next round gets a fresh key.
      await submit(ROUND);
      expect(fake.keys[3]).toMatch(UUID);
      expect(fake.keys[3]).not.toBe(fake.keys[0]);
    });

    it('a different body after a failure gets a new key', async () => {
      await render('/apps/demo-counter');
      fake.failures = ['network'];
      await submit(ROUND);
      await submit({ total: 4, correct: 2 });
      expect(fake.keys[1]).not.toBe(fake.keys[0]);
    });

    it('a failed API answer (400) also keeps the key for the same body', async () => {
      await render('/apps/demo-counter');
      fake.resultStatus = 400;
      await submit(ROUND);
      fake.resultStatus = 200;
      await submit(ROUND);
      expect(fake.keys[1]).toBe(fake.keys[0]);
    });

    it('leaving the game forgets the failed key', async () => {
      await render('/apps/demo-counter');
      fake.failures = ['network'];
      await submit(ROUND);
      act(() => root.unmount());
      root = createRoot(container);
      await render('/apps/demo-counter');
      await submit(ROUND);
      expect(fake.keys[1]).not.toBe(fake.keys[0]);
    });

    it('without crypto.randomUUID it sends no header, as before', async () => {
      vi.stubGlobal('crypto', {});
      await render('/apps/demo-counter');
      expect(await submit(ROUND)).toMatchObject({ xpAwarded: 30 });
      expect(fake.keys).toEqual([null]);
    });

    it('a 401 AUTH_REQUIRED still reaches the shared session-ended handling (BUG-0009)', async () => {
      const { onSessionEnded } = await import('../api');
      const ended = vi.fn();
      const off = onSessionEnded(ended);
      await render('/apps/demo-counter');
      fake.failures = ['session-ended'];
      expect(await submit(ROUND)).toMatchObject({ code: 'AUTH_REQUIRED' });
      await settle();
      expect(ended).toHaveBeenCalled();
      off();
    });
  });

  it('exit goes back to the home page', async () => {
    await render('/apps/demo-counter');
    await act(async () => button('Done').click());
    await settle();
    expect(container.querySelector('[data-testid="where"]')?.textContent).toBe('/');
    expect(text()).toContain('home page');
  });

  describe('Back to menu (ENH-0053)', () => {
    const back = () => container.querySelector<HTMLButtonElement>('[data-testid="back-to-menu"]')!;
    const where = () => container.querySelector('[data-testid="where"]')?.textContent;
    const posts = () => fake.calls.filter((c) => c.method !== 'GET');

    it('sits between the page top and the game title, and is passed setRoundInProgress', async () => {
      await render('/apps/demo-counter');
      expect(back().textContent).toBe('Back to menu');
      expect(back().compareDocumentPosition(container.querySelector('h1')!)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(container.querySelector('.page-top')!.compareDocumentPosition(back())).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(typeof seen?.setRoundInProgress).toBe('function');
    });

    it('no answer yet: straight to the menu, no dialog', async () => {
      await render('/apps/demo-counter');
      await act(async () => back().click());
      expect(container.querySelector('dialog')).toBeNull();
      expect(where()).toBe('/');
    });

    it('round in progress: "Keep playing" keeps the game state and closes the dialog', async () => {
      await render('/apps/demo-counter');
      await act(async () => button('Answer one').click());
      await act(async () => back().focus());
      await act(async () => back().click());
      const dialog = container.querySelector('dialog')!;
      expect(dialog.querySelector('h2')?.textContent).toBe('Leave this round?');
      await act(async () => button('Keep playing').click());
      expect(container.querySelector('dialog')).toBeNull();
      expect(where()).toBe('/apps/demo-counter');
      expect(container.querySelector('[data-testid="demo-answered"]')?.textContent).toBe('1');
      expect(document.activeElement).toBe(back());
    });

    it('round in progress: "Yes, back to menu" goes home and sends no result', async () => {
      await render('/apps/demo-counter');
      await act(async () => button('Answer one').click());
      await act(async () => back().click());
      await act(async () => button('Yes, back to menu').click());
      await settle();
      expect(where()).toBe('/');
      expect(text()).toContain('home page');
      expect(posts()).toEqual([]);
    });

    it('Escape closes the dialog and stays in the game', async () => {
      await render('/apps/demo-counter');
      await act(async () => button('Answer one').click());
      await act(async () => back().click());
      await act(async () => {
        container.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
      });
      expect(container.querySelector('dialog')).toBeNull();
      expect(where()).toBe('/apps/demo-counter');
    });

    it('after the round is sent: no dialog, straight home', async () => {
      await render('/apps/demo-counter');
      await act(async () => button('Answer one').click());
      await act(async () => button('Play a round').click());
      await settle();
      expect(text()).toContain('You got 30 XP');
      await act(async () => back().click());
      expect(container.querySelector('dialog')).toBeNull();
      expect(where()).toBe('/');
    });

    it('a new visit to the game starts with no round in progress', async () => {
      await render('/apps/demo-counter');
      await act(async () => button('Answer one').click());
      act(() => root.unmount());
      root = createRoot(container);
      await render('/apps/demo-counter');
      await act(async () => back().click());
      expect(container.querySelector('dialog')).toBeNull();
      expect(where()).toBe('/');
    });

    it('a not-found page has its own way home and no "Back to menu"', async () => {
      await render('/apps/nope');
      expect(container.querySelector('[data-testid="back-to-menu"]')).toBeNull();
    });
  });

  it('the app gets the new locale when the language changes', async () => {
    await render('/apps/demo-counter');
    await act(async () => {
      await i18n.changeLanguage('nb');
    });
    expect(seen?.locale).toBe('nb');
  });

  it('an unknown app id shows "not found" with a way home, and loads nothing', async () => {
    await render('/apps/nope');
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      "We couldn't find that game.",
    );
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/');
    expect(fake.calls).toEqual([]);
    expect(loadClient).not.toHaveBeenCalled();
  });

  it('a failing progress request shows the error, not the app', async () => {
    fake.progressStatus = 500;
    await render('/apps/demo-counter');
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Something went wrong on our side. Try again later.',
    );
    expect(seen).toBeNull();
  });

  it('a chunk that fails to load shows "did not load" with a way home', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failing: AnyAppManifest['loadClient'] = () =>
      Promise.reject(new TypeError('Failed to fetch dynamically imported module'));
    manifest = toManifest(demoCounter, failing, '', async () => gameTexts('demo-counter'));
    await render('/apps/demo-counter');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("didn't load");
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/');
    log.mockRestore();
  });
});
