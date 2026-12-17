import type { APIRequestContext, Request, Route } from '@playwright/test';
import { test, expect, type Page } from './fixtures';
import { postJson } from './helpers/api';
import { loginViaApi, logout } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';
import { signInAsAdmin } from './helpers/seed';

/**
 * BUG-0044: a round whose save reached the server, but whose answer was lost, is stored once
 * when the kid presses "Try again". The game host sends an `Idempotency-Key` header and reuses
 * it for the resend, so the server answers the resend as a replay. QA's repro: the first results
 * request goes through to the server (`route.fetch()`), then the browser sees a connection reset.
 *
 * One game (Math) is enough here: the key is the host's job, so every game gets it the same way
 * (unit tests: src/client/pages/AppHost.test.tsx, src/worker/routes/apps.test.ts).
 *
 * Creates a kid and plays a round, so it skips on production.
 */

test.skip(isProductionTarget(), 'creates a kid and plays a round');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function getJson<T>(request: APIRequestContext, path: string): Promise<T> {
  const res = await request.get(path);
  expect(res.status(), `GET ${path}`).toBe(200);
  return (await res.json()) as T;
}

/** A fresh learner, signed in on `page`. */
async function newKid(page: Page, prefix: string) {
  const kid = { username: uniqueUsername(prefix), pin: '2468' };
  await signInAsAdmin(page);
  const created = await postJson(page.request, '/api/admin/users', {
    ...kid,
    role: 'learner',
    language: 'en',
  });
  expect(created.status(), 'create kid').toBe(201);
  await logout(page);
  await loginViaApi(page, kid);
}

/** The number that goes in the blank of "a op b = c" (same as math.spec.ts). */
function solve(problem: string): number {
  const [a, op, b, , c] = problem.replace('−', '-').split(' ');
  const n = (s: string | undefined) => Number(s);
  if (c === '?') return op === '+' ? n(a) + n(b) : n(a) - n(b);
  if (a === '?') return op === '+' ? n(c) - n(b) : n(c) + n(b);
  return op === '+' ? n(c) - n(a) : n(a) - n(c);
}

/** A full Math round, all right, with a real think per answer (so it earns XP). */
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
}

test.describe('saving a round when the answer is lost (BUG-0044)', () => {
  test.describe.configure({ timeout: 90_000 });

  test('"Try again" after a lost answer stores the round once', async ({ page, pageErrors }) => {
    await newKid(page, 'sr');
    const sent: Request[] = [];
    let firstAnswer: { xpAwarded: number; progress: { xp: number } } | undefined;
    await page.route('**/api/apps/math/results', async (route: Route) => {
      sent.push(route.request());
      if (sent.length === 1) {
        // The server saves the round; the answer never reaches the browser.
        const res = await route.fetch();
        expect(res.status()).toBe(200);
        firstAnswer = (await res.json()) as typeof firstAnswer;
        await route.abort('connectionreset');
        return;
      }
      await route.continue();
    });

    await page.goto('/apps/math');
    await playMathRound(page);
    await expect(page.getByRole('alert')).toBeVisible();
    expect(firstAnswer!.xpAwarded).toBeGreaterThan(0);

    await page.getByTestId('math').getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'You got 10 of 10' })).toBeVisible();
    // The normal result screen, with the XP of the first save.
    await expect(page.getByText(new RegExp(`^\\+${firstAnswer!.xpAwarded} XP`))).toBeVisible();

    // Same body, same key on the resend.
    expect(sent).toHaveLength(2);
    const key = sent[0]!.headers()['idempotency-key'];
    expect(key).toMatch(UUID);
    expect(sent[1]!.headers()['idempotency-key']).toBe(key);
    expect(sent[1]!.postData()).toBe(sent[0]!.postData());

    // Stored once: one round, XP once, reward XP once, daily goal 1 of 3.
    const progress = await getJson<{ progress: { xp: number; data: { rounds?: unknown } } }>(
      page.request,
      '/api/apps/math/progress',
    );
    expect(progress.progress.xp).toBe(firstAnswer!.progress.xp);
    const apps = await getJson<{ apps: { id: string; xp: number }[] }>(page.request, '/api/apps');
    expect(apps.apps.find((a) => a.id === 'math')?.xp).toBe(firstAnswer!.xpAwarded);
    const rewards = await getJson<{ rewards: { rewardXp: number } }>(
      page.request,
      '/api/me/rewards',
    );
    expect(rewards.rewards.rewardXp).toBe(Math.min(firstAnswer!.xpAwarded, 400));
    const goal = await getJson<{ dailyGoal: { today: number } }>(
      page.request,
      '/api/me/daily-goal',
    );
    expect(goal.dailyGoal.today).toBe(1);

    await page.getByRole('button', { name: 'Back to the start page' }).click();
    await expect(page.getByTestId('daily-goal-text')).toHaveText('1 of 3 rounds today');
    expect(pageErrors).toEqual([]);
  });

  test('the next round gets a new key and counts as its own round', async ({ page }) => {
    await newKid(page, 'sr2');
    const keys: (string | undefined)[] = [];
    await page.route('**/api/apps/math/results', (route: Route) => {
      keys.push(route.request().headers()['idempotency-key']);
      return route.continue();
    });
    await page.goto('/apps/math');
    await playMathRound(page);
    await expect(page.getByRole('heading', { level: 2, name: 'You got 10 of 10' })).toBeVisible();
    await page.getByRole('button', { name: /play again/i }).click();
    await playMathRound(page);
    await expect(page.getByRole('heading', { level: 2, name: 'You got 10 of 10' })).toBeVisible();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatch(UUID);
    expect(keys[1]).toMatch(UUID);
    expect(keys[1]).not.toBe(keys[0]);
    const goal = await getJson<{ dailyGoal: { today: number } }>(
      page.request,
      '/api/me/daily-goal',
    );
    expect(goal.dailyGoal.today).toBe(2);
  });
});
