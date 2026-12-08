import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations, waitForAnimationsToFinish } from './helpers/a11y';
import { isLocalTarget } from './helpers/env';
import { deleteLearner, SEEDED_TIMEOUT_MS, seedLearner, type SeededLearner } from './helpers/seed';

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

test.describe('reward track (ENH-0035)', () => {
  // BUG-0014 / TASK-0047: seeding the local D1 takes 18-27 s in a loaded full run.
  test.describe.configure({ timeout: SEEDED_TIMEOUT_MS });

  let kid: SeededLearner | undefined;
  test.afterEach(() => deleteLearner(kid));

  test('a round past a threshold shows "New reward", and it stays unlocked on My rewards', async ({
    page,
    pageErrors,
    cspViolations,
  }) => {
    kid = await seedLearner(page, 'rew', { language: 'en', rewardXp: 240 });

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
    // 10 stickers and medals + 5 Otto outfits (ENH-0040).
    await expect(page.locator('.rewards__track > li')).toHaveCount(15);
    await expectNoA11yViolations(page);
    expect(pageErrors).toEqual([]);
    expect(cspViolations).toEqual([]);
  });

  test("today's reward XP fills: the kind message once, then a short line (ENH-0043)", async ({
    page,
    pageErrors,
  }, testInfo) => {
    // 350 of today's 400 reward XP used; 2000 in total, so no reward unlocks in these rounds.
    kid = await seedLearner(page, 'cap', { language: 'en', rewardXp: 2000, rewardTodayXp: 350 });
    await page.goto('/apps/math');
    await playMathRound(page);
    const capLine = page.getByTestId('reward-notice').locator('.reward-notice__capped');
    await expect(capLine).toHaveText(
      'You have collected all your reward XP for today! New rewards start again tomorrow. You can still play and level up.',
    );
    await expect(page.getByTestId('reward-notice')).not.toContainText('Come back tomorrow');
    await page.screenshot({ path: testInfo.outputPath('enh-0043-cap-full.png'), fullPage: true });

    await page.getByRole('button', { name: 'Play again' }).click();
    await playMathRound(page);
    await expect(capLine).toHaveText(
      'Reward XP is full for today. Game XP and levels still count.',
    );
    // BUG-0020: this round levels up; axe must not measure the level-up pop mid-fade.
    await waitForAnimationsToFinish(page);
    await expectNoA11yViolations(page);
    expect(pageErrors).toEqual([]);
  });
});
