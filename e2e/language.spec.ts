import type { APIRequestContext, Browser } from '@playwright/test';
import { OFFERED_LOCALES } from '../src/shared/i18n/locales';
import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { errorCode, patchJson, postJson } from './helpers/api';
import { LABELS, loginViaApi, loginViaUi, requireCredentials } from './helpers/auth';
import { isProductionTarget, uniqueUsername, type TestCredentials } from './helpers/env';
import { expectWholeWords } from './helpers/words';

/**
 * "I can choose my language and the app remembers it" (ENH-0005, docs/testing.md section 2.4).
 *
 * Each test signs in as its OWN new kid, created through the admin API: the stored language is
 * per account, and the seed / E2E accounts are shared by every spec running in parallel, so
 * changing their language would leak into other tests. Creates users, so it skips on production.
 *
 * The admin sign-in retries, and so does the test, because `e2e/setup.spec.ts` deletes every
 * local admin for a few seconds (BUG-0004, TASK-0019; same approach as admin-users.spec.ts).
 *
 * AC 4 (a game in progress switches its text) is covered by the AppHost component test with the
 * fixture app; no real game is installed yet (ENH-0010 adds tell-time and its e2e).
 */

test.skip(isProductionTarget(), 'creates users (writes data)');
// Two sign-ins and a second browser per test; the dev server can be slow on first load.
test.describe.configure({ retries: 2, timeout: 60_000 });

const KID_PIN = '2468';

const TEXT = {
  en: {
    settings: 'Settings',
    language: 'Language',
    saved: 'Saved. SkillQuest is now in English.',
    greeting: (name: string) => `Ahoy, ${name}!`,
    back: 'Back to the start page',
  },
  nb: {
    settings: 'Innstillinger',
    language: 'Språk',
    saved: 'Lagret. SkillQuest er nå på norsk (bokmål).',
    greeting: (name: string) => `Ohoi, ${name}!`,
    back: 'Tilbake til startsiden',
  },
  // ENH-0036. U+202F (narrow no-break space) before "!", as French typography wants.
  fr: {
    settings: 'Réglages',
    language: 'Langue',
    saved: 'C’est enregistré. SkillQuest est maintenant en français.',
    greeting: (name: string) => `Ohé, ${name}\u202f!`,
    back: 'Retour à l’accueil',
  },
};

type Lang = keyof typeof TEXT;

/** Creates a learner with the given stored language, as the test admin, in its own context. */
async function createKid(request: APIRequestContext, language: Lang): Promise<TestCredentials> {
  const admin = requireCredentials('admin');
  let status = 0;
  for (let attempt = 0; attempt < 40; attempt++) {
    status = (await postJson(request, '/api/auth/login', admin)).status();
    if (status !== 401 && status !== 429) break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  expect(status, 'admin sign-in').toBe(200);

  const kid = { username: uniqueUsername('lang'), pin: KID_PIN };
  const res = await postJson(request, '/api/admin/users', { ...kid, role: 'learner', language });
  expect(res.status(), 'create kid').toBe(201);
  await postJson(request, '/api/auth/logout', {});
  return kid;
}

async function expectLanguage(page: Page, lang: Lang) {
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
}

async function storedLanguage(page: Page): Promise<string> {
  const me = await page.request.get('/api/me');
  expect(me.status()).toBe(200);
  return ((await me.json()) as { user: { language: string } }).user.language;
}

/** Signs in through the form and waits for the home page. */
async function signIn(page: Page, kid: TestCredentials, lang: Lang) {
  await loginViaUi(page, kid);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('main')).toContainText(TEXT[lang].greeting(kid.username));
}

/** A second browser ("another device") with an English locale and a `lang=en` cookie. */
async function englishBrowser(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ locale: 'en-US', baseURL });
  await context.addCookies([{ name: 'lang', value: 'en', url: baseURL }]);
  return context;
}

test.describe('language setting', () => {
  test.use({ locale: 'en-US' });

  test('choose Norsk (bokmål) in Settings: the UI switches at once and nb is stored', async ({
    page,
    request,
    pageErrors,
  }) => {
    const kid = await createKid(request, 'en');
    await signIn(page, kid, 'en');

    // "Open Settings" from the home page (ENH-0004 + ENH-0005 integration).
    await page.getByRole('link', { name: TEXT.en.settings, exact: true }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TEXT.en.settings);
    const picker = page.getByRole('group', { name: TEXT.en.language });
    await expect(picker.getByRole('radio', { name: 'English' })).toBeChecked();

    // A marker on window survives only if the page is NOT reloaded.
    await page.evaluate(
      () => ((globalThis as unknown as { __noReload: boolean }).__noReload = true),
    );
    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/api/me') && r.request().method() === 'PATCH',
    );

    await picker.getByRole('radio', { name: 'Norsk (bokmål)' }).check();

    const res = await saved;
    expect(res.status()).toBe(200);
    expect(res.request().postDataJSON()).toEqual({ language: 'nb' });
    expect(await res.json()).toMatchObject({ user: { username: kid.username, language: 'nb' } });

    await expectLanguage(page, 'nb');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TEXT.nb.settings);
    const nbPicker = page.getByRole('group', { name: TEXT.nb.language });
    await expect(nbPicker.getByRole('radio', { name: 'Norsk (bokmål)' })).toBeChecked();
    await expect(page.getByRole('status')).toHaveText(TEXT.nb.saved);
    expect(
      await page.evaluate(() => (globalThis as unknown as { __noReload?: boolean }).__noReload),
    ).toBe(true);
    expect(await storedLanguage(page)).toBe('nb');

    await page.getByRole('link', { name: TEXT.nb.back }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('main')).toContainText(TEXT.nb.greeting(kid.username));
    expect(pageErrors).toEqual([]);
  });

  test('another browser uses the stored language over its browser language and lang cookie', async ({
    browser,
    baseURL,
    request,
  }) => {
    const kid = await createKid(request, 'nb');
    const context = await englishBrowser(browser, baseURL as string);
    try {
      const other = await context.newPage();
      await other.goto('/login');
      await expectLanguage(other, 'en');

      await signIn(other, kid, 'nb');
      await expectLanguage(other, 'nb');

      await other.reload();
      await expect(other.getByRole('main')).toContainText(TEXT.nb.greeting(kid.username));
      await expectLanguage(other, 'nb');

      // After signing out, the login page stays in the kid's language.
      await other.getByRole('button', { name: LABELS.signOut }).click();
      await expect(other).toHaveURL(/\/login$/);
      await expectLanguage(other, 'nb');
    } finally {
      await context.close();
    }
  });

  test('a change made on one device is used on the next sign-in on another', async ({
    page,
    browser,
    baseURL,
    request,
  }) => {
    const kid = await createKid(request, 'en');
    await signIn(page, kid, 'en');
    await page.goto('/settings');
    await page.getByRole('radio', { name: 'Norsk (bokmål)' }).check();
    await expect(page.getByRole('status')).toHaveText(TEXT.nb.saved);

    const context = await englishBrowser(browser, baseURL as string);
    try {
      const other = await context.newPage();
      await signIn(other, kid, 'nb');
      await expectLanguage(other, 'nb');
    } finally {
      await context.close();
    }
  });

  test('the language buttons on the home page store the choice too', async ({ page, request }) => {
    const kid = await createKid(request, 'en');
    await signIn(page, kid, 'en');

    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/api/me') && r.request().method() === 'PATCH',
    );
    await page.getByRole('button', { name: 'Norsk (bokmål)' }).click();
    expect((await saved).status()).toBe(200);
    await expect(page.getByRole('main')).toContainText(TEXT.nb.greeting(kid.username));

    // Even without the lang cookie, a reload comes back in Norwegian.
    await page.context().clearCookies({ name: 'lang' });
    await page.reload();
    await expect(page.getByRole('main')).toContainText(TEXT.nb.greeting(kid.username));
    await expectLanguage(page, 'nb');
  });

  for (const lang of ['en', 'nb'] as const) {
    test(`the settings page has no serious or critical axe violations (${lang})`, async ({
      page,
      request,
    }) => {
      const kid = await createKid(request, lang);
      await loginViaApi(page, kid);
      await page.goto('/settings');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(TEXT[lang].settings);
      await expectLanguage(page, lang);
      await expectNoA11yViolations(page);
    });
  }
});

test.describe('language setting: Norwegian browser (QA note, docs/testing.md 2.4)', () => {
  test.use({ locale: 'nb-NO' });

  test('a kid with English stored gets English after sign-in, also after a reload', async ({
    page,
    request,
  }) => {
    const kid = await createKid(request, 'en');
    await page.goto('/login');
    await expectLanguage(page, 'nb');

    await signIn(page, kid, 'en');
    await expectLanguage(page, 'en');

    await page.reload();
    await expect(page.getByRole('main')).toContainText(TEXT.en.greeting(kid.username));
    await expectLanguage(page, 'en');
  });
});

test.describe('PATCH /api/me', () => {
  test('a language other than en or nb is 400 VALIDATION and nothing changes', async ({
    page,
    request,
  }) => {
    const kid = await createKid(request, 'en');
    await loginViaApi(page, kid);

    for (const body of [{ language: 'de' }, { language: 'nb-NO' }, { language: 'NB' }, {}]) {
      const res = await patchJson(page.request, '/api/me', body);
      expect(res.status(), JSON.stringify(body)).toBe(400);
      expect(await errorCode(res)).toBe('VALIDATION');
      expect(await res.json()).toMatchObject({ error: { details: { fields: ['language'] } } });
    }
    expect(await storedLanguage(page)).toBe('en');

    const ok = await patchJson(page.request, '/api/me', { language: 'nb', role: 'admin' });
    expect(ok.status()).toBe(200);
    expect(await ok.json()).toMatchObject({ user: { language: 'nb', role: 'learner' } });
  });

  test('signed out: 401 AUTH_REQUIRED', async ({ request }) => {
    const res = await patchJson(request, '/api/me', { language: 'nb' });
    expect(res.status()).toBe(401);
    expect(await errorCode(res)).toBe('AUTH_REQUIRED');
  });
});

/**
 * French (ENH-0036). It exists in the code and on accounts, but is only OFFERED in the pickers
 * once ENH-0041 (Tell the time in French) and TASK-0046 (wording check) are done. Until then the
 * admin API (POST /api/admin/users with language fr) gives a kid French; the admin FORM only lists
 * offered languages. That API call is also how QA reaches French on staging.
 */
const FR_OFFERED = OFFERED_LOCALES.includes('fr');

test.describe('French (ENH-0036)', () => {
  test.use({ locale: 'en-US' });

  test('an admin-made French kid gets French, also after a reload, on another device and after sign-out', async ({
    page,
    browser,
    baseURL,
    request,
    pageErrors,
  }) => {
    const kid = await createKid(request, 'fr');
    await page.goto('/login');
    await expectLanguage(page, 'en');

    await signIn(page, kid, 'fr');
    await expectLanguage(page, 'fr');
    await expect(page.getByRole('link', { name: TEXT.fr.settings, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();

    // A reload without the lang cookie still comes back in French: it is stored on the account.
    await page.context().clearCookies({ name: 'lang' });
    await page.reload();
    await expect(page.getByRole('main')).toContainText(TEXT.fr.greeting(kid.username));
    await expectLanguage(page, 'fr');
    expect(await storedLanguage(page)).toBe('fr');

    // Settings: French is checked, even while it is not offered to everyone.
    await page.goto('/settings');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TEXT.fr.settings);
    const picker = page.getByRole('group', { name: TEXT.fr.language });
    await expect(picker.getByRole('radio', { name: 'Français' })).toBeChecked();
    await expectNoA11yViolations(page);

    // Another device with an English browser and lang=en cookie.
    const context = await englishBrowser(browser, baseURL as string);
    try {
      const other = await context.newPage();
      await signIn(other, kid, 'fr');
      await expectLanguage(other, 'fr');
    } finally {
      await context.close();
    }

    // Signed out, the lang cookie keeps the sign-in page French.
    await page.goto('/');
    await page.getByRole('button', { name: 'Se déconnecter' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expectLanguage(page, 'fr');
    await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('switching a French kid to English in Settings stores en', async ({ page, request }) => {
    const kid = await createKid(request, 'fr');
    await loginViaApi(page, kid);
    await page.goto('/settings');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TEXT.fr.settings);

    await page.getByRole('radio', { name: 'English' }).check();
    await expect(page.getByRole('status')).toHaveText(TEXT.en.saved);
    expect(await storedLanguage(page)).toBe('en');
    // Français is gone again from the picker once the kid has left it (until it is offered).
    await expect(page.getByRole('radio', { name: 'Français' })).toHaveCount(FR_OFFERED ? 1 : 0);
  });

  test(`a kid who has not got French ${FR_OFFERED ? 'is offered' : 'is NOT offered'} Français`, async ({
    page,
    request,
  }) => {
    const kid = await createKid(request, 'en');
    await signIn(page, kid, 'en');
    await expect(page.getByRole('button', { name: 'Français' })).toHaveCount(FR_OFFERED ? 1 : 0);
    await page.goto('/settings');
    await expect(page.getByRole('radio', { name: 'English' })).toBeChecked();
    await expect(page.getByRole('radio', { name: 'Français' })).toHaveCount(FR_OFFERED ? 1 : 0);
  });

  test('PATCH /api/me accepts fr', async ({ page, request }) => {
    const kid = await createKid(request, 'en');
    await loginViaApi(page, kid);
    const res = await patchJson(page.request, '/api/me', { language: 'fr' });
    expect(res.status()).toBe(200);
    expect(await storedLanguage(page)).toBe('fr');
  });

  test('French at 320 px with 200% text: home and settings fit, nothing covers the heading', async ({
    page,
    request,
  }) => {
    const kid = await createKid(request, 'fr');
    await page.setViewportSize({ width: 320, height: 800 });
    await loginViaApi(page, kid);
    for (const path of ['/', '/settings']) {
      await page.goto(path);
      await expectLanguage(page, 'fr');
      await page.evaluate(() => {
        (
          globalThis as unknown as {
            document: { documentElement: { style: { fontSize: string } } };
          }
        ).document.documentElement.style.fontSize = '200%';
      });
      const heading = page.getByRole('heading', { level: 1 });
      await expect(heading).toBeVisible();
      const h1 = (await heading.boundingBox())!;
      expect(h1.x, `${path}: heading starts on screen`).toBeGreaterThanOrEqual(0);
      expect(h1.x + h1.width, `${path}: heading ends on screen`).toBeLessThanOrEqual(320);
      for (const button of await page.locator('.language-switcher button').all()) {
        const b = (await button.boundingBox())!;
        const overlap =
          b.x < h1.x + h1.width &&
          h1.x < b.x + b.width &&
          b.y < h1.y + h1.height &&
          h1.y < b.y + b.height;
        expect(overlap, `${path}: a language button covers the heading`).toBe(false);
        expect(b.x + b.width, `${path}: language button on screen`).toBeLessThanOrEqual(320);
      }
      const { scrollWidth, clientWidth } = await page.evaluate(() => {
        const el = (
          globalThis as unknown as {
            document: { documentElement: { scrollWidth: number; clientWidth: number } };
          }
        ).document.documentElement;
        return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
      });
      expect(scrollWidth, `${path}: page scrolls sideways`).toBeLessThanOrEqual(clientWidth);
      // ENH-0020: the daily goal card on home, in French, words whole.
      if (path === '/') {
        await expect(page.getByTestId('daily-goal-text')).toHaveText('0 manche sur 3 aujourd’hui');
        await expectWholeWords(
          page,
          'home daily goal (fr, 320 px, 200%)',
          '.daily-goal__title, .daily-goal p',
        );
      }
      // ENH-0057: "Dis-nous" at the bottom of home and settings, words whole.
      await expect(page.getByRole('button', { name: 'Dis-nous', exact: true })).toBeVisible();
      await expectWholeWords(page, `${path} Tell us (fr, 320 px, 200%)`, '.report-button');
    }
  });

  // ENH-0057: the "Tell us" button and its dialog follow the kid's stored language.
  for (const [lang, button, bug, idea] of [
    ['en', 'Tell us', 'Something is wrong', 'I have an idea'],
    ['nb', 'Si fra', 'Noe er feil', 'Jeg har en idé'],
    ['fr', 'Dis-nous', 'Quelque chose ne marche pas', 'J’ai une idée'],
  ] as const) {
    test(`ENH-0057: "Tell us" is in the kid's language (${lang})`, async ({ page, request }) => {
      const kid = await createKid(request, lang);
      await loginViaApi(page, kid);
      await page.goto('/');
      await expectLanguage(page, lang);
      await page.getByRole('button', { name: button, exact: true }).click();
      const dialog = page.getByRole('dialog', { name: button, exact: true });
      await expect(dialog.getByRole('radio', { name: bug, exact: true })).toBeFocused();
      await expect(dialog.getByRole('radio', { name: idea, exact: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    });
  }

  for (const [lang, title, progress] of [
    ['en', "Today's goal: 3 rounds", '0 of 3 rounds today'],
    ['nb', 'Dagens mål: 3 runder', '0 av 3 runder i dag'],
    ['fr', 'Objectif du jour\u00a0: 3 manches', '0 manche sur 3 aujourd’hui'],
  ] as const) {
    test(`ENH-0020: the daily goal card on home is in the kid's language (${lang})`, async ({
      page,
      request,
    }) => {
      const kid = await createKid(request, lang);
      await loginViaApi(page, kid);
      await page.goto('/');
      await expectLanguage(page, lang);
      const card = page.getByTestId('daily-goal');
      await expect(card.getByRole('heading', { level: 2 })).toHaveText(title);
      await expect(page.getByTestId('daily-goal-text')).toHaveText(progress);
    });
  }
});
