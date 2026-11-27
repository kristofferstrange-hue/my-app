import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { errorCode, postJson } from './helpers/api';
import { LABELS } from './helpers/auth';
import { LOCAL_SEED_CREDENTIALS, isLocalTarget, uniqueUsername } from './helpers/env';
import { createLocalSetupCode, localD1, reseedLocal } from './helpers/local-d1';

/**
 * `/setup` (TASK-0013, ADR-0003): the parent redeems a one-time setup code and becomes the
 * first admin.
 *
 * - Page checks (labels, translations, keypad, touch targets, a11y, form checks) send nothing
 *   and run against any target.
 * - Wrong-code checks run on local targets only (they count towards the per-client limit).
 * - The redeem flow needs ZERO admins, so it temporarily deletes the local seed admin and puts
 *   it back afterwards (`db:seed:local`). Local only, one project only, serial, so no other
 *   test sees the window without an admin.
 * - Recovery codes (TASK-0010, forgotten PIN) run in the same serial block, before the
 *   zero-admin test, with their own admin, so the seed admin's PIN never changes.
 */

const TEXT = {
  en: {
    title: 'Create the grown-up account',
    code: /^setup code$/i,
    username: /^username$/i,
    pin: /^pin$/i,
    pinConfirm: /^type the pin again$/i,
    submit: /^save and sign in$/i,
    recover: /^Forgot your PIN\?/,
    invalid: "That code doesn't work. Ask for a new one.",
    pinInvalid: 'Your PIN must be 6 to 8 numbers.',
    mismatch: 'The two PINs are not the same. Type them again.',
    greeting: (name: string) => `Hello, ${name}!`,
  },
  nb: {
    title: 'Opprett kontoen for voksne',
    code: /^oppsettkode$/i,
    username: /^brukernavn$/i,
    pin: /^pin-kode$/i,
    pinConfirm: /^skriv pin-koden igjen$/i,
    submit: /^lagre og logg inn$/i,
    recover: /^Har du glemt PIN-koden\?/,
    invalid: 'Den koden virker ikke. Be om en ny.',
    pinInvalid: 'PIN-koden må være 6 til 8 tall.',
    mismatch: 'De to PIN-kodene er ikke like. Skriv dem igjen.',
    greeting: (name: string) => `Hei, ${name}!`,
  },
};

type Lang = keyof typeof TEXT;

/** Browser globals used inside page functions (the e2e tsconfig has no DOM lib). */
type BrowserDoc = { document: { activeElement: unknown } };

function isFocused(el: unknown): boolean {
  return el === (globalThis as unknown as BrowserDoc).document.activeElement;
}

/** The redeem flow runs in this project only (see the file comment). */
const REDEEM_PROJECT = 'desktop-chromium';

async function fillSetup(
  page: Page,
  lang: Lang,
  {
    code,
    username,
    pin,
    pinConfirm = pin,
  }: Record<'code' | 'username' | 'pin', string> & {
    pinConfirm?: string;
  },
) {
  const text = TEXT[lang];
  await page.getByLabel(text.code).fill(code);
  await page.getByLabel(text.username).fill(username);
  await page.getByLabel(text.pin).fill(pin);
  await page.getByLabel(text.pinConfirm).fill(pinConfirm);
  await page.getByRole('button', { name: text.submit }).click();
}

for (const [lang, locale] of [
  ['en', 'en-US'],
  ['nb', 'nb-NO'],
] as const) {
  test.describe(`setup page (${lang})`, () => {
    test.use({ locale });

    test('is translated and stays on /setup when signed out', async ({ page, pageErrors }) => {
      await page.goto('/setup');
      await expect(page).toHaveURL(/\/setup$/);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.getByRole('heading', { level: 2 })).toHaveText(TEXT[lang].title);
      for (const label of [TEXT[lang].code, TEXT[lang].username, TEXT[lang].pin]) {
        await expect(page.getByLabel(label)).toBeVisible();
      }
      // TASK-0010: the same page tells a parent who forgot the PIN what to do.
      await expect(page.getByText(TEXT[lang].recover)).toBeVisible();
      await expect(page.getByRole('main')).not.toContainText(/admin/i);
      expect(pageErrors).toEqual([]);
    });

    test('checks the PINs before sending', async ({ page }) => {
      await page.goto('/setup');
      let sent = 0;
      page.on('request', (r) => {
        if (r.url().endsWith('/api/setup')) sent += 1;
      });

      await fillSetup(page, lang, { code: 'ABCD-EFGH-JKMN', username: 'mamma', pin: '12345' });
      await expect(page.getByText(TEXT[lang].pinInvalid)).toBeVisible();
      await expect(page.getByLabel(TEXT[lang].pin)).toBeFocused();

      await fillSetup(page, lang, {
        code: 'ABCD-EFGH-JKMN',
        username: 'mamma',
        pin: '246810',
        pinConfirm: '246811',
      });
      await expect(page.getByText(TEXT[lang].mismatch)).toBeVisible();
      expect(sent).toBe(0);
    });

    test('a wrong code shows the translated message', async ({ page }) => {
      test.skip(!isLocalTarget(), 'wrong codes count towards the per-client limit');
      await page.goto('/setup');
      const response = page.waitForResponse((r) => r.url().endsWith('/api/setup'));
      await fillSetup(page, lang, {
        code: 'zzzz zzzz zzzz',
        username: uniqueUsername('nope'),
        pin: '246810',
      });
      expect((await response).status()).toBe(400);
      await expect(page.getByRole('alert')).toHaveText(TEXT[lang].invalid);
      await expect(page).toHaveURL(/\/setup$/);
    });
  });
}

test.describe('setup form', () => {
  test('PIN uses the number keypad; fields and button are big enough to tap', async ({ page }) => {
    await page.goto('/setup');
    const t = TEXT.en;
    for (const label of [t.pin, t.pinConfirm]) {
      await expect(page.getByLabel(label)).toHaveAttribute('inputmode', 'numeric');
      await expect(page.getByLabel(label)).toHaveAttribute('type', 'password');
    }
    for (const target of [
      page.getByLabel(t.code),
      page.getByLabel(t.username),
      page.getByLabel(t.pin),
      page.getByLabel(t.pinConfirm),
      page.getByRole('button', { name: t.submit }),
    ]) {
      const box = await target.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    }
  });

  test('works with the keyboard only', async ({ page }) => {
    await page.goto('/setup');
    const t = TEXT.en;
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      if (await page.getByLabel(t.code).evaluate(isFocused)) break;
    }
    await expect(page.getByLabel(t.code)).toBeFocused();
    for (const next of [t.username, t.pin, t.pinConfirm]) {
      await page.keyboard.press('Tab');
      await expect(page.getByLabel(next)).toBeFocused();
    }
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: t.submit })).toBeFocused();
  });

  test('has no serious accessibility problems', async ({ page }) => {
    await page.goto('/setup');
    await expect(page.getByLabel(TEXT.en.code)).toBeVisible();
    await expectNoA11yViolations(page);
  });
});

test.describe('redeem a setup code (local D1)', () => {
  // Each localD1() call spawns `wrangler d1 execute --local`, which takes 10 to 50 s on a busy
  // Windows dev machine. The default 30 s test timeout is too short for that.
  test.describe.configure({ mode: 'serial', timeout: 120_000 });
  test.skip(!isLocalTarget(), 'writes to the local D1 directly');
  // eslint-disable-next-line no-empty-pattern
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== REDEEM_PROJECT, 'one project only');
  });

  // eslint-disable-next-line no-empty-pattern
  test.afterAll(({}, testInfo) => {
    if (testInfo.project.name !== REDEEM_PROJECT) return;
    // Back to the documented local state: no setup codes, only the seed accounts' admin.
    localD1(`DELETE FROM admin_setup_codes; DELETE FROM users WHERE role = 'admin';`);
    reseedLocal();
  });

  /** The admin the recovery tests create and then reset (deleted again in afterAll). */
  const recoveryAdmin = uniqueUsername('forgot');

  test('a bootstrap code does nothing while an admin exists', async ({ page }) => {
    // The webServer seeded the local admin (db:seed:local).
    const code = await createLocalSetupCode();
    const res = await postJson(page.request, '/api/setup', {
      code,
      username: uniqueUsername('second'),
      pin: '246810',
    });
    expect(res.status()).toBe(400);
    expect(await errorCode(res)).toBe('SETUP_INVALID');
  });

  test('recovery: a free username becomes a new admin on /setup', async ({ page }) => {
    const code = await createLocalSetupCode('recovery');
    await page.goto('/setup');
    await fillSetup(page, 'en', { code, username: recoveryAdmin, pin: '246810' });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('main')).toContainText(TEXT.en.greeting(recoveryAdmin));
    const me = await page.request.get('/api/me');
    expect(await me.json()).toMatchObject({ user: { username: recoveryAdmin, role: 'admin' } });
  });

  test('recovery: "I forgot my PIN" sets a new PIN and signs out everywhere else', async ({
    page,
    browser,
    baseURL,
  }) => {
    // The "old device": signed in with the old PIN.
    expect(
      (
        await postJson(page.request, '/api/auth/login', { username: recoveryAdmin, pin: '246810' })
      ).status(),
    ).toBe(200);
    expect((await page.request.get('/api/me')).status()).toBe(200);

    // The parent, on another device, redeems a new recovery code with a new PIN (in Norwegian).
    const code = await createLocalSetupCode('recovery');
    const other = await browser.newContext({
      baseURL,
      locale: 'nb-NO',
      extraHTTPHeaders: { 'cf-connecting-ip': `198.51.100.${1 + Math.floor(Math.random() * 250)}` },
    });
    try {
      const device = await other.newPage();
      await device.goto('/setup');
      await fillSetup(device, 'nb', {
        code: code.replaceAll('-', ''),
        username: recoveryAdmin.toUpperCase(),
        pin: '13579135',
      });
      await expect(device).toHaveURL(/\/$/);
      // A reset keeps the admin's stored language (en, from the first redeem), and once signed in
      // the stored language wins over this nb page (ENH-0005).
      await expect(device.getByRole('main')).toContainText(TEXT.en.greeting(recoveryAdmin));
      await expect(device.locator('html')).toHaveAttribute('lang', 'en');
      expect(await (await device.request.get('/api/me')).json()).toMatchObject({
        user: { username: recoveryAdmin, role: 'admin', language: 'en' },
      });
    } finally {
      await other.close();
    }

    // The old device's session is gone; the old PIN fails, the new one works.
    expect((await page.request.get('/api/me')).status()).toBe(401);
    const old = await postJson(page.request, '/api/auth/login', {
      username: recoveryAdmin,
      pin: '246810',
    });
    expect(old.status()).toBe(401);
    const fresh = await postJson(page.request, '/api/auth/login', {
      username: recoveryAdmin,
      pin: '13579135',
    });
    expect(fresh.status()).toBe(200);

    // The code is used up.
    const again = await postJson(page.request, '/api/setup', {
      code,
      username: recoveryAdmin,
      pin: '24682468',
    });
    expect(again.status()).toBe(400);
    expect(await errorCode(again)).toBe('SETUP_INVALID');
  });

  test("recovery: a kid's username is refused and the kid is unchanged", async ({ page }) => {
    const learner = LOCAL_SEED_CREDENTIALS.learner;
    const code = await createLocalSetupCode('recovery');
    const res = await postJson(page.request, '/api/setup', {
      code,
      username: learner.username,
      pin: '246810',
    });
    expect(res.status()).toBe(400);
    expect(await errorCode(res)).toBe('SETUP_INVALID');
    const login = await postJson(page.request, '/api/auth/login', learner);
    expect(login.status()).toBe(200);
    expect(await login.json()).toMatchObject({ user: { role: 'learner' } });
    // The unused code is deleted by the next test's createLocalSetupCode() or by afterAll.
  });

  test('with zero admins: redeem on /setup, signed in as admin, the code works once', async ({
    page,
  }) => {
    localD1(`DELETE FROM users WHERE role = 'admin';`);
    const code = await createLocalSetupCode();
    const username = uniqueUsername('parent');

    await page.goto('/setup');
    // Any case, spaces instead of dashes.
    await fillSetup(page, 'en', {
      code: code.toLowerCase().replaceAll('-', ' '),
      username: username.toUpperCase(),
      pin: '246810',
    });

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('main')).toContainText(TEXT.en.greeting(username));
    const me = await page.request.get('/api/me');
    expect(me.status()).toBe(200);
    expect(await me.json()).toMatchObject({ user: { username, role: 'admin' } });

    // Signed out and back in with the new PIN.
    await page.getByRole('button', { name: LABELS.signOut }).click();
    await expect(page).toHaveURL(/\/login$/);
    const login = await postJson(page.request, '/api/auth/login', { username, pin: '246810' });
    expect(login.status()).toBe(200);

    // The code is used up: the same answer as any wrong code.
    const again = await postJson(page.request, '/api/setup', {
      code,
      username: uniqueUsername('again'),
      pin: '246810',
    });
    expect(again.status()).toBe(400);
    expect(await errorCode(again)).toBe('SETUP_INVALID');
  });
});
