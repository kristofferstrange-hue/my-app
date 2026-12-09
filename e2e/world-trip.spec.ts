import { readFileSync } from 'node:fs';
import { EUROPE } from '../src/apps/world-trip/data/europe';
import type en0 from '../src/apps/world-trip/i18n/en.json';
import {
  makeRound,
  poolForLevel,
  seededRng,
  QUESTION_KINDS,
  type Question,
  type QuestionKind,
} from '../src/apps/world-trip/logic/questions';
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
 * catalogs. The layout tests fix the page clock, so the round (seeded from `Date.now()`) is known.
 *
 * Layout (BUG-0023, BUG-0029, BUG-0037), fixed seeds for every question kind and level in en, nb
 * and fr: at 320 px with 200% text nothing scrolls sideways and words wrap only between words
 * (answers, "What to remember", the country -> capital card, Next / Got it / result buttons); on
 * a tablet (820 x 1180) and a desktop (1280 x 900) at 100% the four answers are 2 x 2 with whole
 * names.
 */

/** Seeds start here (a real date, so nothing in the app sees 1970). */
const SEED_BASE = Date.UTC(2026, 11, 9);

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
  const res0 = await page.request.get('/api/apps/world-trip/progress');
  let level = ((await res0.json()) as { progress: { level: number } }).progress.level;
  for (let i = 0; i < 20 && level < target; i++) {
    const answers = makeRound(level, seededRng(SEED_BASE + 100_000 + i)).map((q) => ({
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

type Box = { x: number; y: number; width: number; height: number };

/**
 * The first fixed seed from SEED_BASE whose round on `level` starts with a `kind` question that
 * has `code` among its wrong options. Deterministic, so every run gets the same round.
 */
function seedFor(level: number, kind: QuestionKind, code: string): { seed: number; q: Question } {
  for (let seed = SEED_BASE; seed < SEED_BASE + 20_000; seed++) {
    const q = makeRound(level, seededRng(seed))[0]!;
    if (q.kind === kind && q.country !== code && q.options.includes(code)) return { seed, q };
  }
  throw new Error(`no seed for level ${level} ${kind} ${code}`);
}

/** The option of a level's pool with the longest single word in `lang` (the hardest to fit). */
function longestWordOption(lang: Lang, level: number, kind: QuestionKind): string {
  const longest = (code: string) =>
    Math.max(
      ...optionText(lang, kind, code)
        .split(/[\s\-‐]+/)
        .map((w) => w.length),
    );
  return [...poolForLevel(level)].sort((a, b) => longest(b) - longest(a) || a.localeCompare(b))[0]!;
}

type Case = { level: number; kind: QuestionKind; code: string };

/**
 * One fixed question per level x kind (with the level's longest-word option as a wrong answer),
 * plus the names QA saw split (BUG-0029, BUG-0037) on level 4. Sorted by level, so one kid can
 * level up through them.
 */
const EXTRA: Record<Lang, { kind: QuestionKind; code: string }[]> = {
  en: [
    { kind: 'countryOf', code: 'LI' }, // Liechtenstein
    { kind: 'countryOf', code: 'NL' }, // Netherlands
    { kind: 'countryOf', code: 'BA' }, // Bosnia and Herzegovina
    { kind: 'capitalOf', code: 'DK' }, // Copenhagen
  ],
  nb: [
    { kind: 'countryOf', code: 'GB' }, // Storbritannia
    { kind: 'countryOf', code: 'MK' }, // Nord-Makedonia
    { kind: 'capitalOf', code: 'ME' }, // Podgorica
  ],
  fr: [
    { kind: 'capitalOf', code: 'DK' }, // Copenhague
    { kind: 'countryOf', code: 'ME' }, // Monténégro
    { kind: 'countryOf', code: 'BA' }, // Bosnie-Herzégovine
    { kind: 'capitalOf', code: 'AD' }, // Andorre-la-Vieille
    { kind: 'countryOf', code: 'LI' }, // Liechtenstein
  ],
};
function casesFor(lang: Lang): Case[] {
  const out: Case[] = [];
  for (let level = 1; level <= 4; level++)
    for (const kind of QUESTION_KINDS)
      out.push({ level, kind, code: longestWordOption(lang, level, kind) });
  for (const x of EXTRA[lang]) out.push({ level: 4, ...x });
  return out;
}

/** Opens World trip with the page clock fixed to `seed` and checks the first question is `q`. */
async function openSeeded(page: Page, lang: Lang, seed: number, q: Question) {
  await page.clock.setFixedTime(seed);
  await page.goto('/apps/world-trip');
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  await expect(page.getByTestId('wt-prompt')).toHaveAttribute('data-kind', q.kind);
  await expect(page.locator('.wt-option')).toHaveText(
    q.options.map((c) => optionText(lang, q.kind, c)),
  );
}

async function setTextSize(page: Page, size: string) {
  await page.evaluate((s) => {
    (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = s;
  }, size);
}

async function expectNoSidewaysScroll(page: Page, label: string) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const el = (globalThis as unknown as BrowserDoc).document.documentElement;
    return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
  });
  expect(scrollWidth, `${label}: sideways scroll`).toBeLessThanOrEqual(clientWidth);
}

/**
 * Every button in `selector` is at least 44 px high and wide, inside the screen, its content
 * does not spill, and no two overlap.
 * TODO(ENH-0053): use `expectButtonsFit` from e2e/helpers/layout.ts once it is on main.
 */
async function expectButtonsFit(page: Page, label: string, selector: string) {
  const width = page.viewportSize()!.width;
  const buttons = page.locator(selector);
  const n = await buttons.count();
  expect(n, `${label}: no buttons for ${selector}`).toBeGreaterThan(0);
  const boxes: Box[] = [];
  for (let i = 0; i < n; i++) {
    const button = buttons.nth(i);
    const b = (await button.boundingBox())!;
    const name = `${label}: button "${(await button.textContent())?.trim()}"`;
    expect(b.height, `${name} height`).toBeGreaterThanOrEqual(44);
    expect(b.width, `${name} width`).toBeGreaterThanOrEqual(44);
    expect(b.x, `${name} left edge`).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, `${name} right edge`).toBeLessThanOrEqual(width);
    const spill = await button.evaluate((el) => {
      const e = el as unknown as {
        scrollWidth: number;
        clientWidth: number;
        getBoundingClientRect(): { left: number; right: number };
        querySelectorAll(s: string): ArrayLike<{
          getBoundingClientRect(): { left: number; right: number; width: number };
        }>;
      };
      const box = e.getBoundingClientRect();
      const out = Array.from(e.querySelectorAll('span'))
        .map((c) => c.getBoundingClientRect())
        .filter((r) => r.width > 1)
        .some((r) => r.left < box.left - 0.5 || r.right > box.right + 0.5);
      return e.scrollWidth > e.clientWidth || out;
    });
    expect(spill, `${name} content spills`).toBe(false);
    boxes.push(b);
  }
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const [a, b] = [boxes[i]!, boxes[j]!];
      const apart =
        a.x + a.width <= b.x + 0.5 ||
        b.x + b.width <= a.x + 0.5 ||
        a.y + a.height <= b.y + 0.5 ||
        b.y + b.height <= a.y + 0.5;
      expect(apart, `${label}: buttons ${i + 1} and ${j + 1} overlap`).toBe(true);
    }
}

/** The four answers in two rows of two (BUG-0037), like Math and Pattern hunt. */
async function expectTwoByTwo(page: Page, label: string) {
  const boxes: Box[] = [];
  for (let i = 0; i < 4; i++) boxes.push((await page.locator('.wt-option').nth(i).boundingBox())!);
  const rows = new Set(boxes.map((b) => Math.round(b.y)));
  const cols = new Set(boxes.map((b) => Math.round(b.x)));
  expect(rows.size, `${label}: answer rows`).toBe(2);
  expect(cols.size, `${label}: answer columns`).toBe(2);
}

/** Everything a wrong answer shows: answers, feedback, "What to remember", the card, Got it. */
async function expectWrongAnswerFits(page: Page, label: string) {
  await expect(page.getByTestId('wt-why')).toBeVisible();
  await expectNoSidewaysScroll(page, label);
  await expectButtonsFit(page, `${label} answers`, '.wt-option');
  await expectButtonsFit(page, `${label} got it`, '.wt-button');
  await expectWholeWords(page, `${label} answers`, '.wt-option');
  await expectWholeWords(page, `${label} feedback`, '[data-testid="wt-feedback"]');
  await expectWholeWords(page, `${label} what to remember`, '[data-testid="wt-why"]');
  await expectWholeWords(page, `${label} card rows`, '.wt-card__row');
  await expectWholeWords(page, `${label} got it`, '.wt-button');
}

test.describe('world trip on a 320 px phone with 200% text, fixed rounds (BUG-0023, BUG-0029)', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test.setTimeout(240_000);

  for (const lang of ['en', 'nb', 'fr'] as const) {
    test(`${lang}: every question kind and level, a wrong answer, then the result`, async ({
      page,
      pageErrors,
    }) => {
      await newKid(page, `trip320${lang}`, lang);
      const cat = CATALOG[lang];
      const cases = casesFor(lang);
      let last: { seed: number; q: Question; level: number } | undefined;
      for (const { level, kind, code } of cases) {
        if (level > 1) await levelUpTo(page, level);
        const { seed, q } = seedFor(level, kind, code);
        const label = `${lang} L${level} ${kind} ${optionText(lang, kind, code)}`;
        await openSeeded(page, lang, seed, q);
        await setTextSize(page, '200%');
        await expectNoSidewaysScroll(page, `${label} before`);
        await expectButtonsFit(page, `${label} before`, '.wt-option');
        await expectWholeWords(page, `${label} before`, '.wt-option');
        await expectWholeWords(page, `${label} prompt`, '[data-testid="wt-prompt"]');
        // Pick the long name (it is wrong): the explanation and the card show it too.
        await page.locator('.wt-option').nth(q.options.indexOf(code)).click();
        await expect(page.getByTestId('wt-card')).toContainText(countryName(lang, code));
        await expect(page.getByRole('button', { name: cat.why.gotIt })).toBeVisible();
        await expectWrongAnswerFits(page, label);
        const prompt = (await page.getByTestId('wt-prompt').boundingBox())!;
        const otto = (await page.getByTestId('game-mascot').boundingBox())!;
        const why = (await page.getByTestId('wt-why').boundingBox())!;
        expect(prompt.y + prompt.height).toBeLessThanOrEqual(otto.y + 1);
        expect(otto.y + otto.height).toBeLessThanOrEqual(why.y + 1);
        last = { seed, q, level };
      }

      // Finish the last round (its questions are known from the seed) and check the result.
      const round = makeRound(last!.level, seededRng(last!.seed));
      await page.getByRole('button', { name: cat.why.gotIt }).click();
      for (let i = 1; i < round.length; i++) {
        const q = round[i]!;
        await expect(page.getByTestId('wt-prompt')).toHaveAttribute('data-kind', q.kind);
        await expect(page.locator('.wt-option')).toHaveText(
          q.options.map((c) => optionText(lang, q.kind, c)),
        );
        await page.locator('.wt-option').nth(q.options.indexOf(q.country)).click();
        const next = page.getByRole('button', { name: i < 9 ? cat.next : cat.finish });
        await expect(next).toBeVisible();
        if (i === 1 || i === 9) {
          await expectNoSidewaysScroll(page, `${lang} question ${i + 1}`);
          await expectButtonsFit(page, `${lang} question ${i + 1} next`, '.wt-button');
          await expectWholeWords(page, `${lang} question ${i + 1} next`, '.wt-button');
          await expectWholeWords(page, `${lang} question ${i + 1} feedback`, '.wt-feedback');
        }
        await next.click();
      }
      await expect(
        page.getByRole('heading', { level: 2, name: TEXT[lang].result(9) }),
      ).toBeVisible();
      await expectNoSidewaysScroll(page, `${lang} result`);
      await expectButtonsFit(page, `${lang} result`, '.wt-button');
      await expectWholeWords(page, `${lang} result buttons`, '.wt-button');
      await expectWholeWords(
        page,
        `${lang} result text`,
        '.wt-result__title, .wt-result__otto, .wt-result__xp, .wt-result__level, .wt-result__goal',
      );
      expect(pageErrors).toEqual([]);
    });
  }
});

/** Tablet and desktop at 100% text (BUG-0037): one per device project, the phone has its own. */
const WIDE: Record<string, { width: number; height: number }> = {
  'tablet-chromium': { width: 820, height: 1180 },
  'desktop-chromium': { width: 1280, height: 900 },
};

test.describe('world trip on tablet and desktop: 2 x 2 answers, whole names (BUG-0037)', () => {
  test.setTimeout(240_000);

  for (const lang of ['en', 'nb', 'fr'] as const) {
    test(`${lang}: every question kind and level`, async ({ page, pageErrors }, testInfo) => {
      const size = WIDE[testInfo.project.name];
      test.skip(!size, 'tablet and desktop projects only (320 px is covered above)');
      await page.setViewportSize(size!);
      await newKid(page, `tripwide${lang}`, lang);
      for (const { level, kind, code } of casesFor(lang)) {
        if (level > 1) await levelUpTo(page, level);
        const { seed, q } = seedFor(level, kind, code);
        const label = `${lang} ${size!.width}px L${level} ${kind} ${optionText(lang, kind, code)}`;
        await openSeeded(page, lang, seed, q);
        await expectTwoByTwo(page, `${label} before`);
        await expectButtonsFit(page, `${label} before`, '.wt-option');
        await expectWholeWords(page, `${label} before`, '.wt-option');
        await page.locator('.wt-option').nth(q.options.indexOf(code)).click();
        await expectTwoByTwo(page, `${label} after`);
        await expectWrongAnswerFits(page, label);
      }
      expect(pageErrors).toEqual([]);
    });
  }
});
