import { readFileSync, readdirSync } from 'node:fs';
import { test, expect, type Page } from './fixtures';
import { postJson } from './helpers/api';
import { loginViaApi, logout } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';
import { signInAsAdmin } from './helpers/seed';

/**
 * Game texts load with the game (ENH-0061, ADR-0007). The home page downloads each game's name
 * and description only. Opening a game brings its texts in every language, so nobody sees a raw
 * key, and switching language in a round works offline. If the texts do not arrive, the kid gets
 * the "didn't load" message and a way back. Creates kids, so it skips on production.
 */

test.skip(isProductionTarget(), 'creates kids');

const LANGS = ['en', 'nb', 'fr'] as const;
type Lang = (typeof LANGS)[number];
type Tree = { [key: string]: string | Tree };

const GAMES = [
  { id: 'tell-time', p: 'tt' },
  { id: 'math', p: 'm' },
  { id: 'world-trip', p: 'wt' },
  { id: 'pattern-hunt', p: 'ph' },
  { id: 'fraction-bakery', p: 'fb' },
  { id: 'measure-lab', p: 'ml' },
] as const;
type Game = (typeof GAMES)[number];

const SWITCH: Record<Lang, string> = { en: 'English', nb: 'Norsk (bokmål)', fr: 'Français' };
const LOAD_FAILED = {
  en: { text: "The game didn't load.", back: 'Back to the start page' },
  nb: { text: 'Spillet ble ikke lastet.', back: 'Tilbake til startsiden' },
  fr: { text: 'Le jeu ne s’est pas chargé.', back: 'Retour à l’accueil' },
} as const;

/** A game's text file: the built chunk (`en-<hash>.js`) or the source file (dev server). */
const TEXT_REQUEST = /\/assets\/(en|nb|fr)-[^/]*\.js|\/src\/apps\/[^/]+\/i18n\/(en|nb|fr)\.json/;

function readJson(path: string, base = 'apps'): Tree {
  const url = new URL(`../src/${base}/${path}`, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8')) as Tree;
}

/** Every text the main bundle may have: the core catalogs and the cards. */
function mainBundleTexts(): string {
  const core = LANGS.flatMap((l) =>
    readdirSync(new URL(`../src/client/i18n/${l}`, import.meta.url)).map((file) =>
      readJson(`${l}/${file}`, 'client/i18n'),
    ),
  );
  const cards = GAMES.map((g) => readJson(`${g.id}/i18n/card.json`));
  return [...core, ...cards].flatMap((tree) => flatten(tree).map(([, text]) => text)).join('\n');
}

/** `{ a: { b: 'x' } }` -> `[['a.b', 'x']]` */
function flatten(tree: Tree, prefix = ''): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]): [string, string][] =>
    typeof value === 'string' ? [[prefix + key, value]] : flatten(value, `${prefix}${key}.`),
  );
}

const TEXTS = Object.fromEntries(
  GAMES.map((g) => [
    g.id,
    Object.fromEntries(LANGS.map((l) => [l, readJson(`${g.id}/i18n/${l}.json`)])),
  ]),
) as Record<Game['id'], Record<Lang, Tree>>;

/** "Question 1 of 10" in the game's own words. */
function questionNo(game: Game, lang: Lang, n: number): string {
  return (TEXTS[game.id][lang].progress as string)
    .replace('{{n}}', String(n))
    .replace('{{total}}', '10');
}

async function newKid(page: Page, prefix: string, language: Lang) {
  const kid = { username: uniqueUsername(prefix), pin: '2468' };
  await signInAsAdmin(page);
  const created = await postJson(page.request, '/api/admin/users', {
    ...kid,
    role: 'learner',
    language,
  });
  expect(created.status()).toBe(201);
  await logout(page);
  await loginViaApi(page, kid);
}

/** No key such as `feedback.right` anywhere in the page, names for screen readers included. */
async function expectNoRawKeys(page: Page, game: Game) {
  const html = await page.locator('main').innerHTML();
  const keys = flatten(TEXTS[game.id].en).map(([key]) => key.replace(/_(one|other|many)$/, ''));
  expect(keys.filter((key) => key.includes('.') && html.includes(key))).toEqual([]);
}

test('home shows every game name and description without downloading any game text', async ({
  page,
}) => {
  const scripts: Promise<string>[] = [];
  const textRequests: string[] = [];
  await newKid(page, 'gtx', 'en');
  page.on('response', (res) => {
    if (res.request().resourceType() === 'script') scripts.push(res.text().catch(() => ''));
    if (TEXT_REQUEST.test(res.url())) textRequests.push(res.url());
  });
  await page.goto('/');
  for (const lang of LANGS) {
    await page.getByRole('button', { name: SWITCH[lang], exact: true }).click();
    for (const { id } of GAMES) {
      const card = page.locator(`a.app-card[data-app-id="${id}"]`);
      const texts = readJson(`${id}/i18n/card.json`)[lang] as {
        title: string;
        description: string;
      };
      await expect(card).toContainText(texts.title);
      await expect(card).toContainText(texts.description);
    }
  }
  expect(textRequests).toEqual([]);

  const code = (await Promise.all(scripts)).join('\n');
  expect(code).toContain('Spillet ble ikke lastet'); // the core texts are in there: we did look
  const allowed = mainBundleTexts();
  const found: string[] = [];
  for (const { id } of GAMES) {
    for (const lang of LANGS) {
      // Whole sentences in plain letters, so no escaping in the bundle can hide a match. Some
      // games word a button like a core text ("Back to the start page"): not a leak.
      const samples = flatten(TEXTS[id][lang])
        .map(([, text]) => text)
        .filter((text) => /^[\p{L} ,.?]{18,}$/u.test(text) && !allowed.includes(text));
      expect(samples.length, `${id} ${lang}: sentences to look for`).toBeGreaterThan(0);
      found.push(...samples.filter((s) => code.includes(s)).map((s) => `${id} ${lang}: ${s}`));
    }
  }
  expect(found).toEqual([]);
});

for (const game of GAMES) {
  for (const lang of LANGS) {
    test(`${game.id} (${lang}): own texts at once, and a language switch offline keeps the round`, async ({
      page,
      context,
      pageErrors,
    }) => {
      await newKid(page, `gt${game.p}`, lang);
      const progress = page.getByTestId(`${game.p}-progress`);
      await page.goto(`/apps/${game.id}`);
      if (game.id === 'tell-time') await page.getByTestId('tt-mode-read-clock').click();
      await expect(progress).toHaveText(questionNo(game, lang, 1));
      await expectNoRawKeys(page, game);
      await page.locator(`.${game.p}-option`).first().click();
      await page.locator(`.${game.p}-next`).click();
      await expect(progress).toHaveText(questionNo(game, lang, 2));

      await context.setOffline(true);
      for (const other of [...LANGS.filter((l) => l !== lang), lang]) {
        await page.getByRole('button', { name: SWITCH[other], exact: true }).click();
        await expect(progress).toHaveText(questionNo(game, other, 2));
        await expectNoRawKeys(page, game);
      }
      // Still the same round: the next answer is number 2 and leads to question 3.
      await page.locator(`.${game.p}-option`).first().click();
      await expectNoRawKeys(page, game);
      await page.locator(`.${game.p}-next`).click();
      await expect(progress).toHaveText(questionNo(game, lang, 3));
      expect(pageErrors).toEqual([]);
    });
  }
}

for (const lang of LANGS) {
  test(`texts that do not arrive: "did not load" and a way back (${lang})`, async ({ page }) => {
    await newKid(page, 'gtf', lang);
    // One language file is enough: a game never starts with half its texts.
    let blocked = 0;
    await page.route(TEXT_REQUEST, (route) => {
      if (!/(\/fr-|\/fr\.json)/.test(route.request().url())) return route.continue();
      blocked++;
      return route.abort();
    });
    await page.goto('/apps/math');
    await expect(page.getByRole('alert')).toContainText(LOAD_FAILED[lang].text);
    await expect(page.locator('.m-option')).toHaveCount(0);
    expect(blocked).toBeGreaterThan(0);
    await page.getByRole('link', { name: LOAD_FAILED[lang].back }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/');
    await expect(page.locator('a.app-card[data-app-id="math"]')).toBeVisible();
  });
}
