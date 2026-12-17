import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures';
import { expectNoA11yViolations, waitForAnimationsToFinish } from './helpers/a11y';
import { deleteJson, errorCode, postJson } from './helpers/api';
import { loginViaApi, logout } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';
import { expectButtonsFit } from './helpers/layout';
import { signInAsAdmin } from './helpers/seed';
import { expectWholeWords } from './helpers/words';

/**
 * "Tell us" (ENH-0057): a signed-in kid sends a bug or an idea from any signed-in page, without
 * leaving it; the parent sees it under "Reports (N)" on the admin page, copies everything and
 * marks it done.
 *
 * - A kid sends a bug report mid-round in Math: Escape and Cancel keep the round (same question,
 *   same progress), focus goes back to "Tell us", the report is stored with the game's context.
 * - The admin sees it, "Copy all" puts it on the clipboard, "Done" removes it.
 * - The 6th report within an hour gets the friendly "a lot of reports" text (real server).
 * - Large text: at 320 px with 200% text, in en, nb and fr, the button, the dialog in every state
 *   (both kinds, the hint, "1 character left", the rate-limit and box-full texts, the thanks) and
 *   the admin list fit, words whole. The box-full and admin-list states come from mocked answers,
 *   so no test fills the real box (other specs run in parallel). The page clock is pinned.
 *
 * PRIVACY: every message here is made up. Never copy real report text from staging into a spec.
 * Creates kids and reports (each kid is deleted afterwards, which deletes its reports), so it
 * skips on production.
 */

test.skip(isProductionTarget(), 'creates kids and reports');
test.describe.configure({ timeout: 90_000 });

type Lang = 'en' | 'nb' | 'fr';
const LANGS: readonly Lang[] = ['en', 'nb', 'fr'];

/** Seeds start on a real date, so nothing in the app sees 1970. */
const SEED = Date.UTC(2026, 11, 17, 9);
const NNBSP = '\u202f';
const NBSP = '\u00a0';

const TEXT = {
  en: {
    button: 'Tell us',
    bug: 'Something is wrong',
    idea: 'I have an idea',
    message: 'What happened? What is your idea?',
    send: 'Send',
    cancel: 'Cancel',
    close: 'Close',
    hint: 'Pick one and write a few words.',
    thanks: 'Thanks! A grown-up will read it.',
    rateLimited: 'You have sent a lot of reports. Try again later.',
    full: 'The report box is full. Ask a grown-up to read the reports.',
    left: (n: number) => `${n} character${n === 1 ? '' : 's'} left`,
    reports: (n: number) => `Reports (${n})`,
    empty: 'No reports right now.',
    copyAll: 'Copy all',
    copied: 'Copied',
    done: (name: string) => `Done: remove the report from ${name}`,
  },
  nb: {
    button: 'Si fra',
    bug: 'Noe er feil',
    idea: 'Jeg har en idé',
    message: 'Hva skjedde? Hva er ideen din?',
    send: 'Send',
    cancel: 'Avbryt',
    close: 'Lukk',
    hint: 'Velg én og skriv noen ord.',
    thanks: 'Takk! En voksen skal lese det.',
    rateLimited: 'Du har sendt mange meldinger. Prøv igjen senere.',
    full: 'Meldingsboksen er full. Be en voksen om å lese meldingene.',
    left: (n: number) => `${n} tegn igjen`,
    reports: (n: number) => `Meldinger (${n})`,
    empty: 'Ingen meldinger nå.',
    copyAll: 'Kopier alle',
    copied: 'Kopiert',
    done: (name: string) => `Ferdig: fjern meldingen fra ${name}`,
  },
  fr: {
    button: 'Dis-nous',
    bug: 'Quelque chose ne marche pas',
    idea: 'J’ai une idée',
    message: `Qu’est-ce qui s’est passé${NNBSP}? Quelle est ton idée${NNBSP}?`,
    send: 'Envoyer',
    cancel: 'Annuler',
    close: 'Fermer',
    hint: 'Choisis une réponse et écris quelques mots.',
    thanks: `Merci${NNBSP}! Un adulte va le lire.`,
    rateLimited: 'Tu as envoyé beaucoup de messages. Réessaie plus tard.',
    full: 'La boîte à messages est pleine. Demande à un adulte de lire les messages.',
    left: (n: number) => `Encore ${n} caractère${n > 1 ? 's' : ''}`,
    reports: (n: number) => `Messages (${n})`,
    empty: 'Aucun message pour l’instant.',
    copyAll: 'Tout copier',
    copied: 'Copié',
    done: (name: string) => `Traité${NBSP}: retirer le message de ${name}`,
  },
} as const;

const LANGUAGE_BUTTON: Record<Lang, string> = {
  en: 'English',
  nb: 'Norsk (bokmål)',
  fr: 'Français',
};

/** "Question 3 of 10" in any language. */
const questionNo = (n: number) => new RegExp(`(^|\\D)${n}\\D+10$`);

/** Every label in the dialog that must wrap between words only. */
const DIALOG_WORDS =
  '.report-dialog__title, .report-kind span, .report-dialog__label, .report-dialog__left, .report-dialog__small:not([data-testid="report-context"]), .report-dialog__problem, .report-dialog__thanks, .report-dialog .button';
const ADMIN_WORDS =
  '.admin-reports h2, .admin-reports__intro, .admin-reports__empty, .admin-reports__notice, .admin-report__kind, .admin-report__text, .admin-reports .user-card__facts dt, .admin-reports .user-card__facts dd, .admin-reports .button';

interface Kid {
  id: number;
  username: string;
  pin: string;
}

/** A fresh kid (admin API) whose account language is `language`, signed in on `page`. */
async function newKid(page: Page, prefix: string, language: Lang): Promise<Kid> {
  const creds = { username: uniqueUsername(prefix), pin: '2468' };
  await signInAsAdmin(page);
  const created = await postJson(page.request, '/api/admin/users', {
    ...creds,
    role: 'learner',
    language,
  });
  expect(created.status()).toBe(201);
  const { user } = (await created.json()) as { user: { id: number } };
  await logout(page);
  await loginViaApi(page, creds);
  return { id: user.id, ...creds };
}

/** Deletes the kid (and so their reports, ON DELETE CASCADE) as the admin. */
async function deleteKid(page: Page, kid: Kid | undefined) {
  if (!kid) return;
  await logout(page);
  await signInAsAdmin(page);
  await deleteJson(page.request, `/api/admin/users/${kid.id}`);
  await logout(page);
}

const reportBody = (message: string) => ({
  kind: 'idea',
  message,
  path: '/',
  appId: null,
  lang: 'en',
  version: 'dev',
  screenWidth: 1280,
  screenHeight: 720,
  textScale: 100,
});

const tellUs = (page: Page, lang: Lang = 'en') =>
  page.getByRole('button', { name: TEXT[lang].button, exact: true });
const dialog = (page: Page, lang: Lang = 'en') =>
  page.getByRole('dialog', { name: TEXT[lang].button, exact: true });
const kind = (page: Page, lang: Lang, k: 'bug' | 'idea') =>
  page.getByRole('radio', { name: TEXT[lang][k], exact: true });

/** Every `POST /api/reports` the page sends. */
function watchReports(page: Page): string[] {
  const sent: string[] = [];
  page.on('request', (req) => {
    if (req.method() === 'POST' && new URL(req.url()).pathname === '/api/reports') {
      sent.push(req.postData() ?? '');
    }
  });
  return sent;
}

async function setTextSize(page: Page, size: string) {
  await page.evaluate((s) => {
    (
      globalThis as unknown as { document: { documentElement: { style: { fontSize: string } } } }
    ).document.documentElement.style.fontSize = s;
  }, size);
}

/** Uses the language buttons without storing the language on the shared admin account. */
async function showInLanguage(page: Page, lang: Lang) {
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH' ? route.abort() : route.fallback(),
  );
  await page.getByRole('button', { name: LANGUAGE_BUTTON[lang] }).first().click();
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
}

/** Whole words, finger-sized buttons that fit, and the dialog inside the 320 px screen. */
async function expectDialogFits(page: Page, label: string) {
  await waitForAnimationsToFinish(page);
  await expectWholeWords(page, label, DIALOG_WORDS);
  await expectButtonsFit(page, `${label} buttons`, '.report-dialog__buttons .button', 320);
  const box = (await page.locator('.report-dialog').boundingBox())!;
  expect(box.x, `${label}: dialog starts on screen`).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, `${label}: dialog ends on screen`).toBeLessThanOrEqual(320);
}

test.describe('Tell us (ENH-0057)', () => {
  let kid: Kid | undefined;
  test.afterEach(async ({ page }) => {
    await deleteKid(page, kid);
    kid = undefined;
  });

  test('a kid sends a bug report mid-round in Math; the round goes on', async ({
    page,
    pageErrors,
  }) => {
    kid = await newKid(page, 'rep-math', 'en');
    const sent = watchReports(page);
    await page.clock.setFixedTime(SEED);
    await page.goto('/apps/math');
    await expect(page.getByTestId('m-progress')).toHaveText(questionNo(1));
    await page.locator('.m-option').first().click();
    await page.locator('.m-next').click();
    await expect(page.getByTestId('m-progress')).toHaveText(questionNo(2));
    const problem = await page.getByTestId('m-problem').getAttribute('data-problem');

    // Open: focus on the first choice. Escape closes, focus back on "Tell us", round unchanged.
    await tellUs(page).click();
    await expect(dialog(page)).toBeVisible();
    await expect(kind(page, 'en', 'bug')).toBeFocused();
    await expect(dialog(page)).toContainText(
      'We also send: page, language, app version, screen size.',
    );
    await expect(page.getByTestId('report-context')).toHaveText(
      /^\/apps\/math · en · [0-9A-Za-z.+-]+ · \d+×\d+ · 100 %$/,
    );
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    await expect(tellUs(page)).toBeFocused();
    await expect(page.getByTestId('m-progress')).toHaveText(questionNo(2));
    await expect(page.getByTestId('m-problem')).toHaveAttribute('data-problem', problem!);

    // Cancel too.
    await tellUs(page).click();
    await page.getByRole('button', { name: TEXT.en.cancel }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(tellUs(page)).toBeFocused();

    // Nothing picked: a hint, nothing sent.
    await tellUs(page).click();
    await page.getByLabel(TEXT.en.message).fill('The clock is hidden behind the buttons');
    await page.getByRole('button', { name: TEXT.en.send }).click();
    await expect(dialog(page).getByRole('alert')).toHaveText(TEXT.en.hint);
    expect(sent).toEqual([]);

    // Pick and send.
    await kind(page, 'en', 'bug').check();
    await expect(page.getByTestId('report-left')).toHaveText(TEXT.en.left(462));
    const answer = page.waitForResponse(
      (r) => new URL(r.url()).pathname === '/api/reports' && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: TEXT.en.send }).click();
    expect((await answer).status()).toBe(201);
    await expect(dialog(page).getByRole('status')).toHaveText(TEXT.en.thanks);
    await expect(page.getByRole('button', { name: TEXT.en.close })).toBeFocused();
    await page.getByRole('button', { name: TEXT.en.close }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(tellUs(page)).toBeFocused();
    expect(sent).toHaveLength(1);

    // The round is as it was, and goes on.
    await expect(page.getByTestId('m-progress')).toHaveText(questionNo(2));
    await expect(page.getByTestId('m-problem')).toHaveAttribute('data-problem', problem!);
    await page.locator('.m-option').first().click();
    await page.locator('.m-next').click();
    await expect(page.getByTestId('m-progress')).toHaveText(questionNo(3));

    // Stored with the game's context and the kid from the session.
    await logout(page);
    await signInAsAdmin(page);
    const list = await page.request.get('/api/admin/reports');
    const { reports } = (await list.json()) as {
      reports: { username: string; kind: string; path: string; appId: string; lang: string }[];
    };
    expect(reports.filter((r) => r.username === kid!.username)).toEqual([
      expect.objectContaining({ kind: 'bug', path: '/apps/math', appId: 'math', lang: 'en' }),
    ]);
    expect(pageErrors).toEqual([]);
  });

  test('the dialog has no serious or critical axe violations, with the hint too', async ({
    page,
  }) => {
    kid = await newKid(page, 'rep-axe', 'en');
    await page.goto('/rewards');
    await tellUs(page).click();
    await expect(dialog(page)).toBeVisible();
    await waitForAnimationsToFinish(page);
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: TEXT.en.send }).click();
    await expect(dialog(page).getByRole('alert')).toHaveText(TEXT.en.hint);
    await expectNoA11yViolations(page);
  });

  test('the 6th report within an hour gets the friendly "a lot of reports" text', async ({
    page,
  }) => {
    kid = await newKid(page, 'rep-limit', 'nb');
    for (let i = 0; i < 5; i++) {
      expect((await postJson(page.request, '/api/reports', reportBody(`idea ${i}`))).status()).toBe(
        201,
      );
    }
    const sixth = await postJson(page.request, '/api/reports', reportBody('idea 6'));
    expect(sixth.status()).toBe(429);
    expect(await errorCode(sixth)).toBe('RATE_LIMITED');
    expect(Number(sixth.headers()['retry-after'])).toBeGreaterThan(0);

    await page.goto('/settings');
    await tellUs(page, 'nb').click();
    await kind(page, 'nb', 'idea').check();
    await page.getByLabel(TEXT.nb.message).fill('Enda en idé');
    await page.getByRole('button', { name: TEXT.nb.send }).click();
    await expect(dialog(page, 'nb').getByRole('alert')).toHaveText(TEXT.nb.rateLimited);
    // The text is kept, so nothing is lost.
    await expect(page.getByLabel(TEXT.nb.message)).toHaveValue('Enda en idé');
  });

  test('signed out: POST /api/reports is 401 AUTH_REQUIRED', async ({ page }) => {
    const res = await postJson(page.request, '/api/reports', reportBody('hello'));
    expect(res.status()).toBe(401);
    expect(await errorCode(res)).toBe('AUTH_REQUIRED');
  });

  test('the admin sees the report, copies all and marks it done', async ({
    page,
    context,
    baseURL,
    pageErrors,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL });
    kid = await newKid(page, 'rep-admin', 'fr');
    const marker = `Idée ${uniqueUsername('m')}: un jeu de chiens`;
    const sent = await postJson(page.request, '/api/reports', {
      ...reportBody(`${marker}\nDeuxième ligne`),
      lang: 'fr',
    });
    expect(sent.status()).toBe(201);
    await logout(page);

    await signInAsAdmin(page);
    await page.goto('/admin');
    // Reports come first on the admin page.
    const heading = page.getByRole('heading', { level: 2, name: /^Reports \(\d+\)$/ });
    await expect(heading).toBeVisible();
    await expect(page.locator('main.admin section').first()).toHaveClass(/admin-reports/);
    const card = page.locator('.admin-report').filter({ hasText: marker });
    await expect(card).toHaveCount(1);
    await expect(card.locator('.user-card__name')).toHaveText(kid.username);
    await expect(card.locator('.admin-report__kind')).toHaveText(TEXT.en.idea);
    // Plain text with its line break.
    await expect(card.getByTestId('admin-report-text')).toHaveText(`${marker}\nDeuxième ligne`);
    await expect(card).toContainText('Français');

    await page.getByRole('button', { name: TEXT.en.copyAll }).click();
    await expect(page.locator('.admin-reports__notice')).toHaveText(TEXT.en.copied);
    const clip = await page.evaluate(() =>
      (
        globalThis as unknown as { navigator: { clipboard: { readText(): Promise<string> } } }
      ).navigator.clipboard.readText(),
    );
    expect(clip).toMatch(/^SkillQuest reports \(\d+\)\n/);
    expect(clip).toContain(`IDEA from ${kid.username}`);
    expect(clip).toContain(`   > ${marker}\n   > Deuxième ligne`);

    await card.getByRole('button', { name: TEXT.en.done(kid.username) }).click();
    await expect(card).toHaveCount(0);
    // Focus moved to the next report, or to the heading when none is left.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const el = (
            globalThis as unknown as {
              document: { activeElement: { id: string; className: string } | null };
            }
          ).document.activeElement;
          return el ? `${el.id}|${el.className}` : '';
        }),
      )
      .toMatch(/^admin-reports\||admin-report\b/);
    expect(pageErrors).toEqual([]);
  });

  test('"Tell us" is on home, a game, My rewards, settings and admin', async ({ page }) => {
    kid = await newKid(page, 'rep-pages', 'en');
    for (const path of ['/', '/apps/tell-time', '/rewards', '/settings']) {
      await page.goto(path);
      await expect(tellUs(page), path).toBeVisible();
    }
    await logout(page);
    await signInAsAdmin(page);
    await page.goto('/admin');
    await expect(tellUs(page)).toBeVisible();
  });
});

/** Answers the next `POST /api/reports` with `status`/`body` instead of the server. */
async function answerNextReport(page: Page, status: number, body: unknown) {
  await page.unroute('**/api/reports');
  await page.route('**/api/reports', (route: Route) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      headers: status === 429 ? { 'Retry-After': '3600' } : {},
      body: JSON.stringify(body),
    }),
  );
}

/** A made-up report list for the admin page in `lang` (fixed date; never real kid text). */
function fakeReports(lang: Lang) {
  const words = {
    en: 'When I press the clock the hands jump back. Can we have a dog game too?',
    nb: 'Når jeg trykker på klokka, hopper viserne tilbake. Kan vi få et hundespill også?',
    fr: 'Quand j’appuie sur l’horloge, les aiguilles reculent. On peut avoir un jeu de chiens aussi ?',
  }[lang];
  const base = {
    username: 'kari-b',
    path: '/apps/tell-time',
    appId: 'tell-time',
    lang,
    version: 'abc1234',
    screen: '320x640',
    textScale: 200,
    createdAt: new Date(SEED).toISOString(),
  };
  return {
    reports: [
      {
        ...base,
        id: 902,
        kind: 'idea',
        message: `${words}\n${words}`,
        appId: null,
        path: '/rewards',
      },
      { ...base, id: 901, kind: 'bug', message: words },
    ],
  };
}

test.describe('Tell us at 320 px with 200% text (ENH-0057)', () => {
  let kid: Kid | undefined;
  test.afterEach(async ({ page }) => {
    await deleteKid(page, kid);
    kid = undefined;
  });

  for (const lang of LANGS) {
    test(`the button and every dialog state fit (${lang})`, async ({ page, pageErrors }) => {
      const t = TEXT[lang];
      kid = await newKid(page, `rep-320-${lang}`, lang);
      await page.clock.setFixedTime(SEED);
      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await setTextSize(page, '200%');
      const label = (what: string) => `${what} (${lang}, 320 px, 200%)`;

      await expect(tellUs(page, lang)).toBeVisible();
      await expectWholeWords(page, label('Tell us'), '.report-button');
      await expectButtonsFit(page, label('Tell us'), '.report-button', 320);

      // Keyboard, not a tap: after the 200% pass the phone emulation can keep a zoomed view.
      await tellUs(page, lang).focus();
      await tellUs(page, lang).press('Enter');
      await expect(dialog(page, lang)).toBeVisible();
      await expect(page.getByTestId('report-left')).toHaveText(t.left(500));
      await expectDialogFits(page, label('dialog'));
      await expectButtonsFit(page, label('choices'), '.report-kind', 320);

      // Both kinds, and the "1 character left" line.
      await kind(page, lang, 'bug').check();
      await expectButtonsFit(page, label('bug picked'), '.report-kind', 320);
      await kind(page, lang, 'idea').check();
      await expectButtonsFit(page, label('idea picked'), '.report-kind', 320);
      await page.getByLabel(t.message).fill('word '.repeat(100).slice(0, 499));
      await expect(page.getByTestId('report-left')).toHaveText(t.left(1));
      await expectDialogFits(page, label('1 left'));

      // The hint.
      await page.getByLabel(t.message).fill('   ');
      await page.getByRole('button', { name: t.send }).click();
      await expect(dialog(page, lang).getByRole('alert')).toHaveText(t.hint);
      await expectDialogFits(page, label('hint'));

      // Rate limit and box full (mocked answers).
      await page.getByLabel(t.message).fill('A short note');
      await answerNextReport(page, 429, {
        error: { code: 'RATE_LIMITED', details: { retryAfter: 3600 } },
      });
      await page.getByRole('button', { name: t.send }).click();
      await expect(dialog(page, lang).getByRole('alert')).toHaveText(t.rateLimited);
      await expectDialogFits(page, label('rate limit'));
      await answerNextReport(page, 429, {
        error: { code: 'RATE_LIMITED', details: { retryAfter: 3600, reason: 'full' } },
      });
      await page.getByRole('button', { name: t.send }).click();
      await expect(dialog(page, lang).getByRole('alert')).toHaveText(t.full);
      await expectDialogFits(page, label('box full'));

      // Thanks.
      await answerNextReport(page, 201, { report: { id: 1 } });
      await page.getByRole('button', { name: t.send }).click();
      await expect(dialog(page, lang).getByRole('status')).toHaveText(t.thanks);
      await expectDialogFits(page, label('thanks'));
      await page.getByRole('button', { name: t.close }).click();
      await expect(dialog(page, lang)).toBeHidden();
      expect(pageErrors).toEqual([]);
    });

    test(`the admin list fits, and the empty list (${lang})`, async ({ page, pageErrors }) => {
      const t = TEXT[lang];
      await page.clock.setFixedTime(SEED);
      await page.route('**/api/admin/reports', (route) =>
        route.request().method() === 'GET'
          ? route.fulfill({ status: 200, json: fakeReports(lang) })
          : route.fallback(),
      );
      await signInAsAdmin(page);
      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto('/admin');
      await showInLanguage(page, lang);
      await setTextSize(page, '200%');
      const label = (what: string) => `${what} (${lang}, 320 px, 200%)`;
      await expect(page.getByRole('heading', { level: 2, name: t.reports(2) })).toBeVisible();
      await expectWholeWords(page, label('admin reports'), ADMIN_WORDS);
      await expectButtonsFit(page, label('admin report buttons'), '.admin-reports .button', 320);
      await expectButtonsFit(page, label('Tell us on admin'), '.report-button', 320);

      // "Copied" (the clipboard may be refused here; either answer must fit).
      await page.getByRole('button', { name: t.copyAll }).click();
      await expectWholeWords(
        page,
        label('after copy'),
        `${ADMIN_WORDS}, .admin-reports [role="alert"]`,
      );

      // "Done" on both (the DELETE is mocked), then the empty list.
      await page.route('**/api/admin/reports/*', (route) =>
        route.request().method() === 'DELETE' ? route.fulfill({ status: 204 }) : route.fallback(),
      );
      for (const left of [1, 0]) {
        await page
          .getByRole('button', { name: t.done('kari-b') })
          .first()
          .click();
        await expect(page.locator('.admin-report')).toHaveCount(left);
      }
      await expect(page.locator('.admin-reports__empty')).toHaveText(t.empty);
      await expect(page.getByRole('heading', { level: 2, name: t.reports(0) })).toBeVisible();
      await expect(page.getByRole('heading', { level: 2, name: t.reports(0) })).toBeFocused();
      await expectWholeWords(page, label('admin reports empty'), ADMIN_WORDS);
      expect(pageErrors).toEqual([]);
    });
  }
});
