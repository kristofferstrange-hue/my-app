import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';

/**
 * Language behaviour on the public page (ENH-0001, docs/testing.md section 2.4): the login page
 * (ENH-0002), where signed-out visitors of `/` land. Read-only (only sets the `lang` cookie in
 * the test's own browser context).
 */

const EN = { title: 'Welcome! Sign in to start your learning adventure.', body: 'Username' };
const NB = { title: 'Velkommen! Logg inn for å starte læringseventyret ditt.', body: 'Brukernavn' };

async function expectLanguage(page: Page, lang: 'en' | 'nb') {
  const text = lang === 'en' ? EN : NB;
  const other = lang === 'en' ? NB : EN;
  const main = page.getByRole('main');
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  await expect(main).toContainText(text.title);
  await expect(main).toContainText(text.body);
  await expect(main).not.toContainText(other.title);
}

async function langCookie(page: Page): Promise<string | undefined> {
  const cookies = await page.context().cookies();
  return cookies.find((c) => c.name === 'lang')?.value;
}

test.describe('language: Norwegian browser', () => {
  test.use({ locale: 'nb-NO' });

  test('without a lang cookie the page is in Norwegian bokmål', async ({
    gotoApp,
    page,
    pageErrors,
  }) => {
    await gotoApp('/');

    await expectLanguage(page, 'nb');
    await expect(page.getByRole('group', { name: 'Språk' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Norsk (bokmål)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await langCookie(page)).toBeUndefined();
    expect(pageErrors, 'uncaught errors in the page').toEqual([]);
  });

  test('switching to English changes all text without a reload and sets the cookie', async ({
    gotoApp,
    page,
  }) => {
    await gotoApp('/');
    await expectLanguage(page, 'nb');

    // A marker on window survives only if the page is NOT reloaded.
    await page.evaluate(
      () => ((globalThis as unknown as { __noReload: boolean }).__noReload = true),
    );
    let navigations = 0;
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) navigations += 1;
    });

    await page.getByRole('button', { name: 'English' }).click();

    await expectLanguage(page, 'en');
    await expect(page.getByRole('group', { name: 'Language' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      await page.evaluate(() => (globalThis as unknown as { __noReload?: boolean }).__noReload),
    ).toBe(true);
    expect(navigations).toBe(0);
    expect(await langCookie(page)).toBe('en');
  });

  test('the Norwegian page has no serious or critical axe violations', async ({
    gotoApp,
    page,
  }) => {
    await gotoApp('/');
    await expectLanguage(page, 'nb');
    await expectNoA11yViolations(page);
  });

  test('the remembered choice wins over the browser language on the next visit', async ({
    gotoApp,
    page,
  }) => {
    await gotoApp('/');
    await page.getByRole('button', { name: 'English' }).click();
    await expectLanguage(page, 'en');

    await page.reload();

    await expectLanguage(page, 'en');
  });
});

test.describe('language: English browser', () => {
  test.use({ locale: 'en-US' });

  test('without a lang cookie the page is in English', async ({ gotoApp, page }) => {
    await gotoApp('/');
    await expectLanguage(page, 'en');
  });

  test('a lang=nb cookie wins over the browser language', async ({ gotoApp, page, baseURL }) => {
    await page.context().addCookies([{ name: 'lang', value: 'nb', url: baseURL as string }]);
    await gotoApp('/');
    await expectLanguage(page, 'nb');
  });

  test('switching to Norwegian changes all text and sets the cookie', async ({ gotoApp, page }) => {
    await gotoApp('/');
    await page.getByRole('button', { name: 'Norsk (bokmål)' }).click();

    await expectLanguage(page, 'nb');
    expect(await langCookie(page)).toBe('nb');
  });
});

test.describe('language: other browser languages', () => {
  test.use({ locale: 'de-DE' });

  test('fall back to English', async ({ gotoApp, page }) => {
    await gotoApp('/');
    await expectLanguage(page, 'en');
  });
});
