import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { isLocalTarget } from './helpers/env';
import { expectButtonsFit } from './helpers/layout';
import { deleteLearner, SEEDED_TIMEOUT_MS, seedLearner, type SeededLearner } from './helpers/seed';
import { expectWholeWords } from './helpers/words';

/**
 * BUG-0041: the shared "New reward" notice on a game's result screen fits a 320 px and a 375 px
 * phone with 200% text in en, nb and fr (no sideways scroll, picture and words inside the card,
 * no word split), and looks as before on desktop at 100% text. A kid seeded 10 reward XP below
 * the shell sticker (600) plays a Math round; the round's questions come from a pinned page clock,
 * and the clock steps 2 s per answer so every answer is a real think that earns XP.
 */

test.skip(!isLocalTarget(), 'seeds reward XP in the local database');

/** Pinned page clock (the Math round is seeded with Date.now()). */
const SEED = Date.UTC(2026, 11, 15, 9, 0, 0);

const TITLE = {
  en: 'New reward: Seashell sticker!',
  nb: 'Ny premie: Skjell-klistremerke!',
  fr: 'Nouvelle récompense : Autocollant coquillage !',
} as const;

type BrowserDoc = {
  document: {
    documentElement: { scrollWidth: number; clientWidth: number; style: { fontSize: string } };
  };
};

/** The number that goes in the blank of "a op b = c" (same as math.spec.ts). */
function solve(problem: string): number {
  const [a, op, b, , c] = problem.replace('−', '-').split(' ');
  const n = (s: string | undefined) => Number(s);
  if (c === '?') return op === '+' ? n(a) + n(b) : n(a) - n(b);
  if (a === '?') return op === '+' ? n(c) - n(b) : n(c) + n(b);
  return op === '+' ? n(c) - n(a) : n(a) - n(c);
}

/** A full Math round, all right, with the pinned clock moved 2 s per answer. */
async function playMathRound(page: Page) {
  let now = SEED;
  for (let i = 0; i < 10; i++) {
    // "Question 3 of 10" in every language: the number before the total.
    await expect(page.getByTestId('m-progress')).toHaveText(new RegExp(`(^|\\D)${i + 1}\\D.*10`));
    const answer = solve((await page.getByTestId('m-problem').getAttribute('data-problem'))!);
    now += 2000;
    await page.clock.setFixedTime(now);
    await page
      .locator('.m-option')
      .filter({ hasText: new RegExp(`^${answer}$`) })
      .click();
    await page.locator('.m-next').click();
  }
  await expect(page.locator('.m-result__title')).toBeVisible();
}

async function setTextSize(page: Page, size: string) {
  await page.evaluate((s) => {
    (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = s;
  }, size);
}

/** The notice fits a `width` px screen: no sideways scroll, words whole, all parts inside the card. */
async function expectNoticeFits(page: Page, label: string, width: number) {
  const notice = page.getByTestId('reward-notice');
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const el = (globalThis as unknown as BrowserDoc).document.documentElement;
    return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
  });
  expect(scrollWidth, `${label}: sideways scroll`).toBeLessThanOrEqual(clientWidth);
  await expectWholeWords(page, `${label} notice`, '.reward-notice');
  await expectWholeWords(page, `${label} title`, '.reward-notice__title');
  const card = (await notice.boundingBox())!;
  expect(card.x, `${label}: card starts left of the screen`).toBeGreaterThanOrEqual(0);
  expect(card.x + card.width, `${label}: card ends right of the screen`).toBeLessThanOrEqual(width);
  for (const part of ['.reward-picture', '.mascot', '.reward-notice__title']) {
    const b = (await notice.locator(part).first().boundingBox())!;
    expect(b.x, `${label}: ${part} sticks out on the left`).toBeGreaterThanOrEqual(card.x - 0.5);
    expect(b.x + b.width, `${label}: ${part} sticks out on the right`).toBeLessThanOrEqual(
      card.x + card.width + 0.5,
    );
  }
  await expectButtonsFit(page, label, '.reward-notice__actions .button', width);
}

test.describe('"New reward" notice with large text (BUG-0041)', () => {
  test.describe.configure({ timeout: SEEDED_TIMEOUT_MS });
  test.use({ viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true });

  let kid: SeededLearner | undefined;
  test.afterEach(() => deleteLearner(kid));

  for (const language of ['en', 'nb', 'fr'] as const) {
    test(`${language}: fits at 320 and 375 px with 200% text, still closes`, async ({
      page,
      pageErrors,
    }, testInfo) => {
      // `seedLearner` types the language as 'nb' | 'en'; the admin API takes 'fr' as well.
      kid = await seedLearner(page, `rn${language}`, {
        language: language as 'nb',
        rewardXp: 590,
      });
      await page.clock.setFixedTime(SEED);
      await page.goto('/apps/math');
      await setTextSize(page, '200%');
      await playMathRound(page);

      const notice = page.getByTestId('reward-notice');
      await expect(notice).toHaveAttribute('role', 'status');
      await expect(notice.locator('.reward-notice__title')).toHaveText(TITLE[language]);
      await page.screenshot({
        path: testInfo.outputPath(`${language}-320-200.png`),
        fullPage: true,
      });
      await expectNoticeFits(page, `${language} 320/200`, 320);

      await page.setViewportSize({ width: 375, height: 700 });
      await expectNoticeFits(page, `${language} 375/200`, 375);

      await expectNoA11yViolations(page);
      // OK closes the notice.
      await notice.locator('button').click();
      await expect(notice).toHaveCount(0);
      expect(pageErrors).toEqual([]);
    });
  }
});

test.describe('"New reward" notice on desktop at 100% text (BUG-0041)', () => {
  test.describe.configure({ timeout: SEEDED_TIMEOUT_MS });
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });

  let kid: SeededLearner | undefined;
  test.afterEach(() => deleteLearner(kid));

  test('picture beside the title, title at its usual size', async ({
    page,
    pageErrors,
  }, testInfo) => {
    kid = await seedLearner(page, 'rndesk', { language: 'nb', rewardXp: 590 });
    await page.clock.setFixedTime(SEED);
    await page.goto('/apps/math');
    await playMathRound(page);
    const notice = page.getByTestId('reward-notice');
    const title = notice.locator('.reward-notice__title');
    await expect(title).toHaveText(TITLE.nb);
    const fontSize = await title.evaluate(
      (el) =>
        (
          globalThis as unknown as { getComputedStyle(e: unknown): { fontSize: string } }
        ).getComputedStyle(el).fontSize,
    );
    expect(fontSize, 'title size as before (1.375rem)').toBe('22px');
    const picture = (await notice.locator('.reward-picture').boundingBox())!;
    const text = (await title.boundingBox())!;
    expect(picture.x + picture.width, 'picture left of the title').toBeLessThanOrEqual(text.x);
    await notice.screenshot({ path: testInfo.outputPath('nb-desktop-100.png') });
    await expectNoticeFits(page, 'nb desktop 100%', 1280);
    expect(pageErrors).toEqual([]);
  });
});
