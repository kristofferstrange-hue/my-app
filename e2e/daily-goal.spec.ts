import type { Route } from '@playwright/test';
import { answerOf, makeRound, seededRng } from '../src/apps/math/logic/problems';
import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { postJson } from './helpers/api';
import { loginViaApi, logout } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';
import { expectButtonsFit } from './helpers/layout';
import { signInAsAdmin } from './helpers/seed';
import { expectWholeWords } from './helpers/words';

/**
 * Daily goal and days in a row (ENH-0020). One goal across all games: 3 rounds a day that earned
 * XP, counted by the server in the round's batch (Europe/Oslo day). Shown on the home page under
 * the greeting, and once, as a notice in the game host, on the round that reaches it.
 *
 * - The server's clock is never pinned here: day rollover and DST are unit tests
 *   (src/shared/daily-goal.test.ts, src/worker/routes/daily-goal.test.ts).
 * - Counting tests post real rounds through the API and play one real round in the UI.
 * - The 320 px / 200 % text checks pin the page clock (fixed-seed rounds) and answer the goal
 *   endpoint / round answer with a fixed view, so the longest texts ("12 days in a row") show.
 *
 * Creates kids and plays rounds, so it skips on production.
 */

test.skip(isProductionTarget(), 'creates kids and plays rounds');

type Lang = 'en' | 'nb' | 'fr';

/** Seeds start on a real date, so nothing in the app sees 1970. */
const SEED = Date.UTC(2026, 11, 9, 9);
const NNBSP = ' ';

const TEXT = {
  en: {
    title: "Today's goal: 3 rounds",
    progress: (n: number) => `${n} of 3 rounds today`,
    met: "Today's goal reached! Well done!",
    reached: "Today's goal reached!",
    days: (n: number) => `${n} days in a row`,
  },
  nb: {
    title: 'Dagens mål: 3 runder',
    progress: (n: number) => `${n} av 3 runder i dag`,
    met: 'Dagens mål er nådd! Bra jobba!',
    reached: 'Dagens mål er nådd!',
    days: (n: number) => `${n} dager på rad`,
  },
  fr: {
    title: 'Objectif du jour : 3 manches',
    progress: (n: number) => `${n} ${n < 2 ? 'manche' : 'manches'} sur 3 aujourd’hui`,
    met: `Objectif du jour atteint${NNBSP}! Bravo${NNBSP}!`,
    reached: `Objectif du jour atteint${NNBSP}!`,
    days: (n: number) => `${n} jours de suite`,
  },
} as const;

/** A fresh kid (admin API) whose account language is `language`, signed in on `page`. */
async function newKid(page: Page, prefix: string, language: Lang) {
  const kid = { username: uniqueUsername(prefix), pin: '2468' };
  await signInAsAdmin(page);
  const created = await postJson(page.request, '/api/admin/users', {
    ...kid,
    role: 'learner',
    language,
  });
  expect(created.status(), 'create kid').toBe(201);
  await logout(page);
  await loginViaApi(page, kid);
}

type RoundAnswer = {
  xpAwarded: number;
  dailyGoal?: {
    view: { goal: number; today: number; metToday: boolean; daysInRow: number };
    justMet: boolean;
  };
};

/** A level-1 Math round through the API: all right (XP) or all wrong (0 XP). */
async function apiRound(page: Page, right: boolean, seed: number): Promise<RoundAnswer> {
  const answers = makeRound(1, seededRng(seed)).map((q) => ({
    a: q.a,
    op: q.op,
    b: q.b,
    blank: q.blank,
    chosen: answerOf(q) + (right ? 0 : 1),
    ms: 2000,
  }));
  const res = await postJson(page.request, '/api/apps/math/results', { answers });
  expect(res.status(), await res.text()).toBe(200);
  return (await res.json()) as RoundAnswer;
}

const card = (page: Page) => page.getByTestId('daily-goal');
const cardText = (page: Page) => page.getByTestId('daily-goal-text');
const filled = (page: Page) =>
  card(page).locator('[data-testid="daily-goal-marker"][data-done="true"]');
const notice = (page: Page) => page.getByTestId('daily-goal-notice');

/** The number that goes in the blank of "a op b = c" (same as math.spec.ts). */
function solve(problem: string): number {
  const [a, op, b, , c] = problem.replace('−', '-').split(' ');
  const n = (s: string | undefined) => Number(s);
  if (c === '?') return op === '+' ? n(a) + n(b) : n(a) - n(b);
  if (a === '?') return op === '+' ? n(c) - n(b) : n(c) + n(b);
  return op === '+' ? n(c) - n(a) : n(a) - n(c);
}

/** A full Math round in the UI, all right, with a real think per answer (XP counts). */
async function playMathRound(page: Page) {
  const options = page.getByRole('group', { name: 'Choose the answer' }).getByRole('button');
  for (let i = 0; i < 10; i++) {
    await expect(page.getByText(`Question ${i + 1} of 10`)).toBeVisible();
    const answer = solve((await page.getByTestId('m-problem').getAttribute('data-problem'))!);
    // Answers under 300 ms earn no XP.
    await page.waitForTimeout(350);
    await options.filter({ hasText: new RegExp(`^${answer}$`) }).click();
    await page.getByRole('button', { name: i < 9 ? 'Next' : 'See my result' }).click();
  }
  await expect(page.getByRole('heading', { level: 2, name: 'You got 10 of 10' })).toBeVisible();
}

test.describe('daily goal (ENH-0020)', () => {
  test.describe.configure({ timeout: 90_000 });

  test('rounds with XP fill the goal on the home page; a 0 XP round does not count', async ({
    page,
    pageErrors,
    cspViolations,
  }) => {
    await newKid(page, 'dg', 'en');
    await page.goto('/');
    await expect(card(page).getByRole('heading', { level: 2 })).toHaveText(TEXT.en.title);
    await expect(cardText(page)).toHaveText(TEXT.en.progress(0));
    await expect(card(page).locator('[data-testid="daily-goal-marker"]')).toHaveCount(3);
    await expect(filled(page)).toHaveCount(0);
    // Under the greeting, before the game list.
    const order = await page.evaluate(() => {
      const doc = (
        globalThis as unknown as {
          document: { querySelector(s: string): { children: ArrayLike<{ className: string }> } };
        }
      ).document;
      return Array.from(doc.querySelector('main.home').children).map((el) => el.className);
    });
    expect(order.indexOf('daily-goal')).toBe(order.indexOf('home__hero') + 1);
    expect(order.indexOf('games')).toBe(order.indexOf('daily-goal') + 1);
    // Never "0 days in a row".
    await expect(page.getByTestId('daily-goal-days')).toHaveCount(0);

    const zero = await apiRound(page, false, 101);
    expect(zero.xpAwarded).toBe(0);
    expect(zero.dailyGoal).toBeUndefined();
    const first = await apiRound(page, true, 102);
    expect(first.dailyGoal).toEqual({
      view: { goal: 3, today: 1, metToday: false, daysInRow: 0 },
      justMet: false,
    });
    await page.goto('/');
    await expect(cardText(page)).toHaveText(TEXT.en.progress(1));
    await expect(filled(page)).toHaveCount(1);

    expect((await apiRound(page, true, 103)).dailyGoal?.justMet).toBe(false);
    const third = await apiRound(page, true, 104);
    expect(third.dailyGoal).toEqual({
      view: { goal: 3, today: 3, metToday: true, daysInRow: 1 },
      justMet: true,
    });
    const fourth = await apiRound(page, true, 105);
    expect(fourth.dailyGoal?.justMet).toBe(false);

    await page.goto('/');
    await expect(cardText(page)).toHaveText(TEXT.en.met);
    await expect(filled(page)).toHaveCount(3);
    await expect(page.getByTestId('daily-goal-days')).toHaveCount(0);
    await expectNoA11yViolations(page);
    expect(pageErrors).toEqual([]);
    expect(cspViolations).toEqual([]);
  });

  test('the round that reaches the goal shows the notice once in the game', async ({
    page,
    pageErrors,
  }) => {
    await newKid(page, 'dgn', 'en');
    await apiRound(page, true, 201);
    await apiRound(page, true, 202);

    await page.goto('/apps/math');
    await playMathRound(page);
    await expect(notice(page)).toHaveText(TEXT.en.reached);
    await expect(notice(page)).toHaveAttribute('role', 'status');

    // The next round: no new notice.
    await page.getByRole('button', { name: /play again/i }).click();
    await playMathRound(page);
    await expect(notice(page)).toHaveCount(0);

    await page.getByRole('button', { name: 'Back to menu', exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/');
    await expect(cardText(page)).toHaveText(TEXT.en.met);
    await expect(filled(page)).toHaveCount(3);
    expect(pageErrors).toEqual([]);
  });
});

/** Sets the root font size (200% = large text), as layout.spec.ts does. */
async function setTextSize(page: Page, size: string) {
  await page.evaluate((s) => {
    (
      globalThis as unknown as { document: { documentElement: { style: { fontSize: string } } } }
    ).document.documentElement.style.fontSize = s;
  }, size);
}

const VIEWS = {
  progress: { goal: 3, today: 2, metToday: false, daysInRow: 12 },
  met: { goal: 3, today: 3, metToday: true, daysInRow: 12 },
} as const;

const WORDS = '.daily-goal__title, .daily-goal p, .daily-goal-notice__text';

async function expectInside(page: Page, label: string, selector: string, width: number) {
  const box = (await page.locator(selector).boundingBox())!;
  expect(box, `${label}: ${selector} has no box`).not.toBeNull();
  expect(box.x, `${label}: starts on screen`).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, `${label}: ends on screen`).toBeLessThanOrEqual(width);
}

for (const lang of ['en', 'nb', 'fr'] as const) {
  test.describe(`daily goal at 320 px / 200 % text (${lang}, ENH-0020)`, () => {
    test.describe.configure({ timeout: 90_000 });

    test('home card: progress and goal reached, with days in a row', async ({
      page,
      pageErrors,
    }) => {
      await newKid(page, `dgl${lang}`, lang);
      await page.clock.setFixedTime(SEED);
      let view: (typeof VIEWS)[keyof typeof VIEWS] = VIEWS.progress;
      await page.route('**/api/me/daily-goal', (route: Route) =>
        route.fulfill({ json: { dailyGoal: view } }),
      );
      await page.setViewportSize({ width: 320, height: 800 });
      for (const state of ['progress', 'met'] as const) {
        view = VIEWS[state];
        await page.goto('/');
        await setTextSize(page, '200%');
        const label = `home card ${state} (${lang}, 320 px, 200%)`;
        await expect(cardText(page)).toHaveText(
          state === 'met' ? TEXT[lang].met : TEXT[lang].progress(2),
        );
        await expect(page.getByTestId('daily-goal-days')).toHaveText(TEXT[lang].days(12));
        await expect(card(page).getByRole('heading', { level: 2 })).toHaveText(TEXT[lang].title);
        await expectInside(page, label, '[data-testid="daily-goal"]', 320);
        await expectWholeWords(page, label, WORDS);
        // The card pushes the buttons down but never squeezes them.
        await expectButtonsFit(page, label, '.home__rewards-link, .home__footer .button', 320);
      }
      expect(pageErrors).toEqual([]);
    });

    test('host notice after the round that reaches the goal', async ({ page, pageErrors }) => {
      await newKid(page, `dgh${lang}`, lang);
      // Fixed-seed round; the answer is given the goal news with the longest text.
      await page.clock.setFixedTime(SEED);
      await page.route('**/api/apps/math/results', async (route: Route) => {
        const res = await route.fetch();
        const body = (await res.json()) as Record<string, unknown>;
        await route.fulfill({
          response: res,
          json: { ...body, dailyGoal: { view: VIEWS.met, justMet: true } },
        });
      });
      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto('/apps/math');
      await expect(page.getByTestId('m-progress')).toHaveText(/(^|\D)1\D+10$/);
      for (let i = 1; i <= 10; i++) {
        await expect(page.getByTestId('m-progress')).toHaveText(new RegExp(`(^|\\D)${i}\\D+10$`));
        await page.locator('.m-option').first().click();
        await page.locator('.m-next').click();
      }
      await expect(notice(page)).toHaveText(`${TEXT[lang].reached} ${TEXT[lang].days(12)}`);
      await setTextSize(page, '200%');
      const label = `host notice (${lang}, 320 px, 200%)`;
      await expectInside(page, label, '[data-testid="daily-goal-notice"]', 320);
      await expectWholeWords(page, label, WORDS);
      await expectButtonsFit(page, label, '[data-testid="back-to-menu"], .m-result .m-button', 320);
      expect(pageErrors).toEqual([]);
    });
  });
}
