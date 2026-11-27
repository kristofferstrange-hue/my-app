import { test, expect, type Page } from './fixtures';
import { errorCode, postJson } from './helpers/api';
import { LABELS, loginViaApi, requireCredentials } from './helpers/auth';
import { baseOrigin, isProductionTarget, uniqueUsername } from './helpers/env';

/**
 * Sign in with username + PIN (ENH-0002, docs/testing.md section 2.1). Writes sessions, so it
 * skips on production. Locally the seed learner is used (Playwright's webServer seeds the DB).
 */

test.skip(isProductionTarget(), 'signs in (writes sessions)');

const TEXT = {
  en: {
    greeting: (name: string) => `Hello, ${name}!`,
    wrong: 'Wrong username or PIN. Try again.',
    pinInvalid: 'Your PIN is 4 to 8 numbers.',
  },
  nb: {
    greeting: (name: string) => `Hei, ${name}!`,
    wrong: 'Feil brukernavn eller PIN-kode. Prøv igjen.',
    pinInvalid: 'PIN-koden din er 4 til 8 tall.',
  },
};

type Lang = keyof typeof TEXT;

/** Browser globals used inside page functions (the e2e tsconfig has no DOM lib). */
type BrowserDoc = { document: { cookie: string; activeElement: unknown } };

function isFocused(el: unknown): boolean {
  return el === (globalThis as unknown as BrowserDoc).document.activeElement;
}

async function sidCookie(page: Page) {
  return (await page.context().cookies()).find((c) => c.name === 'sid');
}

async function fillLogin(page: Page, username: string, pin: string) {
  await page.getByLabel(LABELS.username).fill(username);
  await page.getByLabel(LABELS.pin).fill(pin);
  await page.getByRole('button', { name: LABELS.signIn }).click();
}

for (const [lang, locale] of [
  ['en', 'en-US'],
  ['nb', 'nb-NO'],
] as const) {
  test.describe(`login flow (${lang})`, () => {
    test.use({ locale });

    test('sign in, land on the welcome page, reload, sign out', async ({ page, pageErrors }) => {
      const creds = requireCredentials('learner');

      await page.goto('/');
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);

      // Mixed case works: usernames are case-insensitive.
      await fillLogin(page, creds.username.toUpperCase(), creds.pin);

      await expect(page).toHaveURL(/\/$/);
      const me = await page.request.get('/api/me');
      expect(me.status()).toBe(200);
      const { user } = (await me.json()) as { user: { language: Lang } };
      expect(user).toMatchObject({
        username: creds.username,
        role: 'learner',
        language: expect.stringMatching(/^(en|nb)$/),
      });
      // Once signed in, the account's stored language wins over the page language (ENH-0005).
      const signedIn = TEXT[user.language];
      await expect(page.locator('html')).toHaveAttribute('lang', user.language);
      await expect(page.getByRole('main')).toContainText(signedIn.greeting(creds.username));

      await page.reload();
      await expect(page.getByRole('main')).toContainText(signedIn.greeting(creds.username));

      await page.getByRole('button', { name: LABELS.signOut }).click();
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByLabel(LABELS.username)).toBeVisible();
      expect((await page.request.get('/api/me')).status()).toBe(401);

      // Signed out for real: a reload stays on the login page.
      await page.reload();
      await expect(page).toHaveURL(/\/login$/);
      expect(pageErrors).toEqual([]);
    });

    test('a wrong PIN shows the translated message and sets no session', async ({ page }) => {
      // Wrong PINs for the shared seed learner count towards its lock (5 per 15 min, ENH-0003),
      // so only one language does this; the nb text is checked with an unknown username below.
      test.skip(lang !== 'en', 'one wrong PIN per project for the shared learner account');
      const creds = requireCredentials('learner');
      await page.goto('/login');

      await fillLogin(page, creds.username, creds.pin === '9999' ? '8888' : '9999');

      await expect(page.getByRole('alert')).toHaveText(TEXT[lang].wrong);
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByLabel(LABELS.pin)).toHaveValue('');
      expect(await sidCookie(page)).toBeUndefined();
    });

    test('an unknown username shows the same message', async ({ page }) => {
      await page.goto('/login');
      // A fresh name each run, so repeated runs never reach its lock (ENH-0003).
      await fillLogin(page, uniqueUsername('nobody'), '1234');
      await expect(page.getByRole('alert')).toHaveText(TEXT[lang].wrong);
      expect(await sidCookie(page)).toBeUndefined();
    });

    test('a too-short PIN is caught by the form before sending', async ({ page }) => {
      await page.goto('/login');
      let loginRequests = 0;
      page.on('request', (r) => {
        if (r.url().endsWith('/api/auth/login')) loginRequests += 1;
      });

      await fillLogin(page, 'learner', '12');

      await expect(page.getByText(TEXT[lang].pinInvalid)).toBeVisible();
      await expect(page.getByLabel(LABELS.pin)).toHaveAttribute('aria-invalid', 'true');
      expect(loginRequests).toBe(0);
    });
  });
}

test.describe('login form', () => {
  test('PIN uses the number keypad; fields and button are big enough to tap', async ({ page }) => {
    await page.goto('/login');
    const pin = page.getByLabel(LABELS.pin);
    await expect(pin).toHaveAttribute('inputmode', 'numeric');
    await expect(pin).toHaveAttribute('type', 'password');

    for (const target of [
      page.getByLabel(LABELS.username),
      pin,
      page.getByRole('button', { name: LABELS.signIn }),
    ]) {
      const box = await target.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    }
  });

  test('works with the keyboard only', async ({ page }) => {
    const creds = requireCredentials('learner');
    await page.goto('/login');

    // Tab from the top of the page to the username field (past the language buttons).
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      if (await page.getByLabel(LABELS.username).evaluate(isFocused)) break;
    }
    await expect(page.getByLabel(LABELS.username)).toBeFocused();
    await page.keyboard.type(creds.username);
    await page.keyboard.press('Tab');
    await expect(page.getByLabel(LABELS.pin)).toBeFocused();
    await page.keyboard.type(creds.pin);
    await page.keyboard.press('Enter');

    const signOut = page.getByRole('button', { name: LABELS.signOut });
    await expect(signOut).toBeVisible();
    await signOut.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe('signed out', () => {
  test('any app route redirects to the login page', async ({ page }) => {
    await page.goto('/apps/tell-time?x=1');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel(LABELS.username)).toBeVisible();
  });

  test('API routes answer 401 AUTH_REQUIRED', async ({ request }) => {
    const res = await request.get('/api/me');
    expect(res.status()).toBe(401);
    expect(await errorCode(res)).toBe('AUTH_REQUIRED');
  });
});

test.describe('session cookie and CSRF', () => {
  test('the session cookie is HttpOnly, Secure, SameSite=Lax, Path=/', async ({ page }) => {
    const creds = requireCredentials('learner');
    const res = await postJson(page.request, '/api/auth/login', creds);
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).not.toMatch(/pbkdf2|pinHash|pin_hash/i);

    const header = res
      .headersArray()
      .filter((h) => h.name.toLowerCase() === 'set-cookie')
      .map((h) => h.value)
      .find((v) => v.startsWith('sid='));
    expect(header).toBeDefined();
    const attrs = (header as string).split(';').map((a) => a.trim().toLowerCase());
    expect(attrs).toEqual(expect.arrayContaining(['httponly', 'secure', 'samesite=lax', 'path=/']));

    const cookie = await sidCookie(page);
    expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });
    // JavaScript in the page cannot read it.
    await page.goto('/');
    expect(
      await page.evaluate(() => (globalThis as unknown as BrowserDoc).document.cookie),
    ).not.toContain('sid=');
  });

  test('a login POST with a foreign Origin is rejected with 403', async ({ request }) => {
    const res = await request.post('/api/auth/login', {
      data: { username: 'learner', pin: '1234' },
      headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
    });
    expect(res.status()).toBe(403);
    expect(await errorCode(res)).toBe('FORBIDDEN');
  });

  test('a login POST that is not JSON is rejected with 403', async ({ request }) => {
    const res = await request.post('/api/auth/login', {
      form: { username: 'learner', pin: '1234' },
      headers: { origin: baseOrigin() },
    });
    expect(res.status()).toBe(403);
  });

  test('loginViaApi signs the page in', async ({ page }) => {
    await loginViaApi(page, requireCredentials('learner'));
    await page.goto('/');
    await expect(page.getByRole('button', { name: LABELS.signOut })).toBeVisible();
  });
});
