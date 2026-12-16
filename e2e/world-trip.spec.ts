import { readFileSync } from 'node:fs';
import { EUROPE } from '../src/apps/world-trip/data/europe';
import type en0 from '../src/apps/world-trip/i18n/en.json';
import { explainWrongFlag } from '../src/apps/world-trip/logic/explain';
import {
  flagPoolForLevel,
  isFlagKind,
  makeRound,
  poolForLevel,
  seededRng,
  QUESTION_KINDS,
  type Question,
  type QuestionKind,
} from '../src/apps/world-trip/logic/questions';
import { test, expect, type Page } from './fixtures';
import { describeGotIt } from './helpers/got-it';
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
 *
 * Flags (ENH-0050): half of every round are flag questions ("Which country has this flag?" with
 * 4 names, "Which is the flag of Norway?" with 4 flags named "Flag 1-4", never by country). A
 * wrong flag pick shows both flags side by side (named by their countries) with the difference
 * sentence and their colours. Flag answers are 2 x 2 on every screen, also at 320 px / 200%;
 * the layout suite covers both flag kinds on every level with a wrong and a right answer.
 * Since flag prompts do not name the country, every round here runs with the page clock pinned
 * (the round is seeded from `Date.now()`), and the clock is moved 2 s per answer so the answers
 * count for XP.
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
/** The name a text option shows for `code` (a flag option shows a flag; its country here). */
const optionText = (lang: Lang, kind: QuestionKind, code: string) =>
  kind === 'capitalOf' ? capitalName(lang, code) : countryName(lang, code);

/** The accessible names of a question's 4 answer buttons: names, or "Flag 1" ... "Flag 4". */
const optionNames = (lang: Lang, q: Question) =>
  q.options.map((c, i) =>
    q.kind === 'countryToFlag'
      ? fill(CATALOG[lang].flag.option, { n: String(i + 1) })
      : optionText(lang, q.kind, c),
  );

/** The question text for `q` in `lang`. */
function promptText(lang: Lang, q: Question): string {
  const cat = CATALOG[lang].question;
  const country = countryName(lang, q.country);
  switch (q.kind) {
    case 'capitalOf':
      return fill(cat.capitalOf, { country });
    case 'countryOf':
      return fill(cat.countryOf, { capital: capitalName(lang, q.country) });
    case 'flagToCountry':
      return cat.flagToCountry;
    default:
      return fill(cat.countryToFlag, { country });
  }
}

/** The answer buttons show `q`: their accessible names, and flags carry no country name. */
async function expectOptions(page: Page, lang: Lang, q: Question) {
  const buttons = page.locator('.wt-option');
  await expect(buttons).toHaveCount(4);
  const names = optionNames(lang, q);
  for (let i = 0; i < 4; i++) await expect(buttons.nth(i)).toHaveAccessibleName(names[i]!);
  if (q.kind === 'countryToFlag') {
    await expect(buttons).toHaveText(['', '', '', '']);
    await expect(buttons.locator('svg.wt-flag')).toHaveCount(4);
  }
}

/** The first seed from `from` whose round on `level` starts with a `kind` question. */
function seedStartingWith(level: number, kind: QuestionKind, from = SEED_BASE): number {
  for (let seed = from; seed < from + 5_000; seed++) {
    if (makeRound(level, seededRng(seed))[0]!.kind === kind) return seed;
  }
  throw new Error(`no seed for level ${level} ${kind}`);
}

async function showInLanguage(page: Page, lang: Lang) {
  const label = { en: 'English', nb: 'Norsk (bokmål)', fr: 'Français' }[lang];
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH' ? route.abort() : route.fallback(),
  );
  await page.getByRole('button', { name: label }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
}

/**
 * Plays the full round of `seed` on `level` (the page clock is pinned to `seed`); question 1 is
 * answered wrong and explained. Ends on the result screen.
 */
async function playRound(page: Page, lang: Lang, seed: number, level: number) {
  const cat = CATALOG[lang];
  const round = makeRound(level, seededRng(seed));
  const options = page.getByRole('group', { name: cat.options }).getByRole('button');
  let now = seed;
  for (let i = 0; i < 10; i++) {
    const q = round[i]!;
    await expect(page.getByText(TEXT[lang].progress(i + 1))).toBeVisible();
    await expect(page.getByTestId('wt-prompt')).toHaveText(promptText(lang, q));
    await expect(page.getByTestId('wt-prompt')).toHaveAttribute('data-kind', q.kind);
    await expectOptions(page, lang, q);
    if (q.kind === 'flagToCountry') {
      // The flag to recognise does not give the country away to a screen reader either.
      await expect(page.getByRole('img', { name: cat.flag.toGuess })).toBeVisible();
    }
    // A real think: answers under 300 ms earn no XP.
    now += 2000;
    await page.clock.setFixedTime(now);
    const status = page.getByRole('status');
    if (i === 0) {
      const wrong = q.options.find((c) => c !== q.country)!;
      await options.nth(q.options.indexOf(wrong)).click();
      const answerLine =
        q.kind === 'countryToFlag'
          ? fill(cat.feedback.answerFlag, { n: String(q.options.indexOf(q.country) + 1) })
          : fill(cat.feedback.answer, { answer: optionText(lang, q.kind, q.country) });
      await expect(page.getByTestId('wt-feedback')).toHaveText(
        `${cat.feedback.wrong} ${answerLine}`,
      );
      const why = status.getByTestId('wt-why');
      if (isFlagKind(q.kind)) {
        await expectFlagExplanation(page, lang, q.country, wrong);
      } else {
        // Both facts: the right one with its region, and what the pick really is.
        await expect(why).toContainText(
          fill(cat.why.fact, {
            capital: capitalName(lang, q.country),
            country: countryName(lang, q.country),
            region: cat.region[regionOf(q.country)],
          }),
        );
        await expect(why).toContainText(
          fill(q.kind === 'capitalOf' ? cat.why.pickedCapital : cat.why.pickedCountry, {
            capital: capitalName(lang, wrong),
            country: countryName(lang, wrong),
          }),
        );
        const card = why.getByTestId('wt-card');
        await expect(card).toContainText(countryName(lang, q.country));
        await expect(card).toContainText(capitalName(lang, wrong));
      }
      await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'help');
      await page.getByRole('button', { name: cat.why.gotIt }).click();
    } else {
      await options.nth(q.options.indexOf(q.country)).click();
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

/**
 * After a wrong flag pick: both flags side by side, named by their countries (right first),
 * the difference sentence, and each flag's colours.
 */
async function expectFlagExplanation(page: Page, lang: Lang, right: string, picked: string) {
  const cat = CATALOG[lang];
  const why = page.getByRole('status').getByTestId('wt-why');
  const pair = why.getByTestId('wt-flag-pair');
  await expect(pair.getByRole('img')).toHaveCount(2);
  await expect(pair.getByRole('img').nth(0)).toHaveAccessibleName(
    `${cat.why.flagRight} ${countryName(lang, right)}`,
  );
  await expect(pair.getByRole('img').nth(1)).toHaveAccessibleName(
    `${cat.why.flagPicked} ${countryName(lang, picked)}`,
  );
  await expect(pair.locator('.wt-flag-pair__name')).toHaveText([
    countryName(lang, right),
    countryName(lang, picked),
  ]);
  const ex = explainWrongFlag({ country: right, chosen: picked });
  await expect(why.locator('[data-key="hint"]')).toHaveText(cat.why.hint[ex.hint]);
  const lines = ex.flags.map((f) =>
    fill(f.emblem ? cat.why.flagColoursEmblem : cat.why.flagColours, {
      country: countryName(lang, f.country),
      colours: f.colours.map((c) => cat.colour[c]).join(', '),
    }),
  );
  await expect(why.locator('[data-key="flagColours"]')).toHaveText(lines);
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
    [...good.slice(0, 9), { ...good[9]!, kind: 'flagOf' }], // not a kind of the game
    // ENH-0050, flag kinds: still codes from the fixed list only.
    [...good.slice(0, 9), { ...good[9]!, kind: 'countryToFlag', chosen: 'US' }],
    [...good.slice(0, 9), { ...good[9]!, kind: 'flagToCountry', chosen: 'Spain' }],
    [...good.slice(0, 9), { ...good[9]!, kind: 'countryToFlag', chosen: 'Flag 2' }],
    [...good.slice(0, 9), { ...good[9]!, kind: 'countryToFlag', chosen: 2 }],
    // A city-state is fine in a flag question but never in a capital question.
    [...good.slice(0, 9), { kind: 'countryOf', country: 'VA', chosen: 'VA', ms: 2000 }],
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

    // The round below starts with "Which is the flag of ...?" (fixed clock).
    const seed = seedStartingWith(1, 'countryToFlag');
    await page.clock.setFixedTime(seed);
    await page.goto('/');
    const card = page.getByRole('link', { name: TEXT.en.card });
    await expect(card).toContainText('New!');
    await expect(card.locator('img')).toHaveAttribute('src', /icon|svg/);
    await card.click();
    await expect(page).toHaveURL(/\/apps\/world-trip$/);
    await expect(page.getByText('Level 1', { exact: true })).toBeVisible();
    await playRound(page, 'en', seed, 1);
    await page.getByRole('button', { name: en.result.home }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: TEXT.en.card })).not.toContainText('New!');
    await expect(page.getByRole('link', { name: TEXT.en.card })).toContainText('104 XP');
    // A city-state's flag answer is a real answer (ENH-0050): accepted, scored on the server.
    const flagRound = makeRound(1, seededRng(SEED_BASE + 7)).map((q) => ({
      kind: q.kind,
      country: q.country,
      chosen: q.country,
      ms: 2000,
    }));
    const flagQ = flagRound.findIndex((a) => isFlagKind(a.kind));
    flagRound[flagQ] = { ...flagRound[flagQ]!, chosen: 'VA' };
    const accepted = await postJson(page.request, '/api/apps/world-trip/results', {
      answers: flagRound,
    });
    expect(accepted.status()).toBe(200);
    expect(await accepted.json()).toMatchObject({ progress: { data: { last: 9 } } });
    expect(pageErrors).toEqual([]);
  });

  test('a round in nb', async ({ page, pageErrors }) => {
    await loginAsLearner(page);
    // The shared learner's level is whatever earlier runs left: this seed starts with "Which
    // country has this flag?" on every level, and the level is read from the game's badge.
    let seed = SEED_BASE + 50_000;
    const startsWithFlag = (l: number) =>
      makeRound(l, seededRng(seed))[0]!.kind === 'flagToCountry';
    while (![1, 2, 3, 4].every(startsWithFlag)) seed++;
    await page.clock.setFixedTime(seed);
    await page.goto('/');
    await showInLanguage(page, 'nb');
    await page.getByRole('link', { name: TEXT.nb.card }).click();
    await expect(page).toHaveURL(/\/apps\/world-trip$/);
    const badge = await page.locator('.wt-badge').textContent();
    const level = Number(/\d+/.exec(badge ?? '')![0]);
    await playRound(page, 'nb', seed, level);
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
  const pool = isFlagKind(kind) ? flagPoolForLevel(level) : poolForLevel(level);
  return [...pool].sort((a, b) => longest(b) - longest(a) || a.localeCompare(b))[0]!;
}

type Case = { level: number; kind: QuestionKind; code: string };

/**
 * One fixed question per level x kind (with the level's longest-word option as a wrong answer;
 * for `countryToFlag` the flag of the country with the longest name, shown in the explanation),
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
  await expectOptions(page, lang, q);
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

/** Flag answers are always 2 x 2 (ENH-0050); name answers stack on a narrow screen. */
async function expectFlagOptionsLayout(page: Page, label: string, q: Question) {
  if (q.kind === 'countryToFlag') await expectTwoByTwo(page, `${label} flags`);
}

/** The right flag and the picked one side by side, the right one first (ENH-0050). */
async function expectFlagPairSideBySide(page: Page, label: string) {
  const items = page.locator('.wt-flag-pair__item');
  await expect(items).toHaveCount(2);
  const [a, b] = [(await items.nth(0).boundingBox())!, (await items.nth(1).boundingBox())!];
  expect(Math.abs(a.y - b.y), `${label}: flags side by side`).toBeLessThanOrEqual(1);
  expect(a.x + a.width, `${label}: right flag first`).toBeLessThanOrEqual(b.x + 0.5);
}

/** Everything a wrong answer shows: answers, feedback, "What to remember", the card, Got it. */
async function expectWrongAnswerFits(page: Page, label: string) {
  await expect(page.getByTestId('wt-why')).toBeVisible();
  if ((await page.getByTestId('wt-flag-pair').count()) > 0) {
    await expectFlagPairSideBySide(page, label);
    await expectWholeWords(page, `${label} flag names`, '.wt-flag-pair__name');
    await expectWholeWords(page, `${label} flag lines`, '.wt-why__lines > li');
  }
  await expectNoSidewaysScroll(page, label);
  await expectButtonsFit(page, `${label} answers`, '.wt-option');
  await expectButtonsFit(page, `${label} got it`, '.wt-button');
  await expectWholeWords(page, `${label} answers`, '.wt-option');
  await expectWholeWords(page, `${label} feedback`, '[data-testid="wt-feedback"]');
  await expectWholeWords(page, `${label} what to remember`, '[data-testid="wt-why"]');
  await expectWholeWords(page, `${label} card rows`, '.wt-card__row');
  await expectWholeWords(page, `${label} got it`, '.wt-button');
}

/**
 * The same fixed flag question answered right (ENH-0050): no sideways scroll, flags 2 x 2, the
 * answers and Next fit, whole words in the feedback. Keeps the current text size.
 */
async function expectRightFlagAnswerFits(
  page: Page,
  lang: Lang,
  seed: number,
  q: Question,
  label: string,
) {
  const size = await page.evaluate(
    () => (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize,
  );
  await openSeeded(page, lang, seed, q);
  if (size) await setTextSize(page, size);
  await page.locator('.wt-option').nth(q.options.indexOf(q.country)).click();
  await expect(page.getByTestId('wt-feedback')).toContainText(CATALOG[lang].feedback.right);
  await expect(page.getByTestId('wt-why')).toHaveCount(0);
  const right = `${label} right answer`;
  await expectNoSidewaysScroll(page, right);
  await expectButtonsFit(page, right, '.wt-option');
  await expectButtonsFit(page, right, '.wt-button');
  await expectWholeWords(page, right, '.wt-option, [data-testid="wt-feedback"], .wt-button');
  await expectFlagOptionsLayout(page, right, q);
}

test.describe('world trip on a 320 px phone with 200% text, fixed rounds (BUG-0023, BUG-0029)', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test.setTimeout(600_000);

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
        await expectFlagOptionsLayout(page, `${label} before`, q);
        // Pick the long name (it is wrong): the explanation and the card show it too.
        await page.locator('.wt-option').nth(q.options.indexOf(code)).click();
        await expect(page.getByTestId(isFlagKind(kind) ? 'wt-flag-pair' : 'wt-card')).toContainText(
          countryName(lang, code),
        );
        await expect(page.getByRole('button', { name: cat.why.gotIt })).toBeVisible();
        await expectWrongAnswerFits(page, label);
        await expectFlagOptionsLayout(page, `${label} after`, q);
        const prompt = (await page.getByTestId('wt-prompt').boundingBox())!;
        const otto = (await page.getByTestId('game-mascot').boundingBox())!;
        const why = (await page.getByTestId('wt-why').boundingBox())!;
        expect(prompt.y + prompt.height).toBeLessThanOrEqual(otto.y + 1);
        expect(otto.y + otto.height).toBeLessThanOrEqual(why.y + 1);
        if (isFlagKind(kind)) await expectRightFlagAnswerFits(page, lang, seed, q, label);
        last = { seed, q, level };
      }

      // Finish the last round (its questions are known from the seed) and check the result.
      const round = makeRound(last!.level, seededRng(last!.seed));
      await page.getByRole('button', { name: cat.why.gotIt }).click();
      for (let i = 1; i < round.length; i++) {
        const q = round[i]!;
        await expect(page.getByTestId('wt-prompt')).toHaveAttribute('data-kind', q.kind);
        await expectOptions(page, lang, q);
        await page.locator('.wt-option').nth(q.options.indexOf(q.country)).click();
        const next = page.getByRole('button', { name: i < 9 ? cat.next : cat.finish });
        await expectFlagOptionsLayout(page, `${lang} question ${i + 1}`, q);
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
  test.setTimeout(600_000);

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
        if (isFlagKind(kind)) await expectRightFlagAnswerFits(page, lang, seed, q, label);
      }
      expect(pageErrors).toEqual([]);
    });
  }
});

// BUG-0022, BUG-0030: "Got it" in the page flow after the explanation, at 320/200 and 375 x 667.
describeGotIt({ id: 'world-trip', p: 'wt', picture: '.wt-question' });
