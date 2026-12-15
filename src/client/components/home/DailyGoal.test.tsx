import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DailyGoalView } from '../../../shared/daily-goal';
import type { Locale } from '../../../shared/i18n/locales';
import { createI18n } from '../../i18n';
import { DailyGoal } from './DailyGoal';
import { DailyGoalNotice } from './DailyGoalNotice';

// ENH-0020: the home card and the host notice. No pressure: never "0 days", no clock.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const V = (today: number, metToday: boolean, daysInRow: number): DailyGoalView => ({
  goal: 3,
  today,
  metToday,
  daysInRow,
});

let container: HTMLDivElement;
let root: Root;
let answer: { status: number; body: unknown } | 'network';
let calls: string[];

beforeEach(() => {
  calls = [];
  answer = { status: 200, body: { dailyGoal: V(0, false, 0) } };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input));
      if (answer === 'network') throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify(answer.body), {
        status: answer.status,
        headers: { 'content-type': 'application/json' },
      });
    }),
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

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function renderCard(view: DailyGoalView | null, lng: Locale = 'en') {
  if (view) answer = { status: 200, body: { dailyGoal: view } };
  const i18n = createI18n({ lng, apps: [] });
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <DailyGoal />
      </I18nextProvider>,
    ),
  );
  await settle();
}

const card = () => container.querySelector('[data-testid="daily-goal"]');
const markers = () =>
  [...container.querySelectorAll('[data-testid="daily-goal-marker"]')].map(
    (m) => m.getAttribute('data-done') === 'true',
  );
const line = () => container.querySelector('[data-testid="daily-goal-text"]')?.textContent;
const days = () => container.querySelector('[data-testid="daily-goal-days"]');

describe('DailyGoal (home card)', () => {
  it('asks GET /api/me/daily-goal once', async () => {
    await renderCard(null);
    expect(calls).toEqual(['/api/me/daily-goal']);
  });

  it('no counted round today: title, "0 of 3 rounds today", 3 empty markers', async () => {
    await renderCard(V(0, false, 0));
    expect(card()?.querySelector('h2')?.textContent).toBe("Today's goal: 3 rounds");
    expect(card()?.getAttribute('aria-labelledby')).toBe('daily-goal-title');
    expect(line()).toBe('0 of 3 rounds today');
    expect(markers()).toEqual([false, false, false]);
    // The markers have no accessible name; the text says it.
    expect(card()?.querySelector('.daily-goal__markers')?.getAttribute('aria-hidden')).toBe('true');
    expect(days()).toBeNull();
  });

  it('2 of 3: two filled markers', async () => {
    await renderCard(V(2, false, 0));
    expect(line()).toBe('2 of 3 rounds today');
    expect(markers()).toEqual([true, true, false]);
  });

  it('goal met: "Today\'s goal reached! Well done!" and all 3 filled', async () => {
    await renderCard(V(3, true, 1));
    expect(line()).toBe("Today's goal reached! Well done!");
    expect(markers()).toEqual([true, true, true]);
    expect(card()?.getAttribute('data-met')).toBe('true');
    // 1 day is not "in a row" yet.
    expect(days()).toBeNull();
  });

  it('shows "N days in a row" from 2 days on, never 0 or 1', async () => {
    await renderCard(V(1, false, 4));
    expect(days()?.textContent).toBe('4 days in a row');
    expect(days()?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('never says the run was lost (a lapsed run is just not shown)', async () => {
    await renderCard(V(0, false, 0));
    expect(card()?.textContent).not.toMatch(/lost|0 days|streak/i);
  });

  it.each([
    ['nb', V(1, false, 2), 'Dagens mål: 3 runder', '1 av 3 runder i dag', '2 dager på rad'],
    [
      'fr',
      V(1, false, 5),
      'Objectif du jour : 3 parties',
      '1 partie sur 3 aujourd’hui',
      '5 jours de suite',
    ],
    ['fr', V(2, false, 0), 'Objectif du jour : 3 parties', '2 parties sur 3 aujourd’hui', null],
    ['fr', V(0, false, 0), 'Objectif du jour : 3 parties', '0 partie sur 3 aujourd’hui', null],
  ] as const)('%s: %j', async (lng, view, title, text, daysText) => {
    await renderCard(view, lng);
    expect(card()?.querySelector('h2')?.textContent).toBe(title);
    expect(line()).toBe(text);
    expect(days()?.textContent ?? null).toBe(daysText);
  });

  it('fr and nb: goal reached', async () => {
    await renderCard(V(3, true, 2), 'fr');
    expect(line()).toBe('Objectif du jour atteint ! Bravo !');
    act(() => root.unmount());
    root = createRoot(container);
    await renderCard(V(3, true, 2), 'nb');
    expect(line()).toBe('Dagens mål er nådd! Bra jobba!');
  });

  it('is left out quietly when the request fails', async () => {
    answer = { status: 500, body: { error: { code: 'INTERNAL' } } };
    await renderCard(null);
    expect(card()).toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('is left out quietly offline', async () => {
    answer = 'network';
    await renderCard(null);
    expect(card()).toBeNull();
  });
});

describe('DailyGoalNotice (host)', () => {
  async function renderNotice(view: DailyGoalView, lng: Locale = 'en') {
    const i18n = createI18n({ lng, apps: [] });
    act(() =>
      root.render(
        <I18nextProvider i18n={i18n}>
          <DailyGoalNotice view={view} />
        </I18nextProvider>,
      ),
    );
    await settle();
    return container.querySelector('[data-testid="daily-goal-notice"]');
  }

  it('first day: just "Today\'s goal reached!", as a status', async () => {
    const notice = await renderNotice(V(3, true, 1));
    expect(notice?.getAttribute('role')).toBe('status');
    expect(notice?.textContent).toBe("Today's goal reached!");
  });

  it('with a run: "Today\'s goal reached! 4 days in a row"', async () => {
    const notice = await renderNotice(V(3, true, 4));
    expect(notice?.textContent).toBe("Today's goal reached! 4 days in a row");
  });

  it.each([
    ['nb', 'Dagens mål er nådd! 3 dager på rad'],
    ['fr', 'Objectif du jour atteint ! 3 jours de suite'],
  ] as const)('%s', async (lng, text) => {
    expect((await renderNotice(V(3, true, 3), lng))?.textContent).toBe(text);
  });
});
