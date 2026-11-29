import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { postJson } from './helpers/api';
import { loginAsLearner, loginViaApi, logout, requireCredentials } from './helpers/auth';
import { isLocalTarget, isProductionTarget, uniqueUsername } from './helpers/env';
import { localD1, sqlText } from './helpers/local-d1';
import { timeInWords } from '../src/apps/tell-time/logic/wording';

/**
 * "Tell the time" (ENH-0010): home card -> a full round of 10 in nb -> "Du fikk N av 10" ->
 * back home. A wrong answer shows "Slik leser du klokka" with labelled hands and a "Skjønner!"
 * button (ENH-0013). A kid on level 4 levels up to 5 (ENH-0031).
 * Plays rounds (writes progress), so it skips on production.
 *
 * The questions are random, so the spec reads the time off the clock's hand angles
 * (`data-hour-angle` / `data-minute-angle`) and uses the app's own wording to find the answer.
 */

test.skip(isProductionTarget(), 'plays rounds (writes progress)');

const NB = {
  card: 'Lær klokka',
  clock: 'Analog klokke',
  options: 'Velg tiden',
  next: 'Neste',
  finish: 'Se resultatet',
  gotIt: 'Skjønner!',
  why: 'Slik leser du klokka',
  hourHand: 'Den korte viseren viser timen.',
  minuteHand: 'Den lange viseren viser minuttene.',
  handWords: { hour: 'time', minute: 'minutter' },
  right: 'Riktig!',
  wrong: (time: string) => `Ikke helt. Riktig svar er: ${time}`,
  result: (n: number) => `Du fikk ${n} av 10`,
  levelUp: (n: number) => `Nytt nivå! Du er nå på nivå ${n}.`,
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

      const status = page.getByRole('status');
      const feedback = page.getByTestId('tt-feedback');
      const why = status.getByTestId('tt-why');
      const clock = page.getByRole('img', { name: NB.clock });
      // Nothing gives the answer away before the kid picks.
      await expect(why).toHaveCount(0);
      await expect(clock).not.toHaveAttribute('data-highlight', 'true');
      if (i === 0) {
        // One wrong answer: red, with a cross and the right answer in words.
        const wrong = texts.find((t) => t !== right)!;
        await options.filter({ hasText: new RegExp(`^${wrong}$`) }).click();
        await expect(feedback).toHaveText(NB.wrong(right));
        await expect(options.filter({ hasText: new RegExp(`^${wrong}$`) })).toHaveAttribute(
          'data-state',
          'wrong',
        );
        // ENH-0013: "how to read it" in the polite live region, hands labelled on the clock.
        await expect(status).toHaveAttribute('aria-live', 'polite');
        await expect(why).toBeVisible();
        await expect(why).toContainText(NB.why);
        await expect(why).toContainText(NB.hourHand);
        await expect(why).toContainText(NB.minuteHand);
        // The rule ends with the right time in words ("... Vi sier fem på halv fire.").
        await expect(why.getByTestId('tt-why-rule')).toHaveText(new RegExp(` ${right}\\.$`));
        await expect(clock).toHaveAttribute('data-highlight', 'true');
        await expect(clock.locator('text', { hasText: NB.handWords.hour })).toHaveCount(1);
        await expect(clock.locator('text', { hasText: NB.handWords.minute })).toHaveCount(1);
        await expect(clock).toHaveAccessibleName(NB.clock);
        // It waits for the kid: no Next, only "Skjønner!".
        await expect(page.getByRole('button', { name: NB.next })).toHaveCount(0);
      } else {
        await options.filter({ hasText: new RegExp(`^${right}$`) }).click();
        await expect(feedback).toHaveText(NB.right);
        await expect(status).toHaveText(NB.right);
        await expect(why).toHaveCount(0);
      }
      await expect(options.filter({ hasText: new RegExp(`^${right}$`) })).toHaveAttribute(
        'data-state',
        'right',
      );
      let nextName = i < 9 ? NB.next : NB.finish;
      if (i === 0) nextName = NB.gotIt;
      const next = page.getByRole('button', { name: nextName });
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

    // Answer wrong by keyboard only: focus an option, Enter, then the explanation shows.
    const right = timeInWords(await timeOnClock(page), 'nb');
    const texts = await options.allTextContents();
    await options.nth(texts.findIndex((t) => t !== right)).focus();
    await page.keyboard.press('Enter');
    const why = page.getByRole('status').getByTestId('tt-why');
    await expect(why).toBeVisible();
    const gotIt = page.getByRole('button', { name: NB.gotIt });
    await expect(gotIt).toBeFocused();
    const box = await gotIt.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.width).toBeGreaterThanOrEqual(44);
    const after = await page.evaluate(() => {
      const el = (globalThis as unknown as BrowserDoc).document.documentElement;
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
    });
    expect(after.scrollWidth, 'explanation makes the page too wide').toBeLessThanOrEqual(
      after.clientWidth,
    );
    await expectNoA11yViolations(page);

    // Space works too (a real button); then the next question starts without the explanation.
    await page.keyboard.press('Space');
    await expect(page.getByText('Spørsmål 2 av 10')).toBeVisible();
    await expect(why).toHaveCount(0);
  });
});

/** Signs in as the admin. Retries while e2e/setup.spec.ts briefly removes it (BUG-0004). */
async function signInAsAdmin(page: Page): Promise<void> {
  const creds = requireCredentials('admin');
  for (let attempt = 0; attempt < 40; attempt++) {
    const res = await postJson(page.request, '/api/auth/login', creds);
    if (res.status() === 200) return;
    if (![401, 429].includes(res.status())) break;
    await page.waitForTimeout(1000);
  }
  throw new Error('admin sign-in failed');
}

test.describe('tell the time: level 4 to 5 (ENH-0031)', () => {
  test.skip(!isLocalTarget(), 'sets the level in the local database');
  test.describe.configure({ retries: 2 });

  // A fresh kid per test, so other specs playing rounds on the shared learner can't race it.
  const kid = { username: uniqueUsername('tt-lvl'), pin: '2468' };

  test.afterEach(() => {
    localD1(`DELETE FROM users WHERE username = ${sqlText(kid.username)};`);
  });

  test('a kid on level 4 plays every-5-minutes times, gets 10 right and reaches level 5', async ({
    page,
    pageErrors,
  }) => {
    await signInAsAdmin(page);
    const created = await postJson(page.request, '/api/admin/users', {
      ...kid,
      role: 'learner',
      language: 'nb',
    });
    expect(created.status(), 'create kid').toBe(201);
    await logout(page);
    localD1(
      `INSERT INTO app_progress (user_id, app_id, schema_version, xp, level, data, updated_at) ` +
        `SELECT id, 'tell-time', 1, 300, 4, ` +
        `'{"rounds":3,"best":9,"last":9,"lastPlayedAt":null}', '2026-11-28T00:00:00.000Z' ` +
        `FROM users WHERE username = ${sqlText(kid.username)};`,
    );
    await loginViaApi(page, kid);

    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'nb');
    const card = page.getByRole('link', { name: NB.card });
    await expect(card).toContainText('Nivå 4');
    await card.click();
    await expect(page.getByText('Nivå 4', { exact: true })).toBeVisible();

    const options = page.getByRole('group', { name: NB.options }).getByRole('button');
    const minutes = new Set<number>();
    for (let i = 0; i < 10; i++) {
      await expect(page.getByText(`Spørsmål ${i + 1} av 10`)).toBeVisible();
      const time = await timeOnClock(page);
      expect(time.m % 5, 'level 4 asks every 5 minutes').toBe(0);
      minutes.add(time.m);
      const right = timeInWords(time, 'nb');
      for (const text of await options.allTextContents()) {
        expect(text, 'level 4 options are 5-minute times').not.toMatch(/^(sju|åtte|ni) /);
      }
      await options.filter({ hasText: new RegExp(`^${right}$`) }).click();
      await page.getByRole('button', { name: i < 9 ? NB.next : NB.finish }).click();
    }
    // At least half the round practises the new 5-minute steps (not :00, :15, :30, :45).
    expect([...minutes].some((m) => m % 15 !== 0)).toBe(true);

    await expect(page.getByRole('heading', { level: 2, name: NB.result(10) })).toBeVisible();
    await expect(page.getByText(NB.levelUp(5))).toBeVisible();
    await page.getByRole('button', { name: NB.home }).click();
    await expect(page.getByRole('link', { name: NB.card })).toContainText('Nivå 5');

    // Level 5 asks any minute and is the top level.
    await page.getByRole('link', { name: NB.card }).click();
    await expect(page.getByText('Nivå 5', { exact: true })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});
