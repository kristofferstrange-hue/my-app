import type { Request } from '@playwright/test';
import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { postJson } from './helpers/api';
import { loginViaApi, logout } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';
import { expectButtonsFit } from './helpers/layout';
import { signInAsAdmin } from './helpers/seed';
import { expectWholeWords } from './helpers/words';

/**
 * "Back to menu" in every game (ENH-0053). The game host shows one shared button above each
 * game's title. Before the first answer and on the result screen it goes straight to the menu.
 * Mid-round (and on the "could not save" screen) it asks "Leave this round?" first: "Keep
 * playing" (or Escape) keeps the round, "Yes, back to menu" leaves and sends nothing, so XP and
 * level stay as they were and the next visit starts a fresh round at question 1.
 *
 * Rounds are pinned: the page clock is fixed to SEED before the game opens (each game seeds its
 * round with Date.now()). Signs in fresh kids and plays rounds, so it skips on production.
 */

test.skip(isProductionTarget(), 'creates kids and plays rounds');

type Lang = 'en' | 'nb' | 'fr';

/** Seeds start on a real date, so nothing in the app sees 1970. */
const SEED = Date.UTC(2026, 11, 9, 9);

const NNBSP = ' '; // before ? and !, as French typography wants

/** "Question 3 of 10" in any language (the wording differs per game in nb). */
const questionNo = (n: number) => new RegExp(`(^|\\D)${n}\\D+10$`);

const TEXT = {
  en: {
    back: 'Back to menu',
    title: 'Leave this round?',
    text: 'If you go back now, your answers in this round will not be saved.',
    stay: 'Keep playing',
    confirm: 'Yes, back to menu',
  },
  nb: {
    back: 'Tilbake til menyen',
    title: 'Vil du avslutte runden?',
    text: 'Hvis du går tilbake nå, blir ikke svarene i denne runden lagret.',
    stay: 'Spill videre',
    confirm: 'Ja, tilbake til menyen',
  },
  fr: {
    back: 'Retour au menu',
    title: `Quitter cette manche${NNBSP}?`,
    text: 'Si tu retournes au menu maintenant, tes réponses de cette manche ne seront pas enregistrées.',
    stay: 'Continuer à jouer',
    confirm: 'Oui, retour au menu',
  },
} as const;

/** The four games: id and their class / test-id prefix. */
const GAMES = [
  { id: 'tell-time', p: 'tt' },
  { id: 'math', p: 'm' },
  { id: 'world-trip', p: 'wt' },
  { id: 'pattern-hunt', p: 'ph' },
] as const;
type Game = (typeof GAMES)[number];
/** Any game, Fraction bakery and Measuring lab included (ENH-0054 checks the error screen in all 6). */
type AnyGame = { readonly id: string; readonly p: string };
const ALL_GAMES: readonly AnyGame[] = [
  ...GAMES,
  { id: 'fraction-bakery', p: 'fb' },
  { id: 'measure-lab', p: 'ml' },
];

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

/** Every `POST /api/apps/<id>/results` the page sends. */
function watchResults(page: Page): Request[] {
  const sent: Request[] = [];
  page.on('request', (req) => {
    if (req.method() === 'POST' && /\/api\/apps\/[^/]+\/results$/.test(req.url())) sent.push(req);
  });
  return sent;
}

async function progressOf(page: Page, game: AnyGame) {
  const res = await page.request.get(`/api/apps/${game.id}/progress`);
  expect(res.status()).toBe(200);
  return ((await res.json()) as { progress: unknown }).progress;
}

/** Opens the game on the pinned round and waits for question 1. */
async function openGame(page: Page, game: AnyGame, lang: Lang = 'en') {
  await page.clock.setFixedTime(SEED);
  await page.goto(`/apps/${game.id}`);
  // ENH-0011: Tell the time opens on its mode picker; its own spec covers leaving from there.
  if (game.id === 'tell-time') await page.getByTestId('tt-mode-read-clock').click();
  await expect(page.getByTestId(`${game.p}-progress`)).toHaveText(questionNo(1));
  await expect(back(page, lang)).toBeVisible();
}

const back = (page: Page, lang: Lang = 'en') =>
  page.getByRole('button', { name: TEXT[lang].back, exact: true });
const dialog = (page: Page, lang: Lang = 'en') =>
  page.getByRole('dialog', { name: TEXT[lang].title });
const option = (page: Page, game: AnyGame) => page.locator(`.${game.p}-option`).first();
const next = (page: Page, game: AnyGame) => page.locator(`.${game.p}-next`);
const onMenu = (page: Page) => expect(page).toHaveURL((url) => url.pathname === '/');

/** Answers all 10 questions with the first option. */
async function playRound(page: Page, game: AnyGame) {
  for (let i = 1; i <= 10; i++) {
    await expect(page.getByTestId(`${game.p}-progress`)).toHaveText(questionNo(i));
    await option(page, game).click();
    await next(page, game).click();
  }
}

for (const game of GAMES) {
  test.describe(`Back to menu: ${game.id} (ENH-0053)`, () => {
    test('above the title in every phase; no question before the first answer', async ({
      page,
      pageErrors,
    }) => {
      await newKid(page, `bm${game.p}0`, 'en');
      const sent = watchResults(page);
      await openGame(page, game);
      // Between the page top and the game title.
      const order = await page.evaluate(() => {
        const doc = (
          globalThis as unknown as {
            document: { querySelectorAll(s: string): ArrayLike<{ tagName: string }> };
          }
        ).document;
        return Array.from(
          doc.querySelectorAll('main > .page-top, main > [data-testid="back-to-menu"], main > h1'),
        ).map((el) => el.tagName);
      });
      expect(order).toEqual(['DIV', 'BUTTON', 'H1']);
      await back(page).click();
      await onMenu(page);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(sent).toEqual([]);
      expect(pageErrors).toEqual([]);
    });

    test('mid-round: asks; Keep playing / Escape keep the round; Yes leaves and saves nothing', async ({
      page,
      pageErrors,
    }) => {
      await newKid(page, `bm${game.p}1`, 'en');
      const before = await progressOf(page, game);
      const sent = watchResults(page);
      await openGame(page, game);
      await option(page, game).click();
      await expect(next(page, game)).toBeVisible();

      await back(page).click();
      const d = dialog(page);
      await expect(d).toBeVisible();
      await expect(d).toHaveAccessibleDescription(TEXT.en.text);
      await expect(d.getByRole('button')).toHaveText([TEXT.en.stay, TEXT.en.confirm]);
      await expect(d.getByRole('button', { name: TEXT.en.stay })).toBeFocused();

      await d.getByRole('button', { name: TEXT.en.stay }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(back(page)).toBeFocused();
      // Same question, answer kept (options locked, "Next" still there).
      await expect(page.getByTestId(`${game.p}-progress`)).toHaveText(questionNo(1));
      await expect(next(page, game)).toBeVisible();
      await expect(option(page, game)).toBeDisabled();

      await back(page).click();
      await expect(dialog(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(back(page)).toBeFocused();
      await expect(next(page, game)).toBeVisible();

      await back(page).click();
      await dialog(page).getByRole('button', { name: TEXT.en.confirm }).click();
      await onMenu(page);
      expect(sent).toEqual([]);
      expect(await progressOf(page, game)).toEqual(before);

      // A fresh round starts at question 1, nothing picked.
      await openGame(page, game);
      await expect(next(page, game)).toHaveCount(0);
      await expect(option(page, game)).toBeEnabled();
      expect(pageErrors).toEqual([]);
    });

    test('result screen: straight to the menu, no question', async ({ page, pageErrors }) => {
      await newKid(page, `bm${game.p}2`, 'en');
      const sent = watchResults(page);
      await openGame(page, game);
      await playRound(page, game);
      await expect(
        page.getByRole('heading', { level: 2, name: /^You got \d+ of 10$/ }),
      ).toBeVisible();
      expect(sent).toHaveLength(1);
      await back(page).click();
      await onMenu(page);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(pageErrors).toEqual([]);
    });
  });
}

test.describe('Back to menu: "could not save" screen (ENH-0053)', () => {
  test('asks first: those answers are not saved yet', async ({ page }) => {
    const game = GAMES[1];
    await newKid(page, 'bmerr', 'en');
    await page.route('**/api/apps/math/results', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 'INTERNAL' } }),
      }),
    );
    await openGame(page, game);
    await playRound(page, game);
    await expect(page.getByRole('alert')).toBeVisible();
    await back(page).click();
    await expect(dialog(page)).toBeVisible();
    await dialog(page).getByRole('button', { name: TEXT.en.stay }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await back(page).click();
    await dialog(page).getByRole('button', { name: TEXT.en.confirm }).click();
    await onMenu(page);
  });
});

/**
 * ENH-0054: the "could not save" screen has ONE leave button, the host's "Back to menu" (it asks
 * first). The game's own "Back to the start page" is gone there; the result screen keeps it.
 */
for (const game of ALL_GAMES) {
  test.describe(`One leave button on "could not save": ${game.id} (ENH-0054)`, () => {
    test('only "Try again" + "Back to menu"; Keep playing keeps the answers; Try again saves', async ({
      page,
      pageErrors,
    }) => {
      await newKid(page, `bme${game.p}`, 'en');
      const before = await progressOf(page, game);
      const results = `**/api/apps/${game.id}/results`;
      let fail = true;
      await page.route(results, (route) =>
        fail
          ? route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({ error: { code: 'INTERNAL' } }),
            })
          : route.continue(),
      );
      const sent = watchResults(page);
      await openGame(page, game);
      await playRound(page, game);
      await expect(page.getByRole('alert')).toBeVisible();
      expect(sent).toHaveLength(1);
      // The game shows only "Try again"; the one way out is the host's button.
      await expect(page.getByTestId(game.id).getByRole('button')).toHaveText(['Try again']);
      await expect(page.getByRole('button', { name: 'Back to the start page' })).toHaveCount(0);
      await expect(back(page)).toBeVisible();

      await back(page).click();
      await expect(dialog(page)).toBeVisible();
      await dialog(page).getByRole('button', { name: TEXT.en.stay }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('alert')).toBeVisible();
      expect(await progressOf(page, game)).toEqual(before);

      // Server back: "Try again" sends the same answers and the round is saved.
      fail = false;
      await page.getByTestId(game.id).getByRole('button', { name: 'Try again' }).click();
      await expect(
        page.getByRole('heading', { level: 2, name: /^You got \d+ of 10$/ }),
      ).toBeVisible();
      expect(sent).toHaveLength(2);
      expect(sent[1]!.postData()).toBe(sent[0]!.postData());
      expect(await progressOf(page, game)).not.toEqual(before);

      // The result screen keeps both buttons, and its own leave button asks nothing.
      const home = page.getByRole('button', { name: 'Back to the start page' });
      await expect(home).toBeVisible();
      await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();
      await home.click();
      await onMenu(page);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(pageErrors).toEqual([]);
    });
  });
}

test.describe('Back to menu: keyboard, screen reader, motion (ENH-0053)', () => {
  test('Tab reaches it, Enter opens, focus stays in the dialog, Escape closes; axe is clean', async ({
    page,
  }) => {
    const game = GAMES[3];
    await newKid(page, 'bmkey', 'en');
    await openGame(page, game);
    await option(page, game).click();
    // The pinned round's first answer is wrong: focus is on the explanation (BUG-0022).
    await expect(page.getByTestId('game-why')).toBeFocused();

    let reached = false;
    for (let i = 0; i < 40 && !reached; i++) {
      await page.keyboard.press('Shift+Tab');
      reached = await back(page).evaluate(
        (el) =>
          (globalThis as unknown as { document: { activeElement: unknown } }).document
            .activeElement === el,
      );
    }
    expect(reached, '"Back to menu" is reachable with the keyboard').toBe(true);
    await page.keyboard.press('Enter');
    const d = dialog(page);
    await expect(d).toBeVisible();
    await expect(d.getByRole('button', { name: TEXT.en.stay })).toBeFocused();
    // Tab never leaves the dialog for the page behind it (it may visit the browser's own UI).
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Tab');
      const where = await page.evaluate(() => {
        const doc = (
          globalThis as unknown as {
            document: {
              activeElement: { closest(s: string): unknown; tagName: string } | null;
            };
          }
        ).document;
        const el = doc.activeElement;
        if (!el || el.tagName === 'BODY') return 'none';
        return el.closest('dialog') ? 'dialog' : 'page';
      });
      expect(where, `Tab ${i + 1}`).not.toBe('page');
    }
    await expectNoA11yViolations(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(back(page)).toBeFocused();
    // Space opens it too.
    await page.keyboard.press('Space');
    await expect(dialog(page)).toBeVisible();
  });

  test('prefers-reduced-motion: the dialog does not animate', async ({ page }) => {
    const game = GAMES[1];
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await newKid(page, 'bmmot', 'en');
    await openGame(page, game);
    await option(page, game).click();
    await back(page).click();
    await expect(dialog(page)).toBeVisible();
    const animations = await dialog(page).evaluate(
      (el) => (el as unknown as { getAnimations(): unknown[] }).getAnimations().length,
    );
    expect(animations).toBe(0);
  });
});

test.describe('Back to menu at 320 px / 200% text (ENH-0053)', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test.setTimeout(60_000);

  const LANG_OF: Record<Game['id'], Lang> = {
    'tell-time': 'nb',
    math: 'fr',
    'world-trip': 'en',
    'pattern-hunt': 'nb',
  };

  for (const game of GAMES) {
    const lang = LANG_OF[game.id];
    test(`${game.id} (${lang}): the button and the open dialog fit, whole words`, async ({
      page,
      pageErrors,
    }) => {
      await newKid(page, `bml${game.p}`, lang);
      await openGame(page, game, lang);
      await page.evaluate(() => {
        (
          globalThis as unknown as {
            document: { documentElement: { style: { fontSize: string } } };
          }
        ).document.documentElement.style.fontSize = '200%';
      });
      await expect(back(page, lang)).toBeVisible();
      await expectButtonsFit(page, `${game.id} back`, '[data-testid="back-to-menu"]', 320);
      await expectWholeWords(page, `${game.id} back`, '[data-testid="back-to-menu"]');

      await option(page, game).click();
      await back(page, lang).click();
      const d = dialog(page, lang);
      await expect(d).toBeVisible();
      await expect(d).toHaveAccessibleDescription(TEXT[lang].text);
      const box = (await d.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
      await expectButtonsFit(page, `${game.id} dialog`, '.game-leave__buttons .button', 320);
      await expectWholeWords(
        page,
        `${game.id} dialog`,
        '.game-leave__title, .game-leave__text, .game-leave__buttons .button',
      );
      expect(pageErrors).toEqual([]);
    });
  }
});

/**
 * ENH-0056: when "See my result" fails, the pressed button is gone. Focus goes to the game's
 * "Try again" (not back to <body>), with the usual :focus-visible ring for keyboard users, and
 * again after every new failure. Mouse or touch users get focus there too, without a ring.
 */
test.describe('"Could not save": focus on "Try again" (ENH-0056)', () => {
  test('offline save: focus on Try again after each failure; ring only by keyboard', async ({
    page,
    pageErrors,
  }) => {
    const game = ALL_GAMES[5]!; // Measuring lab, the newest game; unit tests cover all six
    await newKid(page, 'bmfoc', 'en');
    const before = await progressOf(page, game);
    await openGame(page, game);
    for (let i = 1; i <= 10; i++) {
      await expect(page.getByTestId(`${game.p}-progress`)).toHaveText(questionNo(i));
      await option(page, game).click();
      if (i < 10) await next(page, game).click();
    }
    const tryAgain = page.getByTestId(game.id).getByRole('button', { name: 'Try again' });
    const ring = () =>
      tryAgain.evaluate((el) => {
        const style = (
          globalThis as unknown as {
            getComputedStyle(e: unknown): { outlineStyle: string; outlineWidth: string };
          }
        ).getComputedStyle(el);
        return {
          visible: (el as unknown as { matches(s: string): boolean }).matches(':focus-visible'),
          outline: style.outlineStyle !== 'none' && style.outlineWidth !== '0px',
        };
      });

    // Offline. Mouse first: the last button ("See my result", or "Got it" after a wrong answer,
    // which also sends) and one retry. Focus lands on "Try again" without a ring.
    await page.context().setOffline(true);
    await next(page, game).click();
    await expect(page.getByRole('alert')).toHaveCount(1);
    await expect(page.getByRole('alert')).toHaveText("We couldn't save your result.");
    await expect(tryAgain).toBeFocused();
    expect((await ring()).visible).toBe(false);
    await tryAgain.click();
    await expect(page.getByRole('alert')).toHaveCount(1);
    await expect(tryAgain).toBeFocused();
    expect((await ring()).visible).toBe(false);

    // Keyboard: Enter fails again, and again; each time focus is back on "Try again", with the
    // :focus-visible ring.
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press('Enter');
      await expect(page.getByRole('alert')).toHaveCount(1);
      await expect(tryAgain).toBeFocused();
      expect(await ring()).toEqual({ visible: true, outline: true });
    }
    expect(await progressOf(page, game)).toEqual(before);

    // Back online: Enter saves the same round.
    await page.context().setOffline(false);
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('heading', { level: 2, name: /^You got \d+ of 10$/ }),
    ).toBeVisible();
    expect(await progressOf(page, game)).not.toEqual(before);
    expect(pageErrors).toEqual([]);
  });
});
