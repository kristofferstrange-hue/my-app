import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { deleteJson, errorCode, patchJson, postJson } from './helpers/api';
import { LABELS, loginViaApi, requireCredentials } from './helpers/auth';
import { expectButtonsFit } from './helpers/layout';
import { expectWholeWords } from './helpers/words';
import {
  isLocalTarget,
  isProductionTarget,
  uniqueUsername,
  type TestCredentials,
} from './helpers/env';

/**
 * Admin console: see all users and create a new user (ENH-0007).
 *
 * Writes users and sessions, so it skips on production. Locally it uses the seed admin and
 * learner; on staging the E2E_ADMIN_* / E2E_LEARNER_* accounts (TASK-0013).
 *
 * The only spec that deletes the local admins (`e2e/setup-redeem.spec.ts`) runs in the
 * `zero-admin` project after every device project has finished (BUG-0004, BUG-0011,
 * TASK-0019), so the admin and its sessions stay put during this file. No retries needed.
 */

test.skip(isProductionTarget(), 'creates users (writes data)');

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
    tellPin: "Tell your child the PIN you chose. We can't show it again.",
    passOnPin: "Pass on the PIN you chose. We can't show it again.",
    close: 'Close',
    taken: 'That username is taken',
    adminPin: "A grown-up's PIN must be 6 to 8 numbers.",
    mismatch: 'The two PINs are not the same. Type them again.',
    usernameInvalid: 'Use 3 to 20 letters (a-z), numbers, - or _.',
    greeting: (name: string) => `Ahoy, ${name}!`,
    edit: (name: string) => `Edit ${name}`,
    del: (name: string) => `Delete ${name}`,
    unlock: (name: string) => `Unlock ${name}`,
    newPin: /^new pin$/i,
    newPinConfirm: /^type the new pin again$/i,
    save: /^save$/i,
    saved: (name: string) => `Changes for ${name} saved.`,
    locked: 'Locked (15 min)',
    unlocked: (name: string) => `${name} can sign in again.`,
    deleteTitle: (name: string) => `Delete ${name}?`,
    deleteBody: (name: string) =>
      `${name} and all of their progress will be lost. This can't be undone.`,
    yesDelete: /^yes, delete$/i,
    cancel: /^cancel$/i,
    deleted: (name: string) => `${name} was deleted.`,
    cannotDeleteSelf: "You can't delete your own account.",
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
    tellPin: 'Fortell barnet PIN-koden du valgte. Vi kan ikke vise den igjen.',
    passOnPin: 'Gi videre PIN-koden du valgte. Vi kan ikke vise den igjen.',
    close: 'Lukk',
    taken: 'Det brukernavnet er tatt',
    adminPin: 'PIN-koden til en voksen må være 6 til 8 tall.',
    mismatch: 'De to PIN-kodene er ikke like. Skriv dem igjen.',
    usernameInvalid: 'Bruk 3 til 20 bokstaver (a-z), tall, - eller _.',
    greeting: (name: string) => `Ohoi, ${name}!`,
    edit: (name: string) => `Endre ${name}`,
    del: (name: string) => `Slett ${name}`,
    unlock: (name: string) => `Lås opp ${name}`,
    newPin: /^ny pin-kode$/i,
    newPinConfirm: /^skriv den nye pin-koden igjen$/i,
    save: /^lagre$/i,
    saved: (name: string) => `Endringene for ${name} er lagret.`,
    locked: 'Låst (15 min)',
    unlocked: (name: string) => `${name} kan logge inn igjen.`,
    deleteTitle: (name: string) => `Slette ${name}?`,
    deleteBody: (name: string) => `${name} og all fremgangen blir borte. Dette kan ikke angres.`,
    yesDelete: /^ja, slett$/i,
    cancel: /^avbryt$/i,
    deleted: (name: string) => `${name} er slettet.`,
    cannotDeleteSelf: 'Du kan ikke slette din egen konto.',
  },
};

/** Creates a kid through the API (as the signed-in admin) and returns the username. */
async function createKidViaApi(page: Page, pin = '4321'): Promise<string> {
  const username = uniqueUsername('kid');
  const res = await postJson(page.request, '/api/admin/users', {
    username,
    pin,
    role: 'learner',
    language: 'en',
  });
  expect(res.status()).toBe(201);
  return username;
}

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

/** API login as the test admin (seed admin locally). */
async function signInAsAdmin(page: Page): Promise<TestCredentials> {
  const creds = requireCredentials('admin');
  await loginViaApi(page, creds);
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
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/admin$/);
  await showInLanguage(page, lang);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(TEXT[lang].title);
  await expect(usersRegion(page, lang).getByRole('listitem').first()).toBeVisible();
}

const usersRegion = (page: Page, lang: Lang) =>
  page.getByRole('region', { name: TEXT[lang].users });

/** ENH-0023: the card names the user and says to pass on the PIN; Close has the focus. */
async function expectChildCard(page: Page, lang: Lang, username: string, role: string) {
  const status = page.getByRole('status');
  const { grownUp, passOnPin, tellPin } = TEXT[lang];
  const text = role === grownUp ? passOnPin : tellPin;
  await expect(status.locator('p')).toHaveText([username, role, text]);
  await expect(page.getByRole('button', { name: TEXT[lang].close, exact: true })).toBeFocused();
}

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

      // ENH-0023: the "give this to your child" card, without the PIN.
      await expectChildCard(page, lang, kid, t.kid);
      await expect(page.getByLabel(t.pin)).toHaveValue('');
      await expect(page.getByLabel(t.pinConfirm)).toHaveValue('');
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

    // ENH-0008
    test("admin resets a kid's PIN: the kid's session ends and the new PIN works", async ({
      page,
      browser,
      baseURL,
      pageErrors,
    }) => {
      const t = TEXT[lang];
      await signInAsAdmin(page);
      const kid = await createKidViaApi(page, '4321');

      // The kid is signed in on another device.
      const kidDevice = await browser.newContext({ baseURL });
      const kidLogin = await postJson(kidDevice.request, '/api/auth/login', {
        username: kid,
        pin: '4321',
      });
      expect(kidLogin.status()).toBe(200);
      expect((await kidDevice.request.get('/api/me')).status()).toBe(200);

      await openAdmin(page, lang);
      await page.getByRole('button', { name: t.edit(kid) }).click();
      const dialog = page.getByRole('dialog', { name: t.edit(kid) });
      await expect(dialog).toBeVisible();
      await dialog.getByLabel(t.newPin).fill('8642');
      await dialog.getByLabel(t.newPinConfirm).fill('8642');
      const saved = page.waitForResponse(
        (r) => r.url().includes('/api/admin/users/') && r.request().method() === 'PATCH',
      );
      await dialog.getByRole('button', { name: t.save }).click();
      const res = await saved;
      expect(res.status()).toBe(200);
      expect(await res.text()).not.toMatch(/pbkdf2|pin_?hash|8642/i);
      await expect(dialog).toHaveCount(0);
      await expect(usersRegion(page, lang)).toContainText(t.saved(kid));

      // All the kid's sessions are gone, the old PIN fails.
      expect((await kidDevice.request.get('/api/me')).status()).toBe(401);
      await kidDevice.close();
      const oldPin = await postJson(page.request, '/api/auth/login', {
        username: kid,
        pin: '4321',
      });
      expect(oldPin.status()).toBe(401);

      // Sign out and sign in as the kid with the new PIN through the form.
      await page.getByRole('link', { name: t.back }).click();
      await page.getByRole('button', { name: LABELS.signOut }).click();
      await expect(page).toHaveURL(/\/login$/);
      await page.getByLabel(LABELS.username).fill(kid);
      await page.getByLabel(LABELS.pin).fill('8642');
      await page.getByRole('button', { name: LABELS.signIn }).click();
      await expect(page.getByRole('main')).toContainText(TEXT.en.greeting(kid));
      expect(pageErrors).toEqual([]);
    });

    test('Delete asks first; Escape keeps the user, "Yes, delete" removes them', async ({
      page,
    }) => {
      const t = TEXT[lang];
      const creds = await signInAsAdmin(page);
      const kid = await createKidViaApi(page);
      await openAdmin(page, lang);
      const card = usersRegion(page, lang).getByRole('listitem').filter({ hasText: kid });
      await expect(card).toHaveCount(1);

      await page.getByRole('button', { name: t.del(kid) }).click();
      const dialog = page.getByRole('dialog', { name: t.deleteTitle(kid) });
      await expect(dialog).toContainText(t.deleteBody(kid));
      // The safe choice has the focus; Escape closes without deleting.
      await expect(dialog.getByRole('button', { name: t.cancel })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole('button', { name: t.del(kid) })).toBeFocused();
      await expect(card).toHaveCount(1);

      await page.getByRole('button', { name: t.del(kid) }).click();
      const deleted = page.waitForResponse(
        (r) => r.url().includes('/api/admin/users/') && r.request().method() === 'DELETE',
      );
      await dialog.getByRole('button', { name: t.yesDelete }).click();
      expect((await deleted).status()).toBe(204);
      await expect(card).toHaveCount(0);
      await expect(usersRegion(page, lang)).toContainText(t.deleted(kid));
      expect(await (await page.request.get('/api/admin/users')).text()).not.toContain(
        `"username":"${kid}"`,
      );

      // Deleting yourself is refused with a friendly message, and nothing changes.
      await page.getByRole('button', { name: t.del(creds.username) }).click();
      const self = page.getByRole('dialog', { name: t.deleteTitle(creds.username) });
      await self.getByRole('button', { name: t.yesDelete }).click();
      await expect(self.getByRole('alert')).toHaveText(t.cannotDeleteSelf);
      await self.getByRole('button', { name: t.cancel }).click();
      await expect(
        usersRegion(page, lang).getByRole('listitem').filter({ hasText: creds.username }),
      ).not.toHaveCount(0);
    });
  });
}

test.describe('admin unlocks a locked kid (ENH-0008)', () => {
  // Five wrong PINs on purpose: local targets only, like e2e/lockout.spec.ts.
  test.skip(!isLocalTarget(), 'lockout tests run against local targets only');
  test.setTimeout(90_000);

  test('"Locked (15 min)" shows in the list and Unlock lets the kid sign in', async ({ page }) => {
    const t = TEXT.en;
    await signInAsAdmin(page);
    const kid = await createKidViaApi(page, '4321');
    for (let i = 0; i < 5; i++) {
      const res = await postJson(page.request, '/api/auth/login', { username: kid, pin: '0000' });
      expect(res.status()).toBe(401);
    }
    // The wrong tries went through this browser's cookie jar; sign in again so the test does
    // not depend on how the login route treats an existing session on failure.
    await signInAsAdmin(page);
    await openAdmin(page, 'en');
    const card = usersRegion(page, 'en').getByRole('listitem').filter({ hasText: kid });
    await expect(card).toContainText(t.locked);

    await page.getByRole('button', { name: t.unlock(kid) }).click();
    await expect(usersRegion(page, 'en')).toContainText(t.unlocked(kid));
    await expect(card).not.toContainText(t.locked);
    await expect(page.getByRole('button', { name: t.unlock(kid) })).toHaveCount(0);
    const login = await postJson(page.request, '/api/auth/login', { username: kid, pin: '4321' });
    expect(login.status()).toBe(200);
  });
});

test.describe('admin API', () => {
  test.setTimeout(90_000);

  test('edit and delete: 404 for an unknown id, 400 for a promotion without a PIN', async ({
    page,
  }) => {
    await signInAsAdmin(page);
    for (const res of [
      await patchJson(page.request, '/api/admin/users/999999999', { language: 'nb' }),
      await deleteJson(page.request, '/api/admin/users/999999999'),
    ]) {
      expect(res.status()).toBe(404);
      expect(await errorCode(res)).toBe('NOT_FOUND');
    }
    const list = await page.request.get('/api/admin/users');
    const { users } = (await list.json()) as { users: { id: number; role: string }[] };
    const learner = users.find((u) => u.role === 'learner');
    expect(learner).toBeDefined();
    const promote = await patchJson(page.request, `/api/admin/users/${learner?.id}`, {
      role: 'admin',
    });
    expect(promote.status()).toBe(400);
    expect(await errorCode(promote)).toBe('VALIDATION');
  });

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

    // ENH-0008: a learner cannot edit or delete anyone (not even an unknown id: 403 first).
    for (const res of [
      await patchJson(page.request, '/api/admin/users/1', { pin: '0000' }),
      await deleteJson(page.request, '/api/admin/users/1'),
      await postJson(page.request, '/api/admin/users/1/unlock', {}),
    ]) {
      expect(res.status()).toBe(403);
      expect(await errorCode(res)).toBe('FORBIDDEN');
    }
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
    // 2 roles + 3 languages (ENH-0041: Français is offered in the New user form).
    expect(await radioLabels.count()).toBe(5);
    // ENH-0008: the per-user buttons too.
    const cardButtons = await usersRegion(page, 'en')
      .getByRole('listitem')
      .first()
      .getByRole('button')
      .all();
    expect(cardButtons.length).toBeGreaterThanOrEqual(2);
    for (const target of [...targets, ...cardButtons]) {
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

    // ENH-0023: the card has the focus on Close; closing goes back to the username field.
    await expectChildCard(page, 'en', name, t.grownUp);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status')).toBeEmpty();
    await expect(page.getByLabel(t.username)).toBeFocused();
    await expect(
      usersRegion(page, 'en').getByRole('listitem').filter({ hasText: name }),
    ).toContainText(t.grownUp);
  });

  test('the edit dialog keeps the focus inside, closes with Escape and returns the focus', async ({
    page,
  }) => {
    const t = TEXT.en;
    await signInAsAdmin(page);
    const kid = await createKidViaApi(page);
    await openAdmin(page, 'en');
    const edit = page.getByRole('button', { name: t.edit(kid) });
    await edit.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: t.edit(kid) });
    await expect(dialog).toBeVisible();

    // Tab through more stops than the dialog has: the focus never lands on the page behind it.
    // (When Tab passes the last control, Chrome may hand the focus to the browser itself for a
    // moment; then `activeElement` is <body>, which is fine.)
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab');
      const inside = await dialog.evaluate((el) => {
        const doc = (
          globalThis as unknown as { document: { activeElement: unknown; body: unknown } }
        ).document;
        const active = doc.activeElement;
        return (
          active === doc.body ||
          (el as unknown as { contains(n: unknown): boolean }).contains(active)
        );
      });
      expect(inside, `focus after ${i + 1} tabs`).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(edit).toBeFocused();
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

  test('the edit and delete dialogs have no serious accessibility problems', async ({ page }) => {
    const t = TEXT.en;
    const creds = await signInAsAdmin(page);
    await openAdmin(page, 'en');
    await page.getByRole('button', { name: t.edit(creds.username) }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectNoA11yViolations(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: t.del(creds.username) }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectNoA11yViolations(page);
  });
});

/** ENH-0023: the card at 320 px with 200% text, with the longest nickname. All answers are mocked. */
test.describe('"give this to your child" card with large text (ENH-0023)', () => {
  test.setTimeout(90_000);
  const NAME = 'wwwwwwwwwwwwwwwwwwww'; // 20 characters, the widest letter
  const NOW = Date.UTC(2026, 11, 28, 9);
  const WORDS = '.child-card__role, .child-card__text, .child-card__close';

  for (const [lang, button] of [
    ['en', 'English'],
    ['nb', 'Norsk (bokmål)'],
    ['fr', 'Français'],
  ] as const) {
    test(`all three texts fit and pass axe (${lang})`, async ({ page, pageErrors }) => {
      const createdAt = new Date(NOW).toISOString();
      const user = { username: NAME, role: 'learner', language: lang, createdAt };
      await page.clock.setFixedTime(NOW);
      await page.route('**/api/me', (route) =>
        route.request().method() === 'PATCH' ? route.abort() : route.fallback(),
      );
      await page.route('**/api/admin/users', (route) =>
        route.request().method() === 'POST'
          ? route.fulfill({
              status: 201,
              json: {
                user: {
                  ...user,
                  id: 900001,
                  role: (route.request().postDataJSON() as { role: string }).role,
                },
              },
            })
          : route.fallback(),
      );
      await page.route('**/api/admin/requests', (route) =>
        route.fulfill({
          status: 200,
          json: { requests: [{ id: 900002, username: NAME, language: lang, createdAt }] },
        }),
      );
      await page.route('**/api/admin/requests/900002/approve', (route) =>
        route.fulfill({ status: 201, json: { user: { ...user, id: 900002 } } }),
      );
      await signInAsAdmin(page);
      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto('/admin');
      await page.getByRole('button', { name: button }).first().click();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await page.evaluate(() => {
        (
          globalThis as unknown as {
            document: { documentElement: { style: { fontSize: string } } };
          }
        ).document.documentElement.style.fontSize = '200%';
      });

      async function expectCardFits(what: string) {
        const label = `${what} (${lang}, 320 px, 200%)`;
        await expect(page.locator('.child-card__name')).toHaveText(NAME);
        await expect(page.locator('.child-card__close')).toBeFocused();
        await expectWholeWords(page, label, WORDS);
        await expectButtonsFit(page, label, '.child-card__close', 320);
        // The nickname may break, but nothing spills out of the card.
        const spill = await page.locator('.child-card, .child-card p').evaluateAll((els) =>
          els.map((el) => {
            const e = el as unknown as { scrollWidth: number; clientWidth: number };
            return e.scrollWidth - e.clientWidth;
          }),
        );
        expect(Math.max(...spill), `${label}: spills`).toBeLessThanOrEqual(0);
        await expectNoA11yViolations(page);
      }

      // Keyboard, not a tap: with 200% text the phone emulation can keep a zoomed view.
      await page.locator('.admin-request .button--primary').press('Enter');
      await expectCardFits('approved');
      await page.locator('#new-user-username').fill(NAME);
      await page.locator('#new-user-pin').fill('4321');
      await page.locator('#new-user-pin-confirm').fill('4321');
      await page.locator('#new-user-pin-confirm').press('Enter');
      await expect(page.locator('.child-card__text')).not.toContainText(NAME);
      await expectCardFits('created');
      const kidText = await page.locator('.child-card__text').innerText();
      await page.locator('input[name="role"][value="admin"]').check();
      await page.locator('#new-user-username').fill(NAME);
      await page.locator('#new-user-pin').fill('432156');
      await page.locator('#new-user-pin-confirm').fill('432156');
      await page.locator('#new-user-pin-confirm').press('Enter');
      await expect(page.locator('.child-card__text')).not.toHaveText(kidText);
      await expectCardFits('created, grown-up');
      expect(pageErrors).toEqual([]);
    });
  }
});
