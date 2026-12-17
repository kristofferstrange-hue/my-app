import { readFileSync } from 'node:fs';
import type { Locator } from '@playwright/test';
import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { LABELS, loginViaApi, logout, requireCredentials } from './helpers/auth';
import { isLocalTarget, isProductionTarget, uniqueUsername } from './helpers/env';
import { postJson } from './helpers/api';
import { deleteLearner, signInAsAdmin } from './helpers/seed';
import { expectWholeWords } from './helpers/words';

/**
 * Otto the mascot (ENH-0022, ENH-0028): he waves on the sign-in page, switches to his kind
 * "help" mood after a wrong PIN and greets the kid by name on the home page. The picture is
 * decorative (the line next to him is normal text), an inline SVG (no requests, CSP green), and
 * it stays still with reduced motion and out of the way with 200% text on a 375 px phone.
 */

const TEXT = {
  en: {
    login: 'Ahoy! Sign in to set sail.',
    home: (name: string) => `Ahoy, ${name}!`,
    wrong: 'Wrong username or PIN. Try again.',
  },
  nb: {
    login: 'Ohoi! Logg inn og sett seil.',
    home: (name: string) => `Ohoi, ${name}!`,
    wrong: 'Feil brukernavn eller PIN-kode. Prøv igjen.',
  },
};

/** Browser globals used inside page functions (the e2e tsconfig has no DOM lib). */
type BrowserDoc = {
  document: {
    documentElement: { scrollWidth: number; clientWidth: number; style: { fontSize: string } };
  };
};

const otto = (page: Page) => page.locator('[data-testid="mascot-greeting"] svg');
const ottoLine = (page: Page) => page.locator('[data-testid="mascot-greeting"] p');

async function box(locator: Locator) {
  const b = await locator.boundingBox();
  expect(b, 'element is not visible').not.toBeNull();
  return b!;
}

type Box = { x: number; y: number; width: number; height: number };
function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

for (const [lang, locale] of [
  ['en', 'en-US'],
  ['nb', 'nb-NO'],
] as const) {
  test.describe(`Otto (${lang})`, () => {
    test.use({ locale });

    test('waves on the sign-in page with his line as normal text', async ({ gotoApp, page }) => {
      await gotoApp('/login');
      await expect(ottoLine(page)).toHaveText(TEXT[lang].login);
      await expect(otto(page)).toHaveAttribute('data-mood', 'wave');
      await expect(otto(page)).toHaveAttribute('aria-hidden', 'true');
      // No new requests: the picture is inline, no <img> or external SVG.
      await expect(page.locator('main img')).toHaveCount(0);
    });

    test('a wrong PIN switches Otto to "help"; the error text is unchanged', async ({
      gotoApp,
      page,
    }) => {
      await gotoApp('/login');
      // A user that does not exist: no lockout on the shared seed accounts.
      await page.getByLabel(LABELS.username).fill(uniqueUsername('otto'));
      await page.getByLabel(LABELS.pin).fill('9999');
      await page.getByRole('button', { name: LABELS.signIn }).click();
      await expect(page.getByRole('alert')).toHaveText(TEXT[lang].wrong);
      await expect(otto(page)).toHaveAttribute('data-mood', 'help');
      await expectNoA11yViolations(page);
    });

    test('greets me by my username on the home page, above the games', async ({
      gotoApp,
      page,
    }) => {
      test.skip(isProductionTarget(), 'signs in (writes a session)');
      const creds = requireCredentials('learner');
      await loginViaApi(page, creds);
      await gotoApp('/');
      // Switch the page language without storing it on the shared learner (as home.spec.ts).
      await page.route('**/api/me', (route) =>
        route.request().method() === 'PATCH' ? route.abort() : route.fallback(),
      );
      await page
        .getByRole('button', { name: lang === 'en' ? 'English' : 'Norsk (bokmål)' })
        .click();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(ottoLine(page)).toHaveText(TEXT[lang].home(creds.username));
      await expect(otto(page)).toHaveAttribute('aria-hidden', 'true');
      // ENH-0020: the daily goal card has its own h2 above the games; aim at the games title.
      const games = await box(page.locator('#games-title'));
      expect((await box(ottoLine(page))).y).toBeLessThan(games.y);
      await expectNoA11yViolations(page);
    });
  });
}

test.describe('Otto with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('there is no wave animation, just the pose', async ({ gotoApp, page }) => {
    await gotoApp('/login');
    await expect(otto(page)).toHaveAttribute('data-mood', 'wave');
    await expect(otto(page)).not.toHaveClass(/mascot--animate/);
    const running = await otto(page).evaluate(
      (el) =>
        (el as unknown as { getAnimations(o: object): unknown[] }).getAnimations({ subtree: true })
          .length,
    );
    expect(running).toBe(0);
  });
});

test.describe('Otto with 200% text on a 375 px phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  async function bigText(page: Page) {
    await page.evaluate(() => {
      (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
    });
  }

  /** Otto and his line stay on screen and do not cover any of `others`. */
  async function expectOutOfTheWay(page: Page, others: Locator[]) {
    const clientWidth = await page.evaluate(
      () => (globalThis as unknown as BrowserDoc).document.documentElement.clientWidth,
    );
    for (const part of [otto(page), ottoLine(page)]) {
      const b = await box(part);
      expect(b.x, 'Otto goes off the left edge').toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, 'Otto goes off the right edge').toBeLessThanOrEqual(clientWidth + 0.5);
      for (const other of others) {
        expect(overlaps(b, await box(other)), 'Otto overlaps another part of the page').toBe(false);
      }
    }
  }

  test('sign-in page: no overlap with the heading, the language buttons or the form', async ({
    gotoApp,
    page,
  }) => {
    await gotoApp('/login');
    await bigText(page);
    await expectOutOfTheWay(page, [
      page.getByRole('heading', { level: 1 }),
      page.getByRole('group').first(),
      page.locator('form'),
    ]);
  });

  test('home page: no overlap with the heading, the language buttons or the games', async ({
    gotoApp,
    page,
  }) => {
    test.skip(isProductionTarget(), 'signs in (writes a session)');
    await loginViaApi(page, requireCredentials('learner'));
    await gotoApp('/');
    await expect(ottoLine(page)).toBeVisible();
    await bigText(page);
    await expectOutOfTheWay(page, [
      page.getByRole('heading', { level: 1 }),
      page.getByRole('group').first(),
      page.getByTestId('daily-goal'),
      page.locator('#games-title'),
    ]);
  });
});

/**
 * BUG-0017: Otto's line in a game (the shared GameMascot) keeps whole words at 320 px with 200%
 * text in every game and language. When the row is too narrow for Otto and a readable line side
 * by side, the line moves under Otto instead of breaking every few letters. Fixed seed (the
 * games seed their round with Date.now()); the first answer shows Otto's real line, then each of
 * his shared lines is put in the same bubble, as the games use them with their own wording.
 */
const GAMES = [
  { id: 'math', option: '.m-option' },
  { id: 'pattern-hunt', option: '.ph-option' },
  { id: 'world-trip', option: '.wt-option' },
  { id: 'fraction-bakery', option: '.fb-option' },
  { id: 'measure-lab', option: '.ml-option' },
  { id: 'tell-time', option: '.tt-option', mode: 'tt-mode-read-clock' },
] as const;

type MascotGameLines = {
  game: {
    right: Record<string, string>;
    wrong: Record<string, string>;
    roundCheer: string;
    roundHelp: string;
  };
};

/** Every in-game line of Otto in `lang` (right and wrong answers, and the round lines). */
function gameLines(lang: 'en' | 'nb' | 'fr'): string[] {
  const url = new URL(`../src/client/i18n/${lang}/mascot.json`, import.meta.url);
  const { right, wrong, roundCheer, roundHelp } = (
    JSON.parse(readFileSync(url, 'utf8')) as MascotGameLines
  ).game;
  return [...Object.values(right), ...Object.values(wrong), roundCheer, roundHelp];
}

test.describe("Otto's line in every game at 320 px with 200% text (BUG-0017)", () => {
  test.skip(!isLocalTarget(), 'creates a kid');
  test.describe.configure({ timeout: 120_000 });
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });

  let kid: { username: string } | undefined;
  test.afterEach(() => {
    deleteLearner(kid);
    kid = undefined;
  });

  for (const lang of ['en', 'nb', 'fr'] as const) {
    test(`${lang}: whole words, inside the screen, Otto clear of his line`, async ({
      page,
      pageErrors,
    }) => {
      kid = { username: uniqueUsername(`otto-${lang}`) };
      const pin = '2468';
      await signInAsAdmin(page);
      const created = await postJson(page.request, '/api/admin/users', {
        username: kid.username,
        pin,
        role: 'learner',
        language: lang,
      });
      expect(created.status()).toBe(201);
      await logout(page);
      await loginViaApi(page, { username: kid.username, pin });
      await page.clock.setFixedTime(Date.UTC(2026, 11, 8, 10));

      for (const game of GAMES) {
        const label = `${lang} ${game.id}`;
        await page.goto(`/apps/${game.id}`);
        if ('mode' in game) await page.getByTestId(game.mode).click();
        await expect(page.locator(game.option).first()).toBeVisible();
        await page.evaluate(() => {
          (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
        });
        await page.locator(game.option).first().click();
        const mascot = page.getByTestId('game-mascot');
        const line = mascot.locator('.game-mascot__line');
        await expect(line).toBeVisible();

        const check = async (what: string) => {
          await expectWholeWords(page, `${label} ${what}`, '.game-mascot__line');
          const { scrollWidth, clientWidth } = await page.evaluate(() => {
            const el = (globalThis as unknown as BrowserDoc).document.documentElement;
            return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
          });
          expect(scrollWidth, `${label} ${what}: sideways scroll`).toBeLessThanOrEqual(clientWidth);
          const lineBox = await box(line);
          const ottoBox = await box(mascot.locator('svg'));
          for (const b of [lineBox, ottoBox]) {
            expect(b.x, `${label} ${what}: off the left edge`).toBeGreaterThanOrEqual(0);
            expect(b.x + b.width, `${label} ${what}: off the right edge`).toBeLessThanOrEqual(
              clientWidth + 0.5,
            );
          }
          expect(overlaps(lineBox, ottoBox), `${label} ${what}: Otto covers his line`).toBe(false);
        };
        await check(`"${(await line.textContent())?.trim()}"`);
        for (const text of gameLines(lang)) {
          await line.evaluate((el, t) => {
            (el as unknown as { textContent: string }).textContent = t;
          }, text);
          await check(`"${text}"`);
        }
      }
      expect(pageErrors).toEqual([]);
    });
  }
});
