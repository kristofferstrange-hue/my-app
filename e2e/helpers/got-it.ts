import type { Locator } from '@playwright/test';
import { test, expect, type Page } from '../fixtures';
import { postJson } from './api';
import { loginViaApi, logout } from './auth';
import { isProductionTarget, uniqueUsername } from './env';
import { expectButtonsFit } from './layout';
import { signInAsAdmin } from './seed';
import { expectWholeWords } from './words';

/**
 * BUG-0022, BUG-0030: "Got it" after a wrong answer, the same checks in every game.
 *
 * "Got it" is no longer sticky: it sits in the page flow right after the explanation, and covers
 * nothing (feedback, Otto, the explanation, the answers). Focus goes to the explanation region;
 * the next Tab stop is "Got it". At 320 px / 200% text its label is whole words, also behind the
 * open "Leave this round?" dialog. At 375 x 667 the top of the game's picture and the start of
 * the explanation are on screen together (BUG-0012).
 *
 * Rounds are pinned (page clock fixed to SEED before the game opens). The kid answers with the
 * first answer button until one is wrong. Call `describeGotIt(game)` from the game's own spec.
 */

type Lang = 'en' | 'nb' | 'fr';
type Box = { x: number; y: number; width: number; height: number };

export interface GotItGame {
  /** App id, also the game section's test id. */
  id: string;
  /** Name in the test titles, when one game has two modes. Default: `id`. */
  name?: string;
  /** Class / test-id prefix ('m', 'tt', ...). */
  p: string;
  /** The game's picture (clock, pizza, pattern, flag/question, sum), kept in view (BUG-0012). */
  picture: string;
  /** Answer buttons. Default `.${p}-option`. */
  options?: string;
  /** Steps after opening the game, before question 1 (Tell the time: the mode picker). */
  start?: (page: Page) => Promise<void>;
}

/** Seeds start on a real date, so nothing in the app sees 1970. */
const SEED = Date.UTC(2026, 11, 16, 9);

const GOT_IT: Record<Lang, string> = { en: 'Got it', nb: 'Skjønner!', fr: 'J’ai compris' };

/** A fresh kid (admin API) whose account language is `language`, signed in on `page`. */
async function newKid(page: Page, prefix: string, language: Lang) {
  const kid = { username: uniqueUsername(prefix), pin: '2468' };
  await signInAsAdmin(page);
  const created = await postJson(page.request, '/api/admin/users', {
    ...kid,
    role: 'learner',
    language,
  });
  expect(created.status()).toBe(201);
  await logout(page);
  await loginViaApi(page, kid);
}

async function largeText(page: Page) {
  await page.evaluate(() => {
    (
      globalThis as unknown as { document: { documentElement: { style: { fontSize: string } } } }
    ).document.documentElement.style.fontSize = '200%';
  });
}

/** Opens the pinned round and answers with the first button until an answer is wrong. */
async function playToFirstWrong(page: Page, game: GotItGame, large: boolean) {
  await page.clock.setFixedTime(SEED);
  await page.goto(`/apps/${game.id}`);
  if (game.start) await game.start(page);
  await expect(page.getByTestId(`${game.p}-progress`)).toBeVisible();
  if (large) await largeText(page);
  const options = page.locator(game.options ?? `.${game.p}-option`);
  const next = page.locator(`.${game.p}-next`);
  for (let i = 0; i < 10; i++) {
    await expect(options.first()).toBeEnabled();
    await options.first().click();
    await expect(next).toBeVisible();
    if ((await page.getByTestId('game-why').count()) > 0) return;
    await next.click();
  }
  throw new Error(`${game.id}: no wrong answer with the first button in this pinned round`);
}

const overlaps = (a: Box, b: Box) =>
  a.x + a.width > b.x + 0.5 &&
  b.x + b.width > a.x + 0.5 &&
  a.y + a.height > b.y + 0.5 &&
  b.y + b.height > a.y + 0.5;

/** "Got it" is in the flow after the explanation and covers no text and no answer. */
async function expectGotItClear(page: Page, game: GotItGame, what: string) {
  const gotIt = page.locator(`.${game.p}-next`);
  await expect(gotIt).toHaveCSS('position', 'static');
  const g = (await gotIt.boundingBox())!;
  const why = (await page.getByTestId('game-why').boundingBox())!;
  expect(g.y, `${what}: "Got it" starts below the explanation`).toBeGreaterThanOrEqual(
    why.y + why.height - 0.5,
  );
  const covered = [
    `[data-testid="${game.p}-feedback"]`,
    '[data-testid="game-mascot"]',
    '[data-testid="game-why"]',
    game.options ?? `.${game.p}-option`,
  ];
  for (const sel of covered) {
    const all = page.locator(sel);
    const n = await all.count();
    expect(n, `${what}: "${sel}" on the page`).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      const b = (await all.nth(i).boundingBox())!;
      expect(overlaps(g, b), `${what}: "Got it" covers ${sel} ${i + 1}`).toBe(false);
    }
  }
}

/**
 * After a wrong answer: focus is on the explanation (not scrolled to the bottom), and the next Tab
 * stop is "Got it". Leaves focus on "Got it".
 */
export async function expectExplanationThenGotIt(page: Page, gotIt: Locator) {
  await expect(page.getByTestId('game-why')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(gotIt).toBeFocused();
}

export function describeGotIt(game: GotItGame) {
  test.describe(`${game.name ?? game.id}: "Got it" in the page flow (BUG-0022, BUG-0030)`, () => {
    test.skip(isProductionTarget(), 'creates kids and plays rounds');

    test.describe('320 x 700, 200% text', () => {
      test.use({ viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true });
      test.setTimeout(90_000);

      for (const lang of ['en', 'nb', 'fr'] as const) {
        test(`${lang}: covers nothing, whole words, fits; focus on the explanation, Tab = Got it`, async ({
          page,
          pageErrors,
        }, testInfo) => {
          const what = `${game.name ?? game.id} ${lang} 320/200`;
          await newKid(page, `gi${game.p}${lang}`, lang);
          await playToFirstWrong(page, game, true);
          const gotIt = page.locator(`.${game.p}-next`);
          await expect(gotIt).toHaveText(GOT_IT[lang]);
          await expectGotItClear(page, game, what);
          await expectButtonsFit(page, what, `.${game.p}-next`, 320);
          await expectWholeWords(page, what, `.${game.p}-next`);

          await expect(page.getByTestId('game-why')).toBeFocused();
          await page.keyboard.press('Tab');
          await expect(gotIt).toBeFocused();

          // Behind the open "Leave this round?" dialog the label stays whole too (BUG-0030).
          await page.getByTestId('back-to-menu').click();
          await expect(page.getByRole('dialog')).toBeVisible();
          await expectWholeWords(page, `${what} behind the dialog`, `.${game.p}-next`);
          await page.keyboard.press('Escape');
          await expect(page.getByRole('dialog')).toHaveCount(0);
          await gotIt.scrollIntoViewIfNeeded();
          await page.screenshot({
            path: testInfo.outputPath(`bug-0022-${game.name ?? game.id}-${lang}.png`),
            fullPage: true,
          });
          expect(pageErrors).toEqual([]);
        });
      }
    });

    test.describe('375 x 667, 100% text', () => {
      test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

      test('the picture top and the start of the explanation are in view (BUG-0012)', async ({
        page,
        pageErrors,
      }) => {
        await newKid(page, `gv${game.p}`, 'en');
        await playToFirstWrong(page, game, false);
        // Let a smooth scroll (if any) settle before measuring.
        await page.waitForTimeout(300);
        const pic = (await page.locator(game.picture).first().boundingBox())!;
        const why = (await page.getByTestId('game-why').boundingBox())!;
        expect(pic.y, 'picture top not above the screen').toBeGreaterThanOrEqual(-1);
        expect(pic.y, 'picture top on screen').toBeLessThan(667);
        expect(why.y, 'explanation starts on screen').toBeLessThan(667);
        await expect(page.getByTestId('game-why')).toBeFocused();
        await expectGotItClear(page, game, `${game.name ?? game.id} 375`);
        await page.keyboard.press('Tab');
        await expect(page.locator(`.${game.p}-next`)).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.getByTestId('game-why')).toHaveCount(0);
        expect(pageErrors).toEqual([]);
      });
    });
  });
}
