import { test, expect, type Page } from './fixtures';
import { deleteJson, postJson } from './helpers/api';
import { LABELS, loginViaApi, loginViaUi, logout, requireCredentials } from './helpers/auth';
import { isLocalTarget, uniqueUsername } from './helpers/env';
import { expectWholeWords } from './helpers/words';

/**
 * ENH-0006 + ENH-0009: a kid asks for an account on /request, a grown-up approves (or rejects)
 * it on /admin, and only then can the kid sign in.
 *
 * LOCAL / CI ONLY: the public request endpoint allows 3 requests per client per hour. Locally
 * every test gets its own made-up client address (e2e/fixtures.ts); on staging the Cloudflare
 * edge overwrites it, so three device projects would lock the runner out. The rules (limit,
 * 20 pending, 30-day expiry) are covered by src/worker/routes/account-requests.test.ts.
 * Each test cleans up its own request and user.
 */

test.skip(!isLocalTarget(), 'request rate limit: local targets only');

const PIN = '4826';

type BrowserDoc = {
  document: {
    documentElement: { scrollWidth: number; clientWidth: number; style: { fontSize: string } };
  };
};

/** Fills /request in English and sends it. */
async function askForAccount(page: Page, username: string) {
  await page.goto('/login');
  await page.getByRole('link', { name: 'No account? Ask for one' }).click();
  await expect(page).toHaveURL(/\/request$/);
  await expect(page.getByText('Use a nickname, not your real name')).toBeVisible();
  await page.getByLabel('Nickname').fill(username);
  await page.getByLabel('PIN', { exact: true }).fill(PIN);
  await page.getByLabel('Type the PIN again').fill(PIN);
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Your request was sent. A grown-up must approve it before you can sign in.',
  );
}

async function openRequestsAsAdmin(page: Page) {
  await loginViaApi(page, requireCredentials('admin'));
  await page.goto('/admin');
  return page.getByRole('region', { name: /^Requests \(\d+\)$/ });
}

/** Removes what a test left behind (request or user), whatever happened. */
async function cleanUp(page: Page, username: string) {
  await page.context().clearCookies();
  await loginViaApi(page, requireCredentials('admin'));
  const requests = (await (await page.request.get('/api/admin/requests')).json()) as {
    requests: { id: number; username: string }[];
  };
  for (const r of requests.requests.filter((r) => r.username === username)) {
    await postJson(page.request, `/api/admin/requests/${r.id}/reject`, {});
  }
  const users = (await (await page.request.get('/api/admin/users')).json()) as {
    users: { id: number; username: string }[];
  };
  for (const u of users.users.filter((u) => u.username === username)) {
    await deleteJson(page.request, `/api/admin/users/${u.id}`);
  }
}

test('kid asks, admin approves, kid signs in with their own PIN', async ({ page, pageErrors }) => {
  const username = uniqueUsername('ask');
  try {
    await askForAccount(page, username);

    // Not approved yet: the normal "wrong username or PIN".
    await loginViaUi(page, { username, pin: PIN });
    await expect(page.getByRole('alert')).toHaveText('Wrong username or PIN. Try again.');

    const requests = await openRequestsAsAdmin(page);
    const card = requests.getByRole('listitem').filter({ hasText: username });
    await expect(card).toContainText('today');
    await card.getByRole('button', { name: `Approve ${username}` }).click();
    // ENH-0023: the "give this to your child" card, closed with the keyboard.
    const status = page.locator('main').getByRole('status');
    await expect(status.getByText(username, { exact: true })).toBeVisible();
    await expect(status).toContainText(
      `Tell ${username} they can sign in now with the PIN they chose.`,
    );
    await expect(page.locator('.child-card__close')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(status).toBeEmpty();
    await expect(page.locator('#admin-requests')).toBeFocused();
    await expect(card).toHaveCount(0);
    await expect(
      page.getByRole('region', { name: 'Users' }).getByText(username, { exact: true }),
    ).toBeVisible();

    await logout(page);
    await loginViaUi(page, { username, pin: PIN });
    await expect(page.getByRole('button', { name: LABELS.signOut })).toBeVisible();
    await expect(page.getByRole('main')).toContainText(`Ahoy, ${username}!`);
    expect(pageErrors).toEqual([]);
  } finally {
    await cleanUp(page, username);
  }
});

test('admin rejects after confirming; the kid still cannot sign in', async ({
  page,
  pageErrors,
}) => {
  const username = uniqueUsername('ask');
  try {
    await askForAccount(page, username);
    const requests = await openRequestsAsAdmin(page);
    const card = requests.getByRole('listitem').filter({ hasText: username });

    await card.getByRole('button', { name: `Reject ${username}` }).click();
    const dialog = page.getByRole('dialog', { name: `Reject the request from ${username}?` });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(card).toHaveCount(1);

    await card.getByRole('button', { name: `Reject ${username}` }).click();
    await dialog.getByRole('button', { name: 'Yes, reject' }).click();
    await expect(requests).toContainText(`The request from ${username} was removed.`);
    await expect(card).toHaveCount(0);

    await logout(page);
    const res = await postJson(page.request, '/api/auth/login', { username, pin: PIN });
    expect(res.status()).toBe(401);
    expect(pageErrors).toEqual([]);
  } finally {
    await cleanUp(page, username);
  }
});

test('/request: no sideways scroll at 320 px and 200% text, targets >= 44 px, whole words', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'phone layout check');
  for (const lang of ['en', 'nb', 'fr'] as const) {
    await page.goto('/request');
    await page
      .getByRole('button', { name: { en: 'English', nb: 'Norsk (bokmål)', fr: 'Français' }[lang] })
      .click();
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.evaluate(() => {
      (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
    });
    const { scrollWidth, clientWidth } = await page.evaluate(() => {
      const el = (globalThis as unknown as BrowserDoc).document.documentElement;
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
    });
    expect(scrollWidth, `${lang}: page wider than the screen`).toBeLessThanOrEqual(clientWidth);
    const main = page.getByRole('main');
    for (const target of [
      ...(await main.locator('input:not([type="radio"])').all()),
      ...(await main.getByRole('button').all()),
      ...(await main.getByRole('link').all()),
      ...(await main.locator('label.choice__option').all()),
    ]) {
      const box = (await target.boundingBox())!;
      expect(box.height, `${lang}: touch target >= 44 px`).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width, `${lang}: on screen`).toBeLessThanOrEqual(320);
    }
    // BUG-0025: "Engl|ish", "Sen|d" split mid-word; cards and buttons wrap between words.
    await expectWholeWords(
      page,
      `/request (${lang}, 320 px, 200% text)`,
      'h1, h2, .language-switcher button, .field label, .choice legend, .choice__option, .button',
    );
  }
});
