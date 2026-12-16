import type { Locator } from '@playwright/test';
import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { LABELS, loginViaApi, requireCredentials } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';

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
