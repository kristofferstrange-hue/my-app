import { readFileSync } from 'node:fs';
import { EUROPE } from '../src/apps/world-trip/data/europe';
import type en0 from '../src/apps/world-trip/i18n/en.json';
import { makeRound, seededRng, type QuestionKind } from '../src/apps/world-trip/logic/questions';
import { test, expect, type Page } from './fixtures';
import { errorCode, postJson } from './helpers/api';
import { loginAsLearner, loginViaApi, logout } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';
import { signInAsAdmin } from './helpers/seed';
import { expectWholeWords } from './helpers/words';

/**
 * "World trip" slice 1 (ENH-0045): a new kid sees the World trip card with "New!", plays a round
 * of 10 ("What is the capital of Norway?" / "Oslo is the capital of ...?", 4 name buttons) with
 * one wrong answer that shows the right fact with its region and what the pick really is, and
 * gets the result screen (en). The same round in nb. Forged results get 400 VALIDATION. On a
 * 320 px phone with 200% text, long names ("Bosnia and Herzegovina", "Andorre-la-Vieille") wrap
 * inside their buttons. Plays rounds (writes progress), so it skips on production.
 *
 * The questions are random: the spec finds the country from the prompt text and the app's own
 * catalogs. The 320 px test fixes the clock, so the round (seeded from `Date.now()`) is known.
 */

test.skip(isProductionTarget(), 'plays rounds (writes progress)');

/** The app's own catalogs (read from disk: Playwright's loader needs attributes for JSON imports). */
type Catalog = typeof en0;
const load = (lang: string): Catalog =>
  JSON.parse(
    readFileSync(new URL(`../src/apps/world-trip/i18n/${lang}.json`, import.meta.url), 'utf8'),
  ) as Catalog;
const en = load('en');
const CATALOG = { en, nb: load('nb'), fr: load('fr') } as const;
type Lang = keyof typeof CATALOG;
type Code = keyof Catalog['country'];

const TEXT = {
  en: {
    card: /^World trip/,
    progress: (n: number) => `Question ${n} of 10`,
    result: (n: number) => `You got ${n} of 10`,
  },
  nb: {
    card: /^Jorden rundt/,
    progress: (n: number) => `Oppgave ${n} av 10`,
    result: (n: number) => `Du fikk ${n} av 10`,
  },
  fr: {
    card: /^Le tour du monde/,
    progress: (n: number) => `Question ${n} sur 10`,
    result: (n: number) => `Tu as ${n} sur 10`,
  },
} as const;

const fill = (s: string, params: Record<string, string>) =>
  s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => params[k]!);
const countryName = (lang: Lang, code: string) => CATALOG[lang].country[code as Code];
const capitalName = (lang: Lang, code: string) => CATALOG[lang].capital[code as Code];
const regionOf = (code: string) => EUROPE.find((c) => c.code === code)!.region;
/** What an option button shows for `code`. */
const optionText = (lang: Lang, kind: QuestionKind, code: string) =>
  kind === 'capitalOf' ? capitalName(lang, code) : countryName(lang, code);

/** The country a prompt asks about (the right answer), from its text. */
async function askedCountry(page: Page, lang: Lang): Promise<{ kind: QuestionKind; code: string }> {
  const prompt = page.getByTestId('wt-prompt');
  const kind = (await prompt.getAttribute('data-kind')) as QuestionKind;
  const text = await prompt.textContent();
  const cat = CATALOG[lang];
  const code = EUROPE.map((c) => c.code).find((c) =>
    kind === 'capitalOf'
      ? text === fill(cat.question.capitalOf, { country: countryName(lang, c) })
      : text === fill(cat.question.countryOf, { capital: capitalName(lang, c) }),
  );
  expect(code, `no country for "${text}"`).toBeDefined();
  return { kind, code: code! };
}

async function showInLanguage(page: Page, lang: Lang) {
  const label = { en: 'English', nb: 'Norsk (bokmål)', fr: 'Français' }[lang];
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH' ? route.abort() : route.fallback(),
  );
  await page.getByRole('button', { name: label }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
}

/** Plays a full round; question 1 is answered wrong and explained. Ends on the result screen. */
async function playRound(page: Page, lang: Lang) {
  const cat = CATALOG[lang];
  const options = page.getByRole('group', { name: cat.options }).getByRole('button');
  for (let i = 0; i < 10; i++) {
    await expect(page.getByText(TEXT[lang].progress(i + 1))).toBeVisible();
    await expect(options).toHaveCount(4);
    const { kind, code } = await askedCountry(page, lang);
    const texts = await options.allTextContents();
    expect(new Set(texts).size).toBe(4);
    const right = optionText(lang, kind, code);
    expect(texts.filter((x) => x === right)).toHaveLength(1);
    // A real think: answers under 300 ms earn no XP.
    await page.waitForTimeout(350);
    const status = page.getByRole('status');
    if (i === 0) {
      const wrongText = texts.find((x) => x !== right)!;
      const wrong = EUROPE.map((c) => c.code).find((c) => optionText(lang, kind, c) === wrongText)!;
      await options.filter({ hasText: new RegExp(`^${wrongText}$`) }).click();
      await expect(page.getByTestId('wt-feedback')).toHaveText(
        `${cat.feedback.wrong} ${fill(cat.feedback.answer, { answer: right })}`,
      );
      const why = status.getByTestId('wt-why');
      // Both facts: the right one with its region, and what the pick really is.
      await expect(why).toContainText(
        fill(cat.why.fact, {
          capital: capitalName(lang, code),
          country: countryName(lang, code),
          region: cat.region[regionOf(code)],
        }),
      );
      await expect(why).toContainText(
        fill(kind === 'capitalOf' ? cat.why.pickedCapital : cat.why.pickedCountry, {
          capital: capitalName(lang, wrong),
          country: countryName(lang, wrong),
        }),
      );
      const card = why.getByTestId('wt-card');
      await expect(card).toContainText(countryName(lang, code));
      await expect(card).toContainText(capitalName(lang, wrong));
      await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'help');
      await page.getByRole('button', { name: cat.why.gotIt }).click();
    } else {
      await options.filter({ hasText: new RegExp(`^${right}$`) }).click();
      await expect(page.getByTestId('wt-feedback')).toContainText(cat.feedback.right);
      await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'cheer');
      await expect(status.getByTestId('wt-why')).toHaveCount(0);
      await page.getByRole('button', { name: i < 9 ? cat.next : cat.finish }).click();
    }
  }
  await expect(page.getByRole('heading', { level: 2, name: TEXT[lang].result(9) })).toBeVisible();
  // 9 right in a row after a wrong start: 90 + 7 x 2, 2 stars (same rules as Math).
  await expect(page.getByTestId('wt-xp')).toContainText('+104 XP');
  await expect(page.getByTestId('game-stars')).toBeVisible();
}

/** Forged rounds the server must refuse with 400 VALIDATION, storing nothing. */
async function postForgedResults(page: Page) {
  const good = ['NO', 'SE', 'DK', 'FI', 'IS', 'GB', 'IE', 'FR', 'DE', 'ES'].map((c) => ({
    kind: 'capitalOf',
    country: c,
    chosen: c,
    ms: 2000,
  }));
  const forged = [
    good.slice(0, 9), // wrong length
    [...good.slice(0, 9), good[0]], // a country twice
    [...good.slice(0, 9), { ...good[9]!, country: 'US', chosen: 'US' }], // not in Europe
    [...good.slice(0, 9), { ...good[9]!, chosen: 'LU' }], // a city-state: no capital question
    [...good.slice(0, 9), { ...good[9]!, chosen: 'Madrid' }], // a name, not a code
    [...good.slice(0, 9), { ...good[9]!, kind: 'flagOf' }], // not a kind of this slice
  ];
  for (const answers of forged) {
    const res = await postJson(page.request, '/api/apps/world-trip/results', {
      answers,
      xp: 1000,
    });
    expect(res.status()).toBe(400);
    expect(await errorCode(res)).toBe('VALIDATION');
  }
}

/** A fresh kid (admin API), signed in on `page`. */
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

/** Perfect rounds through the API (scored by the server as usual) until the kid is on `target`. */
async function levelUpTo(page: Page, target: number) {
  let level = 1;
  for (let i = 0; i < 20 && level < target; i++) {
    const answers = makeRound(level, seededRng(Date.now() + i)).map((q) => ({
      kind: q.kind,
      country: q.country,
      chosen: q.country,
      ms: 2000,
    }));
    const res = await postJson(page.request, '/api/apps/world-trip/results', { answers });
    expect(res.status()).toBe(200);
    level = ((await res.json()) as { progress: { level: number } }).progress.level;
  }
  expect(level).toBe(target);
}

test.describe('world trip (ENH-0045)', () => {
  test.setTimeout(90_000);

  test('a new kid: World trip card with "New!", a round in en, result, forged results refused', async ({
    page,
    pageErrors,
  }) => {
    await newKid(page, 'trip', 'en');
    await postForgedResults(page);
    const progress = await (await page.request.get('/api/apps/world-trip/progress')).json();
    expect(progress).toMatchObject({ progress: { xp: 0, level: 1, data: { rounds: 0 } } });

    await page.goto('/');
    const card = page.getByRole('link', { name: TEXT.en.card });
    await expect(card).toContainText('New!');
    await expect(card.locator('img')).toHaveAttribute('src', /icon|svg/);
    await card.click();
    await expect(page).toHaveURL(/\/apps\/world-trip$/);
    await expect(page.getByText('Level 1', { exact: true })).toBeVisible();
    await playRound(page, 'en');
    await page.getByRole('button', { name: en.result.home }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: TEXT.en.card })).not.toContainText('New!');
    await expect(page.getByRole('link', { name: TEXT.en.card })).toContainText('104 XP');
    expect(pageErrors).toEqual([]);
  });

  test('a round in nb', async ({ page, pageErrors }) => {
    await loginAsLearner(page);
    await page.goto('/');
    await showInLanguage(page, 'nb');
    await page.getByRole('link', { name: TEXT.nb.card }).click();
    await expect(page).toHaveURL(/\/apps\/world-trip$/);
    await playRound(page, 'nb');
    expect(pageErrors).toEqual([]);
  });
});

type BrowserDoc = {
  document: {
    documentElement: { scrollWidth: number; clientWidth: number; style: { fontSize: string } };
  };
};

/** A time near now whose level-4 round starts with `kind` and has `code` among the options. */
function seedFor(kind: QuestionKind, code: string): number {
  const start = Date.now();
  for (let s = start; s < start + 200_000; s++) {
    const q = makeRound(4, seededRng(s))[0]!;
    if (q.kind === kind && q.country !== code && q.options.includes(code)) return s;
  }
  throw new Error(`no seed for ${kind} ${code}`);
}

test.describe('world trip on a 320 px phone with 200% text', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test.setTimeout(120_000);

  const CASES = [
    { lang: 'en', kind: 'countryOf', code: 'BA' }, // Bosnia and Herzegovina
    { lang: 'fr', kind: 'capitalOf', code: 'AD' }, // Andorre-la-Vieille
  ] as const;

  for (const { lang, kind, code } of CASES) {
    test(`long names wrap inside their buttons (${lang} ${optionText(lang, kind, code)})`, async ({
      page,
    }) => {
      await newKid(page, `trip320${lang}`, lang);
      await levelUpTo(page, 4);
      await page.clock.setFixedTime(seedFor(kind, code));
      await page.goto('/apps/world-trip');
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      const cat = CATALOG[lang];
      const options = page.getByRole('group', { name: cat.options }).getByRole('button');
      await expect(options).toHaveCount(4);
      await page.evaluate(() => {
        (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
      });
      const long = options.filter({ hasText: optionText(lang, kind, code) });
      await expect(long).toHaveCount(1);
      // Pick the long name (it is wrong): the explanation and the card show it too.
      await long.click();
      await expect(page.getByTestId('wt-why')).toBeVisible();

      for (let i = 0; i < 4; i++) {
        const fits = await options.nth(i).evaluate((el) => {
          const b = el as unknown as {
            scrollWidth: number;
            clientWidth: number;
            getBoundingClientRect(): { left: number; right: number };
            querySelector(s: string): { getBoundingClientRect(): { left: number; right: number } };
          };
          const box = b.getBoundingClientRect();
          const text = b.querySelector('span:last-child').getBoundingClientRect();
          return b.scrollWidth <= b.clientWidth && text.left >= box.left && text.right <= box.right;
        });
        expect(fits).toBe(true);
        const box = (await options.nth(i).boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(320);
      }
      const prompt = (await page.getByTestId('wt-prompt').boundingBox())!;
      const otto = (await page.getByTestId('game-mascot').boundingBox())!;
      const why = (await page.getByTestId('wt-why').boundingBox())!;
      expect(prompt.y + prompt.height).toBeLessThanOrEqual(otto.y + 1);
      expect(otto.y + otto.height).toBeLessThanOrEqual(why.y + 1);
      const { scrollWidth, clientWidth } = await page.evaluate(() => {
        const el = (globalThis as unknown as BrowserDoc).document.documentElement;
        return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
      });
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      // BUG-0019: names wrap between words; only a word wider than its box may break.
      await expectWholeWords(
        page,
        `world trip 320 px 200% (${lang})`,
        '.wt-option, [data-testid="wt-prompt"], .wt-why',
      );
    });
  }
});
