import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { postJson } from './helpers/api';
import { loginViaApi, logout, requireCredentials } from './helpers/auth';
import { isLocalTarget, uniqueUsername } from './helpers/env';
import { localD1, sqlText } from './helpers/local-d1';

/**
 * Reward track (ENH-0035): a kid seeded just below the first reward (240 of 250 reward XP)
 * plays a Math round, sees "New reward: Anchor sticker!" with Otto cheering on the result
 * screen, opens "My rewards" and still sees the anchor unlocked after a reload. Seeds the local
 * D1, so it runs on the local target only.
 */

test.skip(!isLocalTarget(), 'seeds reward XP in the local database');

/** The number that goes in the blank of "a op b = c" (same as math.spec.ts). */
function solve(problem: string): number {
  const [a, op, b, , c] = problem.replace('−', '-').split(' ');
  const n = (s: string | undefined) => Number(s);
  if (c === '?') return op === '+' ? n(a) + n(b) : n(a) - n(b);
  if (a === '?') return op === '+' ? n(c) - n(b) : n(c) + n(b);
  return op === '+' ? n(c) - n(a) : n(a) - n(c);
}

/** A full Math round, all right. Ends on the result screen. */
async function playMathRound(page: Page) {
  const options = page.getByRole('group', { name: 'Choose the answer' }).getByRole('button');
  for (let i = 0; i < 10; i++) {
    await expect(page.getByText(`Question ${i + 1} of 10`)).toBeVisible();
    const answer = solve((await page.getByTestId('m-problem').getAttribute('data-problem'))!);
    // A real think: answers under 300 ms earn no XP.
    await page.waitForTimeout(350);
    await options.filter({ hasText: new RegExp(`^${answer}$`) }).click();
    await page.getByRole('button', { name: i < 9 ? 'Next' : 'See my result' }).click();
  }
  await expect(page.getByRole('heading', { level: 2, name: 'You got 10 of 10' })).toBeVisible();
}

/** API login as the admin; waits while setup-redeem.spec.ts briefly has no admin. */
async function signInAsAdmin(page: Page) {
  const creds = requireCredentials('admin');
  for (let attempt = 0; attempt < 40; attempt++) {
    const res = await postJson(page.request, '/api/auth/login', creds);
    if (res.status() === 200) return;
    if (![401, 429].includes(res.status())) break;
    await page.waitForTimeout(1000);
  }
  await loginViaApi(page, creds);
}

test.describe('reward track (ENH-0035)', () => {
  test.setTimeout(90_000);

  let kid: { username: string; pin: string } | undefined;
  test.afterEach(() => {
    if (kid) localD1(`DELETE FROM users WHERE username = ${sqlText(kid.username)};`);
  });

  test('a round past a threshold shows "New reward", and it stays unlocked on My rewards', async ({
    page,
    pageErrors,
    cspViolations,
  }) => {
    kid = { username: uniqueUsername('rew'), pin: '2468' };
    await signInAsAdmin(page);
    const created = await postJson(page.request, '/api/admin/users', {
      ...kid,
      role: 'learner',
      language: 'en',
    });
    expect(created.status(), 'create kid').toBe(201);
    await logout(page);
    localD1(
      `INSERT INTO user_rewards (user_id, reward_xp, day, day_xp, updated_at) ` +
        `SELECT id, 240, '', 0, '2026-12-01T00:00:00.000Z' FROM users ` +
        `WHERE username = ${sqlText(kid.username)};`,
    );
    await loginViaApi(page, kid);

    // Home: the "My rewards" link; the page shows the anchor still locked.
    await page.goto('/');
    await page.getByRole('link', { name: 'My rewards' }).click();
    await expect(page).toHaveURL(/\/rewards$/);
    await expect(page.getByTestId('rewards-next')).toHaveText('240 / 250 XP to the next reward');
    const anchor = page.locator('[data-reward-id="anchor"]');
    await expect(anchor).toHaveAttribute('data-state', 'locked');
    await expect(anchor).toContainText('Unlocks at 250 XP');

    await page.goto('/apps/math');
    await playMathRound(page);
    const notice = page.getByTestId('reward-notice');
    await expect(notice).toContainText('New reward: Anchor sticker!');
    await expect(notice.getByRole('img', { name: 'Anchor sticker' })).toBeVisible();
    await expect(notice.locator('.mascot[data-mood="cheer"]')).toBeVisible();

    await notice.getByRole('link', { name: 'See my rewards' }).click();
    await expect(page).toHaveURL(/\/rewards$/);
    await page.reload();
    await expect(anchor).toHaveAttribute('data-state', 'unlocked');
    await expect(anchor).toContainText('Anchor sticker');
    await expect(anchor.getByRole('img', { name: 'Anchor sticker' })).toBeVisible();
    await expect(page.locator('[data-reward-id="shell"]')).toContainText('Unlocks at 600 XP');
    await expect(page.locator('.rewards__track > li')).toHaveCount(10);
    await expectNoA11yViolations(page);
    expect(pageErrors).toEqual([]);
    expect(cspViolations).toEqual([]);
  });
});
