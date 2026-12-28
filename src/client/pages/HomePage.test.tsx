import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { i18n as I18n } from 'i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoCounter } from '../../apps/__fixtures__/demo-counter/manifest';
import { gameTexts } from '../../apps/test-i18n';
import { toManifest } from '../../apps/client';
import type { AnyAppManifest, AppsListResponse } from '../../apps/types';
import type { MeUser } from '../../shared/auth';
import { createI18n } from '../i18n';
import { APP_PATH, HOME_PATH } from '../router';
import { SessionProvider } from '../session';
import { AppHost } from './AppHost';
import { HomePage } from './HomePage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KARI: MeUser = {
  id: 2,
  username: 'kari',
  role: 'learner',
  language: 'en',
  createdAt: '2026-11-26T10:00:00.000Z',
};
const MAMMA: MeUser = { ...KARI, id: 1, username: 'mamma', role: 'admin' };

/** ENH-0026: a game the user has finished at least one round of. */
const PLAYED = { played: true, lastPlayedAt: '2026-11-27T08:30:00.000Z' } as const;

const ICON = 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

interface Fake {
  calls: string[];
  /** What `GET /api/apps` answers next: a list, an HTTP error status, or a network failure. */
  apps: AppsListResponse['apps'] | number | 'network';
  xp: number;
  /** Who `GET /api/me` says is signed in. Their stored language wins (ENH-0005). */
  me: MeUser;
  /** ENH-0020: counted rounds today (each POST with XP adds one); undefined = 404. */
  goalToday?: number;
}

function installFakeApi(fake: Fake) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const path = String(input);
      const method = init.method ?? 'GET';
      fake.calls.push(`${method} ${path}`);
      if (path === '/api/me') return json(200, { user: fake.me });
      if (path === '/api/me/daily-goal' && fake.goalToday !== undefined) {
        const today = Math.min(fake.goalToday, 3);
        return json(200, {
          dailyGoal: { goal: 3, today, metToday: today === 3, daysInRow: 0 },
        });
      }
      if (path === '/api/apps') {
        if (fake.apps === 'network') throw new TypeError('Failed to fetch');
        if (typeof fake.apps === 'number') {
          return json(fake.apps, { error: { code: 'INTERNAL' } });
        }
        return json(200, { apps: fake.apps });
      }
      if (path === '/api/apps/demo-counter/progress') {
        return json(200, {
          progress: { xp: fake.xp, level: 1, data: { rounds: 0, best: 0, lastPlayedAt: null } },
        });
      }
      if (path === '/api/apps/demo-counter/results' && method === 'POST') {
        fake.xp += 30;
        if (fake.goalToday !== undefined) fake.goalToday += 1;
        fake.apps = [{ id: 'demo-counter', version: 2, xp: fake.xp, level: 1, ...PLAYED }];
        return json(200, {
          progress: { xp: fake.xp, level: 1, data: { rounds: 1, best: 3, lastPlayedAt: null } },
          xpAwarded: 30,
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

describe('HomePage (ENH-0004)', () => {
  let container: HTMLDivElement;
  let root: Root;
  let i18n: I18n;
  let fake: Fake;
  let manifest: AnyAppManifest;

  beforeEach(() => {
    fake = {
      calls: [],
      apps: [{ id: 'demo-counter', version: 2, xp: 140, level: 3, ...PLAYED }],
      xp: 0,
      me: KARI,
    };
    installFakeApi(fake);
    manifest = toManifest(
      demoCounter,
      () => import('../../apps/__fixtures__/demo-counter/client/App'),
      ICON,
      async () => gameTexts('demo-counter'),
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

  async function render({
    lng = 'en',
    user = KARI,
    apps = [manifest],
  }: { lng?: 'en' | 'nb'; user?: MeUser; apps?: AnyAppManifest[] } = {}) {
    fake.me = { ...user, language: lng };
    i18n = createI18n({ lng, apps });
    act(() =>
      root.render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter initialEntries={[HOME_PATH]}>
            <SessionProvider>
              <Routes>
                <Route path={HOME_PATH} element={<HomePage user={user} apps={apps} />} />
                <Route path={APP_PATH} element={<AppHost apps={apps} />} />
              </Routes>
            </SessionProvider>
            <Where />
          </MemoryRouter>
        </I18nextProvider>,
      ),
    );
    await waitUntil(() => !container.querySelector('[aria-busy="true"]'));
  }

  async function waitUntil(done: () => boolean, timeoutMs = 5000) {
    const until = Date.now() + timeoutMs;
    await settle();
    while (!done()) {
      if (Date.now() > until) throw new Error('timed out waiting for the home page');
      await settle();
    }
  }

  const $ = <T extends Element>(selector: string) => container.querySelector<T>(selector);
  const text = () => container.textContent ?? '';
  const card = () => $<HTMLAnchorElement>('a.app-card');
  const byId = (id: string | undefined) =>
    id ? (container.ownerDocument.getElementById(id)?.textContent ?? '') : '';
  const button = (name: string) => {
    const found = [...container.querySelectorAll('button')].find((b) => b.textContent === name);
    if (!found) throw new Error(`no button "${name}"`);
    return found;
  };

  it('greets the kid and shows one card per app with title, description, icon, level and XP', async () => {
    await render();
    expect(fake.calls).toContain('GET /api/apps');
    expect($('h1')?.textContent).toBe('SkillQuest');
    expect(text()).toContain('Ahoy, kari!');
    expect($('h2')?.textContent).toBe('Your games');

    const link = card();
    expect(link?.getAttribute('href')).toBe('/apps/demo-counter');
    expect(container.querySelectorAll('a.app-card')).toHaveLength(1);
    // Name = title first, then all other visible text (WCAG 2.5.3, label-content-name-mismatch).
    const labelledBy = (link?.getAttribute('aria-labelledby') ?? '').split(' ').map(byId);
    expect(labelledBy).toEqual(['Demo counter', 'A test-only app.', 'Level 3 140 XP', 'Play']);
    expect(link?.hasAttribute('aria-describedby')).toBe(false);
    expect(link?.querySelector('img')?.getAttribute('src')).toBe(ICON);
    expect(link?.querySelector('img')?.getAttribute('alt')).toBe('');
    expect(text()).not.toContain('New!');
  });

  it('Otto waves and greets the kid by name above the games, in place of the plain hello (ENH-0028)', async () => {
    await render();
    const greeting = $('[data-testid="mascot-greeting"]');
    expect(greeting?.closest('header.home__hero')).not.toBeNull();
    expect(greeting?.querySelector('.mascot-greeting__line')?.textContent).toBe('Ahoy, kari!');
    expect(text()).not.toContain('Hello, kari!');
    // Decorative picture: the greeting line is the text a screen reader reads.
    const otto = greeting?.querySelector('svg.mascot');
    expect(otto?.getAttribute('data-mood')).toBe('wave');
    expect(otto?.getAttribute('aria-hidden')).toBe('true');
    // Above the game cards in reading order.
    const games = $('h2');
    expect(
      greeting!.compareDocumentPosition(games!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('shows "New!" instead of level and XP for a game never played', async () => {
    fake.apps = [
      { id: 'demo-counter', version: 2, xp: 0, level: 1, played: false, lastPlayedAt: null },
    ];
    await render();
    expect(card()?.textContent).toContain('New!');
    expect(card()?.textContent).not.toContain('Level');
  });

  it('a game played once with 0 XP shows level and XP, not "New!" (ENH-0026)', async () => {
    fake.apps = [{ id: 'demo-counter', version: 2, xp: 0, level: 1, ...PLAYED }];
    await render();
    expect(card()?.textContent).not.toContain('New!');
    expect(card()?.textContent).toContain('Level 1');
    expect(card()?.textContent).toContain('0 XP');
  });

  it('is all Norwegian in nb', async () => {
    fake.apps = [
      { id: 'demo-counter', version: 2, xp: 0, level: 1, played: false, lastPlayedAt: null },
    ];
    await render({ lng: 'nb' });
    expect($('.mascot-greeting__line')?.textContent).toBe('Ohoi, kari!');
    expect(text()).toContain('Velg et spill, så setter vi i gang!');
    expect($('h2')?.textContent).toBe('Spillene dine');
    expect(card()?.textContent).toContain('Demoteller');
    expect(card()?.textContent).toContain('Nytt!');
    expect(button('Logg ut')).toBeTruthy();
  });

  it('shows level and XP in Norwegian', async () => {
    await render({ lng: 'nb' });
    expect(card()?.textContent).toContain('Nivå 3');
    expect(card()?.textContent).toContain('140 XP');
  });

  it('shows a warm "No games yet" state when no game is installed', async () => {
    fake.apps = [];
    await render({ apps: [] });
    expect($('[data-testid="games-empty"]')?.textContent).toContain('No games yet');
    expect(text()).toContain('Your first game is on its way.');
    expect(card()).toBeNull();
    expect($('[role="alert"]')).toBeNull();
  });

  it('an app the API lists but this bundle does not have gets no card', async () => {
    fake.apps = [{ id: 'not-bundled', version: 1, xp: 10, level: 1, ...PLAYED }];
    await render({ apps: [] });
    expect(card()).toBeNull();
    expect(text()).toContain('No games yet');
  });

  it('a failing list shows a friendly error; "Try again" loads the games and keeps focus', async () => {
    fake.apps = 500;
    await render();
    expect($('[role="alert"]')?.textContent).toBe("Oops! We couldn't load your games.");
    expect(card()).toBeNull();

    fake.apps = [{ id: 'demo-counter', version: 2, xp: 140, level: 3, ...PLAYED }];
    await act(async () => button('Try again').click());
    await waitUntil(() => card() !== null);
    expect($('[role="alert"]')).toBeNull();
    expect(container.ownerDocument.activeElement).toBe($('h2'));
    expect(fake.calls.filter((c) => c === 'GET /api/apps')).toHaveLength(2);
  });

  it('no connection says so, in Norwegian too', async () => {
    fake.apps = 'network';
    await render({ lng: 'nb' });
    expect($('[role="alert"]')?.textContent).toBe(
      'Vi får ikke kontakt med SkillQuest. Sjekk internettet.',
    );
    expect(button('Prøv igjen')).toBeTruthy();
  });

  it('an admin sees the admin link; a learner does not', async () => {
    await render({ user: MAMMA });
    expect($('a[href="/admin"]')?.textContent).toBe('Admin');
    act(() => root.unmount());
    root = createRoot(container);
    await render({ user: KARI });
    expect($('a[href="/admin"]')).toBeNull();
  });

  it('everyone sees the Settings link to /settings (ENH-0005)', async () => {
    await render({ user: KARI });
    expect($('a[href="/settings"]')?.textContent).toBe('Settings');
  });

  it('tapping a card opens the app; exit comes back home with the new progress', async () => {
    fake.apps = [
      { id: 'demo-counter', version: 2, xp: 0, level: 1, played: false, lastPlayedAt: null },
    ];
    await render();
    expect(card()?.textContent).toContain('New!');

    await act(async () => card()?.click());
    await waitUntil(() => !!$('[data-testid="demo-counter"]'));
    expect($('[data-testid="where"]')?.textContent).toBe('/apps/demo-counter');

    await act(async () => button('Play a round').click());
    await settle();
    await act(async () => button('Done').click());
    await waitUntil(() => !!card());

    expect($('[data-testid="where"]')?.textContent).toBe('/');
    expect(card()?.textContent).toContain('Level 1');
    expect(card()?.textContent).toContain('30 XP');
    expect(card()?.textContent).not.toContain('New!');
  });
  it('ENH-0020: the daily goal card sits under the greeting, before the games, and counts up', async () => {
    fake.goalToday = 1;
    await render();
    await waitUntil(() => !!$('[data-testid="daily-goal-text"]'));
    const goal = $('[data-testid="daily-goal"]');
    const main = $('main.home');
    expect([...(main?.children ?? [])].map((el) => el.className)).toEqual([
      'page-top',
      'home__hero',
      'daily-goal',
      'games',
      'home__footer',
      // ENH-0057: "Tell us" at the very bottom.
      'report-bar',
    ]);
    expect(goal?.querySelector('h2')?.textContent).toBe("Today's goal: 3 rounds");
    expect($('[data-testid="daily-goal-text"]')?.textContent).toBe('1 of 3 rounds today');

    await act(async () => card()?.click());
    await waitUntil(() => !!$('[data-testid="demo-counter"]'));
    await act(async () => button('Play a round').click());
    await settle();
    await act(async () => button('Done').click());
    await waitUntil(() => !!$('[data-testid="daily-goal-text"]'));
    expect($('[data-testid="daily-goal-text"]')?.textContent).toBe('2 of 3 rounds today');
    expect(fake.calls.filter((c) => c === 'GET /api/me/daily-goal')).toHaveLength(2);
  });
});
