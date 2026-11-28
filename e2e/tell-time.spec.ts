import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { loginAsLearner } from './helpers/auth';
import { isProductionTarget } from './helpers/env';
import { timeInWords } from '../src/apps/tell-time/logic/wording';

/**
 * "Tell the time" (ENH-0010, sprint-1 prototype): home card -> a full round of 10 in nb ->
 * "Du fikk N av 10" -> back home. The app is a preview (`PREVIEW_APPS`): local and staging only.
 * Plays rounds (writes progress), so it skips on production.
 *
 * The questions are random, so the spec reads the time off the clock's hand angles
 * (`data-hour-angle` / `data-minute-angle`) and uses the app's own wording to find the answer.
 */

test.skip(isProductionTarget(), 'plays rounds (writes progress); the app is not on production');

const NB = {
  card: 'Lær klokka',
  clock: 'Analog klokke',
  options: 'Velg tiden',
  next: 'Neste',
  finish: 'Se resultatet',
  right: 'Riktig!',
  wrong: (time: string) => `Ikke helt. Riktig svar er: ${time}`,
  result: (n: number) => `Du fikk ${n} av 10`,
  home: 'Tilbake til startsiden',
};

/** Browser globals used inside page functions (the e2e tsconfig has no DOM lib). */
type BrowserDoc = {
  document: { documentElement: { scrollWidth: number; clientWidth: number } };
};

/** Switch the page to nb without storing it on the shared learner account (see home.spec.ts). */
async function showInNorwegian(page: Page) {
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH' ? route.abort() : route.fallback(),
  );
  await page.getByRole('button', { name: 'Norsk (bokmål)' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'nb');
}

/** The time on the clock, read from the hand angles. */
async function timeOnClock(page: Page): Promise<{ h: number; m: number }> {
  const clock = page.getByRole('img', { name: NB.clock });
  const hour = Number(await clock.getAttribute('data-hour-angle'));
  const minute = Number(await clock.getAttribute('data-minute-angle'));
  return { h: Math.floor(hour / 30) || 12, m: minute / 6 };
}

async function openGame(page: Page) {
  await page.goto('/');
  await showInNorwegian(page);
  await page.getByRole('link', { name: NB.card }).click();
  await expect(page).toHaveURL(/\/apps\/tell-time$/);
  await expect(page.getByRole('img', { name: NB.clock })).toBeVisible();
}

test.describe('tell the time (nb)', () => {
  test('plays a full round of 10 and returns home with progress', async ({ page, pageErrors }) => {
    await loginAsLearner(page);
    await openGame(page);
    const options = page.getByRole('group', { name: NB.options }).getByRole('button');

    for (let i = 0; i < 10; i++) {
      await expect(page.getByText(`Spørsmål ${i + 1} av 10`)).toBeVisible();
      await expect(options).toHaveCount(4);
      const right = timeInWords(await timeOnClock(page), 'nb');
      const texts = await options.allTextContents();
      expect(new Set(texts).size, 'four different times').toBe(4);
      expect(texts).toContain(right);

      const feedback = page.getByRole('status');
      if (i === 0) {
        // One wrong answer: red, with a cross and the right answer in words.
        const wrong = texts.find((t) => t !== right)!;
        await options.filter({ hasText: new RegExp(`^${wrong}$`) }).click();
        await expect(feedback).toHaveText(NB.wrong(right));
        await expect(options.filter({ hasText: new RegExp(`^${wrong}$`) })).toHaveAttribute(
          'data-state',
          'wrong',
        );
      } else {
        await options.filter({ hasText: new RegExp(`^${right}$`) }).click();
        await expect(feedback).toHaveText(NB.right);
      }
      await expect(options.filter({ hasText: new RegExp(`^${right}$`) })).toHaveAttribute(
        'data-state',
        'right',
      );
      const next = page.getByRole('button', { name: i < 9 ? NB.next : NB.finish });
      await expect(next).toBeFocused();
      // Keyboard: Next has focus, so Enter moves on.
      await page.keyboard.press('Enter');
    }

    await expect(page.getByRole('heading', { level: 2, name: NB.result(9) })).toBeVisible();
    await expect(page.getByText('+90 XP')).toBeVisible();
    await page.getByRole('button', { name: NB.home }).click();

    await expect(page).toHaveURL(/\/$/);
    const card = page.getByRole('link', { name: NB.card });
    await expect(card).toBeVisible();
    await expect(card).toContainText(/Nivå \d/);
    expect(pageErrors).toEqual([]);
  });
});

test.describe('tell the time on a 375 px phone', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  test('no horizontal scroll, big answer buttons, clock name hides the time, no axe issues', async ({
    page,
  }) => {
    await loginAsLearner(page);
    await openGame(page);

    const { scrollWidth, clientWidth } = await page.evaluate(() => {
      const el = (globalThis as unknown as BrowserDoc).document.documentElement;
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
    });
    expect(scrollWidth, 'page is wider than the screen').toBeLessThanOrEqual(clientWidth);

    const options = page.getByRole('group', { name: NB.options }).getByRole('button');
    await expect(options).toHaveCount(4);
    for (let i = 0; i < 4; i++) {
      const box = await options.nth(i).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
    }
    // The accessible name is only "Analog klokke": it never gives the answer away.
    const clock = page.getByRole('img', { name: NB.clock });
    await expect(clock).toHaveAccessibleName(NB.clock);
    await expectNoA11yViolations(page);

    // Answer by keyboard only: Tab to an option, Enter, then the feedback shows.
    await options.first().focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status')).not.toBeEmpty();
    await expectNoA11yViolations(page);
  });
});
