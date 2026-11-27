import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { errorCode, postJson } from './helpers/api';
import { LABELS, loginViaApi, requireCredentials } from './helpers/auth';
import { isProductionTarget, uniqueUsername, type TestCredentials } from './helpers/env';

/**
 * Admin console: see all users and create a new user (ENH-0007).
 *
 * Writes users and sessions, so it skips on production. Locally it uses the seed admin and
 * learner; on staging the E2E_ADMIN_* / E2E_LEARNER_* accounts (TASK-0013).
 *
 * Robust against `e2e/setup.spec.ts` (BUG-0004, TASK-0019): its "redeem a setup code" test
 * deletes every local admin for a few seconds and reseeds afterwards. So:
 * - `signInAsAdmin` waits for the admin to come back (it retries the API login), and
 * - every admin test may be retried, because that window can also delete the admin's session
 *   in the middle of a test.
 * Remove both once TASK-0019 keeps the zero-admin window away from other specs.
 */

test.skip(isProductionTarget(), 'creates users (writes data)');
test.describe.configure({ retries: 2 });

const TEXT = {
  en: {
    link: 'Admin',
    title: 'Admin',
    users: 'Users',
    newUser: 'New user',
    username: /^username$/i,
    pin: /^pin$/i,
    pinConfirm: /^type the pin again$/i,
    kid: 'Kid',
    grownUp: 'Grown-up',
    norwegian: 'Norsk (bokmål)',
    create: /^create$/i,
    back: 'Back to the home page',
    created: (name: string) => `User ${name} created.`,
    taken: 'That username is taken',
    adminPin: "A grown-up's PIN must be 6 to 8 numbers.",
    mismatch: 'The two PINs are not the same. Type them again.',
    usernameInvalid: 'Use 3 to 20 letters (a-z), numbers, - or _.',
    greeting: (name: string) => `Hello, ${name}!`,
  },
  nb: {
    link: 'Admin',
    title: 'Admin',
    users: 'Brukere',
    newUser: 'Ny bruker',
    username: /^brukernavn$/i,
    pin: /^pin-kode$/i,
    pinConfirm: /^skriv pin-koden igjen$/i,
    kid: 'Barn',
    grownUp: 'Voksen',
    norwegian: 'Norsk (bokmål)',
    create: /^opprett$/i,
    back: 'Tilbake til forsiden',
    created: (name: string) => `Brukeren ${name} er opprettet.`,
    taken: 'Det brukernavnet er tatt',
    adminPin: 'PIN-koden til en voksen må være 6 til 8 tall.',
    mismatch: 'De to PIN-kodene er ikke like. Skriv dem igjen.',
    usernameInvalid: 'Bruk 3 til 20 bokstaver (a-z), tall, - eller _.',
    greeting: (name: string) => `Hei, ${name}!`,
  },
};

type Lang = keyof typeof TEXT;

/** Browser globals used inside page functions (the e2e tsconfig has no DOM lib). */
type BrowserDoc = {
  document: {
    activeElement: unknown;
    documentElement: { scrollWidth: number; clientWidth: number };
  };
};

function isFocused(el: unknown): boolean {
  return el === (globalThis as unknown as BrowserDoc).document.activeElement;
}

/**
 * API login as the admin, waiting up to ~40 s for the account to exist again (see the file
 * comment). Failed tries while the admin is missing are cleared by the reseed that ends that
 * window, so they never leave the admin locked.
 */
async function signInAsAdmin(page: Page): Promise<TestCredentials> {
  const creds = requireCredentials('admin');
  for (let attempt = 0; attempt < 40; attempt++) {
    const res = await postJson(page.request, '/api/auth/login', creds);
    if (res.status() === 200) return creds;
    if (![401, 429].includes(res.status())) break;
    await page.waitForTimeout(1000);
  }
  await loginViaApi(page, creds); // Fails with a clear message.
  return creds;
}

/**
 * Switches the page to `lang` with the language buttons WITHOUT storing it on the admin account.
 * Since ENH-0005 the account's stored language wins at sign-in, and every spec signs in as the
 * same admin in parallel, so a stored change would leak into other tests. `PATCH /api/me` is
 * aborted in this page only; the UI switches anyway (the save result is not needed here).
 */
async function showInLanguage(page: Page, lang: Lang) {
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH' ? route.abort() : route.fallback(),
  );
  await page.getByRole('button', { name: lang === 'en' ? 'English' : 'Norsk (bokmål)' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
}

async function openAdmin(page: Page, lang: Lang) {
  await page.goto('/');
  const link = page.getByRole('link', { name: TEXT[lang].link, exact: true });
  // Fails within the expect timeout if the session was lost (see the file comment); the test retries.
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/admin$/);
  await showInLanguage(page, lang);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(TEXT[lang].title);
  await expect(usersRegion(page, lang).getByRole('listitem').first()).toBeVisible();
}

const usersRegion = (page: Page, lang: Lang) =>
  page.getByRole('region', { name: TEXT[lang].users });

async function fillNewUser(
  page: Page,
  lang: Lang,
  {
    username,
    pin,
    pinConfirm = pin,
    grownUp = false,
    norwegian = false,
  }: { username: string; pin: string; pinConfirm?: string; grownUp?: boolean; norwegian?: boolean },
) {
  const t = TEXT[lang];
  await page.getByLabel(t.username).fill(username);
  await page.getByRole('radio', { name: grownUp ? t.grownUp : t.kid }).check();
  await page.getByLabel(t.pin).fill(pin);
  await page.getByLabel(t.pinConfirm).fill(pinConfirm);
  if (norwegian) await page.getByRole('radio', { name: t.norwegian }).check();
  await page.getByRole('button', { name: t.create }).click();
}

for (const [lang, locale] of [
  ['en', 'en-US'],
  ['nb', 'nb-NO'],
] as const) {
  test.describe(`admin console (${lang})`, () => {
    test.use({ locale });
    test.setTimeout(90_000);

    test('admin creates a kid, who can then sign in', async ({ page, pageErrors }) => {
      const t = TEXT[lang];
      await signInAsAdmin(page);
      await openAdmin(page, lang);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);

      // Every user, sorted by username, with a translated role and a localised date.
      const names = await usersRegion(page, lang).locator('li > p').allInnerTexts();
      expect(names.length).toBeGreaterThan(0);
      expect(names).toEqual([...names].sort());
      const firstTime = usersRegion(page, lang).locator('time').first();
      const formatted = await firstTime.evaluate(
        (el, l) =>
          new Intl.DateTimeFormat(l, { dateStyle: 'medium' }).format(
            new Date((el as unknown as { dateTime: string }).dateTime),
          ),
        lang,
      );
      await expect(firstTime).toHaveText(formatted);
      await expect(usersRegion(page, lang)).toContainText(t.grownUp);

      const kid = uniqueUsername('kid');
      const created = page.waitForResponse(
        (r) => r.url().endsWith('/api/admin/users') && r.request().method() === 'POST',
      );
      await fillNewUser(page, lang, { username: kid.toUpperCase(), pin: '4321', norwegian: true });
      const res = await created;
      expect(res.status()).toBe(201);
      const body = await res.text();
      expect(body).not.toMatch(/pbkdf2|pin_?hash|4321/i);
      expect(JSON.parse(body)).toMatchObject({
        user: { username: kid, role: 'learner', language: 'nb' },
      });

      await expect(page.getByRole('status')).toHaveText(t.created(kid));
      const card = usersRegion(page, lang).getByRole('listitem').filter({ hasText: kid });
      await expect(card).toContainText(t.kid);
      await expect(card).toContainText('Norsk (bokmål)');

      // The list from the API has no PINs or hashes either.
      const list = await page.request.get('/api/admin/users');
      expect(list.status()).toBe(200);
      const listText = await list.text();
      expect(listText).not.toMatch(/pbkdf2|pin_?hash/i);
      expect(listText).toContain(`"username":"${kid}"`);

      // Back home, sign out, sign in as the new kid with the form.
      await page.getByRole('link', { name: t.back }).click();
      await page.getByRole('button', { name: LABELS.signOut }).click();
      await expect(page).toHaveURL(/\/login$/);
      await page.getByLabel(LABELS.username).fill(kid);
      await page.getByLabel(LABELS.pin).fill('4321');
      await page.getByRole('button', { name: LABELS.signIn }).click();
      // The kid was created with Norwegian, and their stored language wins (ENH-0005).
      await expect(page.getByRole('main')).toContainText(TEXT.nb.greeting(kid));
      await expect(page.locator('html')).toHaveAttribute('lang', 'nb');
      await expect(page.getByRole('link', { name: t.link, exact: true })).toHaveCount(0);
      expect(pageErrors).toEqual([]);
    });

    test('the form checks PIN length, repeated PIN and username before sending', async ({
      page,
    }) => {
      const t = TEXT[lang];
      await signInAsAdmin(page);
      await openAdmin(page, lang);
      let sent = 0;
      page.on('request', (r) => {
        if (r.url().endsWith('/api/admin/users') && r.method() === 'POST') sent += 1;
      });

      await fillNewUser(page, lang, { username: 'pappa', pin: '12345', grownUp: true });
      await expect(page.getByText(t.adminPin)).toBeVisible();
      await expect(page.getByLabel(t.pin)).toBeFocused();

      await fillNewUser(page, lang, { username: 'pappa', pin: '4321', pinConfirm: '4322' });
      await expect(page.getByText(t.mismatch)).toBeVisible();

      await fillNewUser(page, lang, { username: 'p!', pin: '4321' });
      await expect(page.getByText(t.usernameInvalid)).toBeVisible();
      await expect(page.getByLabel(t.username)).toBeFocused();
      expect(sent).toBe(0);
    });

    test('a taken username (any case) shows "taken" and stores nothing', async ({ page }) => {
      const t = TEXT[lang];
      const creds = await signInAsAdmin(page);
      await openAdmin(page, lang);
      const before = await usersRegion(page, lang).getByRole('listitem').count();

      await fillNewUser(page, lang, { username: creds.username.toUpperCase(), pin: '4321' });
      await expect(page.getByLabel(t.username)).toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByText(t.taken)).toBeVisible();
      await expect(usersRegion(page, lang).getByRole('listitem')).toHaveCount(before);
    });
  });
}

test.describe('admin API', () => {
  test.setTimeout(90_000);

  test('validates on the server: 400 VALIDATION and 409 USERNAME_TAKEN', async ({ page }) => {
    const creds = await signInAsAdmin(page);
    const shortAdminPin = await postJson(page.request, '/api/admin/users', {
      username: uniqueUsername('short'),
      pin: '12345',
      role: 'admin',
      language: 'en',
    });
    expect(shortAdminPin.status()).toBe(400);
    expect(await errorCode(shortAdminPin)).toBe('VALIDATION');

    const taken = await postJson(page.request, '/api/admin/users', {
      username: creds.username.toUpperCase(),
      pin: '4321',
      role: 'learner',
      language: 'en',
    });
    expect(taken.status()).toBe(409);
    expect(await errorCode(taken)).toBe('USERNAME_TAKEN');
  });
});

test.describe('not an admin', () => {
  test('a learner sees no Admin link, /admin goes home, the API answers 403', async ({ page }) => {
    await loginViaApi(page, requireCredentials('learner'));
    await page.goto('/');
    await expect(page.getByRole('button', { name: LABELS.signOut })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);

    await page.goto('/admin');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('button', { name: LABELS.signOut })).toBeVisible();

    const list = await page.request.get('/api/admin/users');
    expect(list.status()).toBe(403);
    expect(await errorCode(list)).toBe('FORBIDDEN');
    const create = await postJson(page.request, '/api/admin/users', {
      username: uniqueUsername('nope'),
      pin: '4321',
      role: 'learner',
      language: 'en',
    });
    expect(create.status()).toBe(403);
    expect(await errorCode(create)).toBe('FORBIDDEN');
  });

  test('signed out: /admin goes to the login page and the API answers 401', async ({ page }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel(LABELS.username)).toBeVisible();

    const list = await page.request.get('/api/admin/users');
    expect(list.status()).toBe(401);
    expect(await errorCode(list)).toBe('AUTH_REQUIRED');
    const create = await postJson(page.request, '/api/admin/users', {
      username: uniqueUsername('nope'),
      pin: '4321',
      role: 'learner',
      language: 'en',
    });
    expect(create.status()).toBe(401);
    expect(await errorCode(create)).toBe('AUTH_REQUIRED');
  });
});

test.describe('admin console on a phone (375 px)', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test.setTimeout(90_000);

  test('fits the screen and every control is big enough to tap', async ({ page }) => {
    await signInAsAdmin(page);
    await page.goto('/');
    const link = page.getByRole('link', { name: 'Admin', exact: true });
    await expect(link).toBeVisible();
    const linkBox = await link.boundingBox();
    expect(linkBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await link.click();
    await expect(usersRegion(page, 'en').getByRole('listitem').first()).toBeVisible();

    const t = TEXT.en;
    const radioLabels = page.locator('label.choice__option');
    const targets = [
      page.getByLabel(t.username),
      page.getByLabel(t.pin),
      page.getByLabel(t.pinConfirm),
      page.getByRole('button', { name: t.create }),
      page.getByRole('link', { name: t.back }),
      ...(await radioLabels.all()),
    ];
    expect(await radioLabels.count()).toBe(4);
    for (const target of targets) {
      const box = await target.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    }
    for (const label of [t.pin, t.pinConfirm]) {
      await expect(page.getByLabel(label)).toHaveAttribute('inputmode', 'numeric');
    }
    const overflow = await page.evaluate(() => {
      const el = (globalThis as unknown as BrowserDoc).document.documentElement;
      return el.scrollWidth - el.clientWidth;
    });
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe('admin console with the keyboard only', () => {
  test.setTimeout(90_000);

  test('create a grown-up without a mouse', async ({ page }) => {
    await signInAsAdmin(page);
    await page.goto('/');
    const link = page.getByRole('link', { name: 'Admin', exact: true });
    await expect(link).toBeVisible();
    await link.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/admin$/);
    await expect(usersRegion(page, 'en').getByRole('listitem').first()).toBeVisible();

    const t = TEXT.en;
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab');
      if (await page.getByLabel(t.username).evaluate(isFocused)) break;
    }
    await expect(page.getByLabel(t.username)).toBeFocused();
    const name = uniqueUsername('grown');
    await page.keyboard.type(name);

    await page.keyboard.press('Tab');
    await expect(page.getByRole('radio', { name: t.kid })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('radio', { name: t.grownUp })).toBeChecked();

    await page.keyboard.press('Tab');
    await expect(page.getByLabel(t.pin)).toBeFocused();
    await page.keyboard.type('13579246');
    await page.keyboard.press('Tab');
    await expect(page.getByLabel(t.pinConfirm)).toBeFocused();
    await page.keyboard.type('13579246');

    await page.keyboard.press('Tab');
    await expect(page.getByRole('radio', { name: 'English' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: t.create })).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(page.getByRole('status')).toHaveText(t.created(name));
    await expect(
      usersRegion(page, 'en').getByRole('listitem').filter({ hasText: name }),
    ).toContainText(t.grownUp);
  });
});

test.describe('admin console accessibility', () => {
  test.setTimeout(90_000);

  test('has no serious accessibility problems, also with form errors', async ({ page }) => {
    await signInAsAdmin(page);
    await openAdmin(page, 'en');
    await expectNoA11yViolations(page);

    await page.getByRole('button', { name: TEXT.en.create }).click();
    await expect(page.getByLabel(TEXT.en.username)).toHaveAttribute('aria-invalid', 'true');
    await expectNoA11yViolations(page);
  });
});
