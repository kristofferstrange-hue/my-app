import {
  BLANKS,
  choiceKey,
  compareTypeOf,
  gcd,
  HUNDREDTHS,
  hundredthsOf,
  isHundredKind,
  isDecimalKind,
  isRightChoice,
  isSwapped,
  KINDS,
  makeRound,
  PERCENT_BASES,
  questionKey,
  sameValue,
  seededRng,
  SHAPES,
  slipOf,
  type AskedQuestion,
  type Blank,
  type Choice,
  type CompareType,
  type Kind,
  type Question,
  type Shape,
} from '../src/apps/fraction-bakery/logic/fractions';
import { scoreRound } from '../src/shared/game/scoring';
import { test, expect, type Page } from './fixtures';
import { describeGotIt } from './helpers/got-it';
import { errorCode, postJson } from './helpers/api';
import { loginViaApi, logout, requireCredentials } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';
import { expectButtonsFit } from './helpers/layout';
import { expectWholeWords } from './helpers/words';

/**
 * "Fraction bakery" (ENH-0044, ENH-0048 levels 4-5, ENH-0049 levels 6-7): a new kid sees the "Fraction bakery" card with "New!" and its
 * icon, opens the game on level 1 and plays a round of 10. A wrong answer draws the picture
 * again with numbered slices. Mid-round "Back to menu" asks first (ENH-0053). Forged results
 * get 400 VALIDATION and store nothing. Plays rounds (writes progress), so it skips on
 * production.
 *
 * Retro sprint 04: fixed-seed rounds (page clock pinned, the app seeds its round with
 * Date.now()) for EVERY question kind x shape x level, in en, nb and fr: at 320 px with 200%
 * text, and at 820 and 1280 px with 100% text (answers 2 x 2 there). Each viewport runs in one
 * project only (320 on mobile, 820 on tablet, 1280 on desktop): the viewport is set by the test,
 * so the other projects would only repeat it.
 *
 * ENH-0049: levels 6-7 (percent and decimals) add every new kind, and pinned fractions for every
 * string variant: 1/100 ("1 square ... 1 hundredth", "0,01 is 1 hundredth", the 0,1 slip "not 10
 * hundredths"), 1/10 (the 0,01 slip "not 1 hundredth"), and the level-down line that names level 6.
 * BUG-0047: every plural tenths/hundredths slip, both ways, has its own round at 320 px / 200%.
 */

test.skip(isProductionTarget(), 'plays rounds (writes progress)');

type Lang = 'en' | 'nb' | 'fr';
const LANGS: readonly Lang[] = ['en', 'nb', 'fr'];

const TEXT = {
  en: {
    card: /^Fraction bakery/,
    description: 'Cut pizzas and bars into slices and learn fractions.',
    options: 'Choose the answer',
    progress: (n: number) => `Question ${n} of 10`,
    right: 'Right!',
    wrong: 'Not quite.',
    why: "Let's look at the slices",
    otto: "Let's look at the slices together!",
    gotIt: 'Got it',
    next: 'Next',
    finish: 'See my result',
    result: (n: number) => `You got ${n} of 10`,
    again: 'Play again',
    home: 'Back to the start page',
    back: 'Back to menu',
    leave: 'Leave this round?',
    stay: 'Keep playing',
    prompt: {
      toPercent: 'What percent is it?',
      fromPercent: 'Which fraction is it?',
      toDecimal: 'Write it as a decimal.',
      fromDecimal: 'Which fraction is it?',
    },
    level6: 'percent',
  },
  nb: {
    card: /^Brøkbakeriet/,
    description: 'Del pizzaer og plater i biter og lær brøk.',
    options: 'Velg svaret',
    progress: (n: number) => `Oppgave ${n} av 10`,
    right: 'Riktig!',
    wrong: 'Ikke helt.',
    why: 'La oss se på bitene',
    otto: 'La oss se på bitene sammen!',
    gotIt: 'Skjønner!',
    next: 'Neste',
    finish: 'Se resultatet',
    result: (n: number) => `Du fikk ${n} av 10`,
    again: 'Spill igjen',
    home: 'Tilbake til startsiden',
    back: 'Tilbake til menyen',
    leave: 'Vil du avslutte runden?',
    stay: 'Spill videre',
    prompt: {
      toPercent: 'Hvor mange prosent er det?',
      fromPercent: 'Hvilken brøk er det?',
      toDecimal: 'Skriv det som desimaltall.',
      fromDecimal: 'Hvilken brøk er det?',
    },
    level6: 'prosent',
  },
  fr: {
    card: /^La boulangerie des fractions/,
    description: 'Coupe des pizzas et des barres en parts et apprends les fractions.',
    options: 'Choisis la réponse',
    progress: (n: number) => `Question ${n} sur 10`,
    right: 'C’est juste !',
    wrong: 'Pas tout à fait.',
    why: 'Regardons les parts',
    otto: 'Regardons les parts ensemble !',
    gotIt: 'J’ai compris',
    next: 'Suivant',
    finish: 'Voir mon résultat',
    result: (n: number) => `Tu as ${n} sur 10`,
    again: 'Rejouer',
    home: 'Retour à l’accueil',
    back: 'Retour au menu',
    leave: 'Quitter cette manche ?',
    stay: 'Continuer à jouer',
    prompt: {
      toPercent: 'Ça fait combien de pour cent\u202f?',
      fromPercent: 'C’est quelle fraction\u202f?',
      toDecimal: 'Écris-le sous forme de nombre décimal.',
      fromDecimal: 'C’est quelle fraction\u202f?',
    },
    level6: 'les pourcentages',
  },
} as const;

type BrowserDoc = {
  document: { documentElement: { style: { fontSize: string } } };
};

/** "compare:bar:3/8:5/8" or "equiv:pizza:2/4:k2:n" -> the question parameters. */
function parseQuestion(key: string): Question {
  const [kind, shape, first, second, third] = key.split(':');
  expect(KINDS).toContain(kind);
  expect(SHAPES).toContain(shape);
  const [n, d] = first!.split('/').map(Number);
  const q: Question = { kind: kind as Kind, shape: shape as Shape, n: n!, d: d! };
  if (kind === 'equiv') {
    expect(BLANKS).toContain(third);
    return { ...q, k: Number(second!.slice(1)), blank: third as Blank };
  }
  if (second) {
    const [n2, d2] = second.split('/').map(Number);
    return { ...q, n2: n2!, d2: d2! };
  }
  return q;
}

async function currentQuestion(page: Page): Promise<Question> {
  return parseQuestion((await page.getByTestId('fb-question').getAttribute('data-question'))!);
}

/** The options on screen as choices (from `data-value`). */
async function shownOptions(page: Page): Promise<Choice[]> {
  const values = await page
    .locator('.fb-option')
    .evaluateAll((els) =>
      els.map((el) => (el as unknown as { dataset: { value: string } }).dataset.value),
    );
  return values.map((v) => {
    // ENH-0049: a percent or decimal button carries whole hundredths ("75").
    if (/^\d+$/.test(v)) return Number(v);
    if (!v.includes('/')) return v as Choice;
    const [n, d] = v.split('/').map(Number);
    return { n: n!, d: d! };
  });
}

const option = (page: Page, c: Choice) => page.locator(`.fb-option[data-value="${choiceKey(c)}"]`);

async function signInAsAdmin(page: Page) {
  const creds = requireCredentials('admin');
  for (let attempt = 0; attempt < 40; attempt++) {
    const res = await postJson(page.request, '/api/auth/login', creds);
    if (res.status() === 200) return;
    if (![401, 429].includes(res.status())) break;
    await page.waitForTimeout(1000);
  }
  await loginViaApi(page, creds);
}

/** A fresh kid (admin API) with account language `language`, signed in on `page`. */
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

const toAnswer = (q: AskedQuestion, chosen: Choice, ms = 2000) => ({
  kind: q.kind,
  shape: q.shape,
  n: q.n,
  d: q.d,
  ...(q.n2 === undefined ? {} : { n2: q.n2, d2: q.d2 }),
  ...(q.k === undefined ? {} : { k: q.k, blank: q.blank }),
  chosen,
  ms,
});

/** Perfect rounds through the API (scored as usual) until the kid is on `target`. */
async function levelUpTo(page: Page, from: number, target: number) {
  let level = from;
  for (let i = 0; i < 14 && level < target; i++) {
    const answers = makeRound(level, seededRng(2000 + i)).map((q) =>
      toAnswer(
        q,
        q.options.find((o) => isRightChoice(q, o))!,
      ),
    );
    const res = await postJson(page.request, '/api/apps/fraction-bakery/results', { answers });
    expect(res.status()).toBe(200);
    level = ((await res.json()) as { progress: { level: number } }).progress.level;
  }
  expect(level).toBe(target);
}

/** Forged rounds the server must refuse with 400 VALIDATION, storing nothing. */
async function postForgedResults(page: Page) {
  const good = makeRound(1, seededRng(7)).map((q) => toAnswer(q, q.options[0]!));
  const last = good[9]!;
  const nine = good.slice(0, 9);
  const forged = [
    nine, // 9 answers
    [...good, last], // 11 answers
    [...nine, good[0]], // a question twice
    [...nine, { ...last, kind: 'name', n: 3, d: 7, chosen: { n: 3, d: 7 } }], // 7 slices
    [...nine, { ...last, kind: 'name', n: 4, d: 4, chosen: { n: 4, d: 4 } }], // all coloured
    [...nine, { ...last, kind: 'half', chosen: { n: 1, d: 2 } }], // not a relation
    [...nine, { ...last, kind: 'pick', n: 3, d: 8, chosen: { n: 8, d: 3 } }], // no such picture
    [...nine, { ...last, kind: 'compare', shape: 'bar', n: 2, d: 3, n2: 3, d2: 4, chosen: 'gt' }],
    // ENH-0048: nothing to simplify, a cut we never draw (15/18), a changed shown number.
    [...nine, { ...last, kind: 'simplify', n: 3, d: 4, chosen: { n: 3, d: 4 } }],
    [...nine, { ...last, kind: 'equiv', n: 5, d: 6, k: 3, blank: 'n', chosen: { n: 15, d: 18 } }],
    [...nine, { ...last, kind: 'equiv', n: 1, d: 2, k: 2, blank: 'n', chosen: { n: 2, d: 6 } }],
    // ENH-0049: a float, not simplest (2/4), not whole hundredths (1/3), a fraction for a percent.
    [...nine, { ...last, kind: 'toDecimal', shape: 'bar', n: 3, d: 4, chosen: 0.75 }],
    [...nine, { ...last, kind: 'toPercent', shape: 'bar', n: 2, d: 4, chosen: 50 }],
    [...nine, { ...last, kind: 'toPercent', shape: 'bar', n: 1, d: 3, chosen: 33 }],
    [...nine, { ...last, kind: 'toPercent', shape: 'bar', n: 3, d: 4, chosen: { n: 3, d: 4 } }],
    [...nine, { ...last, kind: 'fromPercent', shape: 'bar', n: 3, d: 4, chosen: 75 }],
  ];
  for (const answers of forged) {
    const res = await postJson(page.request, '/api/apps/fraction-bakery/results', {
      answers,
      xp: 1000,
      correct: 10,
    });
    expect(res.status()).toBe(400);
    expect(await errorCode(res)).toBe('VALIDATION');
  }
}

/**
 * A wrong option; on a name question the swapped fraction (8/3), on simplest form the same size
 * but not simplest (12/16 for 6/8), on a decimal the tenths/hundredths slip, to see those lines
 * too.
 */
function wrongChoice(q: Question, options: Choice[]): Choice {
  // ENH-0049: on a decimal, the tenths/hundredths slip (0,04 or 4/100 for 0,4).
  const slip = isDecimalKind(q.kind) ? slipOf(hundredthsOf(q)) : null;
  const trap = (o: Choice) =>
    (slip !== null && (o === slip || (typeof o === 'object' && o.d === 100 && o.n === slip))) ||
    isSwapped(q, o) ||
    (q.kind === 'simplify' && typeof o === 'object' && sameValue(o, q) && !isRightChoice(q, o));
  return options.find(trap) ?? options.find((o) => !isRightChoice(q, o))!;
}

test.describe('fraction bakery (ENH-0044)', () => {
  test.setTimeout(90_000);

  test('a new kid: card with "New!", level 1, a round with a wrong answer, back-to-menu asks', async ({
    page,
    pageErrors,
  }) => {
    const t = TEXT.en;
    await newKid(page, 'fb', 'en');

    await postForgedResults(page);
    const progress = await (await page.request.get('/api/apps/fraction-bakery/progress')).json();
    expect(progress).toMatchObject({ progress: { xp: 0, level: 1, data: { rounds: 0 } } });

    await page.goto('/');
    const card = page.getByRole('link', { name: t.card });
    await expect(card).toContainText('New!');
    await expect(card).toContainText(t.description);
    await expect(card.locator('img')).toHaveCount(1);
    await card.click();
    await expect(page).toHaveURL(/\/apps\/fraction-bakery$/);
    await expect(page.getByText('Level 1', { exact: true })).toBeVisible();

    const options = page.getByRole('group', { name: t.options }).getByRole('button');
    const status = page.getByRole('status');
    let missed = false;
    const played: { right: boolean; ms: number }[] = [];
    for (let i = 0; i < 10; i++) {
      await expect(page.getByTestId('fb-progress')).toHaveText(t.progress(i + 1));
      await expect(options).toHaveCount(4);
      const q = await currentQuestion(page);
      expect(['name', 'pick']).toContain(q.kind);
      const shown = await shownOptions(page);
      expect(shown.filter((o) => isRightChoice(q, o))).toHaveLength(1);
      // A real think: answers under 300 ms earn no XP.
      await page.waitForTimeout(350);
      if (i === 0) {
        await option(page, wrongChoice(q, shown)).click();
        missed = true;
        await expect(page.getByTestId('fb-feedback')).toContainText(t.wrong);
        const why = status.getByTestId('fb-why');
        await expect(why).toContainText(t.why);
        await expect(why.getByTestId('fb-slice-number')).toHaveCount(q.d);
        await expect(why.getByTestId('fb-slice-number').last()).toHaveText(String(q.d));
        await expect(status.getByTestId('game-mascot')).toContainText(t.otto);
        await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'help');

        // ENH-0053: one answer given, so "Back to menu" asks first; "Keep playing" stays.
        await page.getByRole('button', { name: t.back, exact: true }).click();
        const dialog = page.getByRole('dialog', { name: t.leave });
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: t.stay }).click();
        await expect(dialog).toBeHidden();
        await expect(page).toHaveURL(/\/apps\/fraction-bakery$/);

        await page.getByRole('button', { name: t.gotIt }).click();
        played.push({ right: false, ms: 2000 });
      } else {
        await option(
          page,
          shown.find((o) => isRightChoice(q, o))!,
        ).click();
        await expect(page.getByTestId('fb-feedback')).toContainText(t.right);
        await expect(status.getByTestId('fb-why')).toHaveCount(0);
        await page.getByRole('button', { name: i < 9 ? t.next : t.finish }).click();
        played.push({ right: true, ms: 2000 });
      }
    }
    expect(missed).toBe(true);
    await expect(page.getByRole('heading', { level: 2, name: t.result(9) })).toBeVisible();
    await expect(page.getByTestId('fb-xp')).toContainText(`+${scoreRound(played).xp} XP`);
    await expect(page.getByTestId('game-stars')).toBeVisible();
    await page.getByRole('button', { name: t.home }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: t.card })).not.toContainText('New!');
    expect(pageErrors).toEqual([]);
  });
});

// ---- fixed-seed layout suite (retro sprint 04) ----

/** Seeds start here (a real date, so nothing in the app sees 1970). */
const SEED_BASE = Date.UTC(2026, 11, 9);

/** What a fixed round's first question must be. */
interface Case {
  level: number;
  kind: Kind;
  shape: Shape;
  compare?: CompareType;
  blank?: Blank;
  /** ENH-0049: exactly this fraction (`1/100`, never 41/100), or any in hundredths (`/100`). */
  frac?: string;
}

const CASES: Case[] = [
  ...(['name', 'pick'] as const).flatMap((kind) =>
    SHAPES.map((shape) => ({ level: 1, kind, shape })),
  ),
  ...(['name', 'pick', 'half'] as const).flatMap((kind) =>
    SHAPES.map((shape) => ({ level: 2, kind, shape })),
  ),
  ...(['sameD', 'sameN', 'unit', 'halves'] as const).map((compare) => ({
    level: 3,
    kind: 'compare' as const,
    shape: 'bar' as const,
    compare,
  })),
  // ENH-0048: "2/4 = ?/8", "3/? = 9/12" and the picture on level 4, simplest form on level 5.
  ...BLANKS.flatMap((blank) =>
    SHAPES.map((shape) => ({ level: 4, kind: 'equiv' as const, shape, blank })),
  ),
  ...SHAPES.map((shape) => ({ level: 5, kind: 'simplify' as const, shape })),
  // ENH-0049: percent both ways on level 6; level 7 mixed. 1/10 as a decimal: the slip "not 1
  // hundredth"; 1/100: "1 square", "1 hundredth" and the slip "not 10 hundredths".
  { level: 6, kind: 'toPercent', shape: 'bar' },
  { level: 6, kind: 'fromPercent', shape: 'bar' },
  { level: 7, kind: 'toDecimal', shape: 'bar', frac: '1/10' },
  { level: 7, kind: 'fromDecimal', shape: 'bar', frac: '1/100' },
  { level: 7, kind: 'toPercent', shape: 'bar', frac: '/100' },
  { level: 7, kind: 'fromPercent', shape: 'bar', frac: '/100' },
];

/**
 * BUG-0047: every decimal question whose tenths/hundredths slip is plural ("Not 6 hundredths: that
 * is 0.06."), both ways, from the game's own fractions.
 */
const SLIP_CASES: Case[] = (['toDecimal', 'fromDecimal'] as const).flatMap((kind) =>
  [...PERCENT_BASES, ...HUNDREDTHS]
    .filter((f) => (slipOf(hundredthsOf(f)) ?? 1) > 1)
    .map((f) => ({ level: 7, kind, shape: 'bar' as const, frac: `${f.n}/${f.d}` })),
);

const label = (c: Case) =>
  `L${c.level} ${c.kind}:${c.shape}${c.compare ? `:${c.compare}` : ''}${c.blank ? `:${c.blank}` : ''}${c.frac ? `:${c.frac}` : ''}`;

/**
 * The first seed from SEED_BASE whose round on `c.level` starts with a question of that kind
 * and shape. Deterministic, so every run gets the same round. Name and pick also want the
 * finest cut the level has (6 on level 1, 12 on level 2) for the tightest layout; equiv and
 * simplify want 12 slices (two-digit numbers, the most cut lines).
 */
function seedFor(c: Case): { seed: number; q: AskedQuestion } {
  const finest = c.level === 1 ? 6 : 12;
  const cut = (q: Question) => (q.kind === 'equiv' ? q.d * q.k! : q.d);
  for (const strict of [true, false])
    for (let seed = SEED_BASE; seed < SEED_BASE + 20_000; seed++) {
      const q = makeRound(c.level, seededRng(seed))[0]!;
      if (q.kind !== c.kind || q.shape !== c.shape) continue;
      if (c.compare && compareTypeOf(q) !== c.compare) continue;
      if (c.blank && q.blank !== c.blank) continue;
      if (c.frac?.startsWith('/')) {
        if (`/${q.d}` !== c.frac) continue;
        if (strict && q.n < 10) continue; // two digits
      } else if (c.frac && `${q.n}/${q.d}` !== c.frac) continue;
      if (isHundredKind(c.kind)) return { seed, q };
      if (strict && c.kind !== 'half' && c.kind !== 'compare' && cut(q) !== finest) continue;
      return { seed, q };
    }
  throw new Error(`no seed for ${label(c)}`);
}

type Box = { x: number; y: number; width: number; height: number };

/** The answers sit in 2 columns and 2 rows (or 2 + 1 for 3 answers). */
async function expectTwoByTwo(page: Page, what: string) {
  const boxes: Box[] = [];
  const options = page.locator('.fb-option');
  for (let i = 0; i < (await options.count()); i++)
    boxes.push((await options.nth(i).boundingBox())!);
  const xs = new Set(boxes.map((b) => Math.round(b.x)));
  const ys = new Set(boxes.map((b) => Math.round(b.y)));
  expect(xs.size, `${what}: answer columns`).toBe(2);
  expect(ys.size, `${what}: answer rows`).toBe(2);
}

/** Every element inside `selector` stays inside the screen. */
async function expectInside(page: Page, what: string, selector: string, width: number) {
  const right = await page
    .locator(selector)
    .locator('*')
    .evaluateAll((els) =>
      Math.max(
        0,
        ...els.map(
          (el) =>
            (
              el as unknown as { getBoundingClientRect(): { right: number } }
            ).getBoundingClientRect().right,
        ),
      ),
    );
  expect(right, `${what}: ${selector} sticks out`).toBeLessThanOrEqual(width);
}

/** Every picture is at least 44 x 44 px. */
async function expectPicturesBig(page: Page, what: string, selector: string) {
  const pics = page.locator(selector).filter({ visible: true });
  for (let i = 0; i < (await pics.count()); i++) {
    const b = (await pics.nth(i).boundingBox())!;
    expect(b.width, `${what}: ${selector} ${i + 1} width`).toBeGreaterThanOrEqual(44);
    expect(b.height, `${what}: ${selector} ${i + 1} height`).toBeGreaterThanOrEqual(44);
  }
}

/**
 * One case: open the pinned round, check the question and answers, answer wrong, check the
 * explanation, the answers again and the Got it button.
 */
async function checkCase(page: Page, lang: Lang, c: Case, width: number, large: boolean) {
  const t = TEXT[lang];
  const what = `${lang} ${width}${large ? '/200%' : ''} ${label(c)}`;
  const { seed, q } = seedFor(c);
  await page.clock.setFixedTime(seed);
  await page.goto('/apps/fraction-bakery');
  await expect(page.getByTestId('fb-question')).toHaveAttribute('data-question', questionKey(q));
  await expect(page.getByText(`${t.progress(1)}`)).toBeVisible();
  if (large) {
    await page.evaluate(() => {
      (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
    });
  }
  const count = q.kind === 'half' || q.kind === 'compare' ? 3 : 4;
  await expect(page.locator('.fb-option')).toHaveCount(count);
  if (isHundredKind(q.kind)) {
    await expect(page.locator('.fb-question__prompt')).toHaveText(t.prompt[q.kind]);
    await expectWholeWords(page, `${what} value`, '.fb-question .fb-value');
  }

  await expectButtonsFit(page, `${what} before`, '.fb-option', width);
  await expectWholeWords(page, `${what} question`, '.fb-question');
  await expectWholeWords(page, `${what} options`, '.fb-option');
  await expectPicturesBig(page, `${what} question`, '.fb-question .fb-pic');
  await expectPicturesBig(page, `${what} options`, '.fb-option .fb-pic');
  if (!large) await expectTwoByTwo(page, what);

  const shown = await shownOptions(page);
  await option(page, wrongChoice(q, shown)).click();
  const why = page.getByTestId('fb-why');
  await expect(why).toBeVisible();
  await expect(page.getByTestId('fb-feedback')).toContainText(t.wrong);
  if (q.kind === 'name' || q.kind === 'pick') {
    await expect(why.getByTestId('fb-slice-number')).toHaveCount(q.d);
    if (q.kind === 'name') await expect(why.locator('[data-line="swapped"]')).toBeVisible();
  } else if (isHundredKind(q.kind)) {
    // ENH-0049: the 100-square bar with h coloured, the chain, the lines; the slip line when the
    // pick was the tenths/hundredths slip.
    const h = hundredthsOf(q);
    const bar = why.getByTestId('fb-hundred');
    await expect(bar).toBeVisible();
    await expect(bar.locator('[data-coloured="true"]')).toHaveCount(h);
    await expect(why.getByTestId('fb-chain')).toBeVisible();
    await expect(why.getByTestId('fb-chain-percent')).toHaveText(
      lang === 'en' ? `${h}%` : new RegExp(`^${h}[\u00a0\u202f]%$`),
    );
    const dec = why.getByTestId('fb-chain-decimal');
    await expect(dec).toHaveText(lang === 'en' ? /^0\.\d{1,2}$/ : /^0,\d{1,2}$/);
    const keys = isDecimalKind(q.kind) ? ['hundred', 'decimalIs'] : ['hundred', 'percentMeans'];
    if (isDecimalKind(q.kind) && slipOf(h) !== null) keys.push('slip');
    await expect(why.getByTestId('fb-why-line')).toHaveCount(keys.length);
    for (const [i, key] of keys.entries()) {
      await expect(why.getByTestId('fb-why-line').nth(i)).toHaveAttribute('data-line', key);
    }
    if (keys.includes('slip')) {
      const slip = why.locator('[data-line="slip"]');
      await expect(slip).toBeVisible();
      await expectWholeWords(page, `${what} slip`, '.fb-why [data-line="slip"]');
      // BUG-0047: smaller only with large text on a narrow phone; 1.125rem bold otherwise.
      if (!large) await expect(slip).toHaveCSS('font-size', '18px');
      await expect(slip).toHaveCSS('font-weight', '700');
    }
    await expectWholeWords(page, `${what} chain`, '.fb-chain');
    await expectPicturesBig(page, `${what} bar`, '.fb-why .fb-hundred');
    const b = (await bar.boundingBox())!;
    expect(Math.abs(b.width - b.height), `${what}: the bar is square`).toBeLessThanOrEqual(1);
  } else if (q.kind === 'equiv' || q.kind === 'simplify') {
    // ENH-0048: both pictures of the same amount, the finer one with its cut lines, and the
    // equation line; 12/16 for 6/8 also gets "you can still divide by".
    const pics = why.locator('[data-testid="fb-cut-pic"] svg');
    await expect(pics).toHaveCount(2);
    const k = q.kind === 'equiv' ? q.k! : gcd(q.n, q.d);
    const coarse = q.kind === 'equiv' ? q.d : q.d / k;
    await expect(why.getByTestId('fb-cut-line')).toHaveCount(coarse * (k - 1));
    await expect(why.getByTestId('fb-equation')).toBeVisible();
    await expect(why.getByTestId('fb-why-line').first()).toBeVisible();
    if (q.kind === 'simplify') await expect(why.locator('[data-line="still"]')).toBeVisible();
    const [a, b] = [(await pics.nth(0).boundingBox())!, (await pics.nth(1).boundingBox())!];
    expect(Math.abs(a.width - b.width), `${what}: pictures the same size`).toBeLessThanOrEqual(1);
    if (q.shape === 'bar') {
      expect(Math.abs(a.x - b.x), `${what}: bars start together`).toBeLessThanOrEqual(1);
    }
    await expectWholeWords(page, `${what} equation`, '.fb-equation');
  } else {
    await expect(why.getByTestId('fb-bar-row')).toHaveCount(2);
    // Two bars of the same length.
    const bars = why.locator('[data-testid="fb-bar-row"] svg');
    const [a, b] = [(await bars.nth(0).boundingBox())!, (await bars.nth(1).boundingBox())!];
    expect(Math.abs(a.width - b.width), `${what}: bar lengths`).toBeLessThanOrEqual(1);
    expect(Math.abs(a.x - b.x), `${what}: bars start together`).toBeLessThanOrEqual(1);
  }
  await expect(page.getByTestId('game-mascot')).toContainText(t.otto);

  await expectButtonsFit(page, `${what} after`, '.fb-option', width);
  await expectButtonsFit(page, `${what} got it`, '.fb-next', width);
  await expectWholeWords(page, `${what} options after`, '.fb-option');
  await expectWholeWords(page, `${what} feedback`, '.fb-feedback');
  await expectWholeWords(page, `${what} explanation`, '.fb-why');
  await expectWholeWords(page, `${what} got it`, '.fb-next');
  await expectInside(page, what, '.fb-why', width);
  await expectPicturesBig(page, `${what} explanation`, '.fb-why .fb-pizza');
}

/**
 * Finishes the pinned round on screen and checks the result buttons. On level 7 (ENH-0049) one
 * hard round goes in through the API first and every answer on screen is wrong, so the result
 * says "Let's practise percent a bit more ... level 6" (the level-6 name, whole words).
 */
async function checkResult(page: Page, lang: Lang, width: number, level: number) {
  const t = TEXT[lang];
  const down = level === 7;
  if (down) {
    const answers = makeRound(7, seededRng(99)).map((q) =>
      toAnswer(
        q,
        q.options.find((o) => !isRightChoice(q, o))!,
      ),
    );
    const res = await postJson(page.request, '/api/apps/fraction-bakery/results', { answers });
    expect(res.status()).toBe(200);
  }
  for (let i = 0; i < 10; i++) {
    const next = page.locator('.fb-next');
    if (!(await next.isVisible())) {
      const q = await currentQuestion(page);
      const wrong = (await shownOptions(page)).find((o) => !isRightChoice(q, o))!;
      await (down ? option(page, wrong) : page.locator('.fb-option').first()).click();
    }
    await next.click();
    if (await page.getByRole('heading', { level: 2 }).isVisible()) break;
  }
  await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
  if (down) {
    const line = page.getByTestId('fb-level-line');
    await expect(line).toContainText(t.level6);
    await expect(line).toContainText('6');
    await expectWholeWords(page, `${lang} ${width} level down`, '.fb-result__level');
    await expectWholeWords(page, `${lang} ${width} goal`, '.fb-result__goal');
  }
  await expect(page.getByRole('button', { name: t.again })).toBeVisible();
  await expectButtonsFit(page, `${lang} ${width} result`, '.fb-actions .fb-button', width);
  await expectWholeWords(page, `${lang} ${width} result`, '.fb-actions .fb-button');
}

const VIEWPORTS = [
  { width: 320, height: 640, large: true, project: 'mobile-chromium' },
  { width: 820, height: 1180, large: false, project: 'tablet-chromium' },
  { width: 1280, height: 800, large: false, project: 'desktop-chromium' },
] as const;

for (const vp of VIEWPORTS) {
  test.describe(`fraction bakery fixed rounds at ${vp.width} px${vp.large ? ' / 200% text' : ''}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      ...(vp.width < 1000 ? { hasTouch: true, isMobile: true } : {}),
    });
    test.setTimeout(240_000);

    for (const lang of LANGS) {
      test(`${lang}: every kind x shape x level fits, whole words, ${vp.large ? 'no sideways scroll' : 'answers 2 x 2'}`, async ({
        page,
        pageErrors,
      }, testInfo) => {
        test.skip(testInfo.project.name !== vp.project, `runs once, in ${vp.project}`);
        await newKid(page, `fb${vp.width}${lang}`, lang);
        let level = 1;
        for (const c of CASES) {
          if (c.level !== level) {
            await levelUpTo(page, level, c.level);
            level = c.level;
          }
          await checkCase(page, lang, c, vp.width, vp.large);
        }
        await checkResult(page, lang, vp.width, level);
        expect(pageErrors).toEqual([]);
      });
    }
  });
}

test.describe('fraction bakery: every plural decimal slip at 320 px / 200% text (BUG-0047)', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test.setTimeout(240_000);

  for (const lang of LANGS) {
    test(`${lang}: the slip line keeps whole words`, async ({ page, pageErrors }, testInfo) => {
      test.skip(testInfo.project.name !== 'mobile-chromium', 'runs once, in mobile-chromium');
      expect(SLIP_CASES.length).toBeGreaterThan(0);
      await newKid(page, `fbslip${lang}`, lang);
      await levelUpTo(page, 1, 7);
      for (const c of SLIP_CASES) await checkCase(page, lang, c, 320, true);
      expect(pageErrors).toEqual([]);
    });
  }
});

// BUG-0022, BUG-0030: "Got it" in the page flow after the explanation, at 320/200 and 375 x 667.
describeGotIt({ id: 'fraction-bakery', p: 'fb', picture: '.fb-question' });
