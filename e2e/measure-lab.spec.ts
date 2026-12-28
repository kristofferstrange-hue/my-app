import { explain } from '../src/apps/measure-lab/logic/explain';
import {
  answerAmount,
  answerOf,
  choiceKey,
  isRightChoice,
  KINDS,
  makeRound,
  questionKey,
  seededRng,
  slipOf,
  type AskedQuestion,
  type Choice,
  type Kind,
  type Question,
} from '../src/apps/measure-lab/logic/generate';
import {
  factorOf,
  isDecimal,
  isMixed,
  isUnit,
  mixedParts,
  type Amount,
  type Unit,
} from '../src/apps/measure-lab/logic/units';
import { scoreRound } from '../src/shared/game/scoring';
import { test, expect, type Page } from './fixtures';
import { errorCode, postJson } from './helpers/api';
import { loginViaApi, logout } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';
import { describeGotIt } from './helpers/got-it';
import { expectButtonsFit } from './helpers/layout';
import { signInAsAdmin } from './helpers/seed';
import { expectWholeWords } from './helpers/words';

/**
 * "Measuring lab" (ENH-0058): a new kid sees the "Measuring lab" card with "New!" and its icon,
 * opens the game on level 1 and plays a round of 10. A wrong answer draws the unit staircase
 * with the from and to steps lit and the worked line. Mid-round "Back to menu" asks first
 * (ENH-0053). Forged results get 400 VALIDATION and store nothing. Plays rounds (writes
 * progress), so it skips on production.
 *
 * Retro sprint 04 + 06: fixed-seed rounds (page clock pinned, the app seeds its round with
 * Date.now()) at 320 px with 200% text, in en, nb and fr, for EVERY question kind x level AND
 * every string variant: every unit word in the prompt, a decimal answer and question, a mixed
 * "h min" / "min s" answer and question, all three compare answers, every explanation line
 * (steps down/up in the singular and plural, every time line) and every named slip message.
 * The seeds are picked here, from the game's own generator, so the list of variants can never
 * fall behind the game. At 820 and 1280 px with 100% text the answers sit 2 x 2. Each viewport
 * runs in one project only (320 on mobile, 820 on tablet, 1280 on desktop).
 *
 * ENH-0060: the sum ("11 cm = ? mm") is big at normal text, and the longest sum for every pair of
 * units on every level still fits at 320 px with 200% text.
 */

test.skip(isProductionTarget(), 'plays rounds (writes progress)');

type Lang = 'en' | 'nb' | 'fr';
const LANGS: readonly Lang[] = ['en', 'nb', 'fr'];
const NNBSP = '\u202f';

const TEXT = {
  en: {
    card: /^Measuring lab/,
    description: 'Convert and compare metres, grams, litres and minutes.',
    options: 'Choose the answer',
    progress: (n: number) => `Question ${n} of 10`,
    right: 'Right!',
    wrong: 'Not quite.',
    why: "Let's look at the units",
    otto: "Let's walk down the staircase together!",
    ottoTime: "Let's climb the time ladder together!",
    gotIt: 'Got it',
    next: 'Next',
    finish: 'See my result',
    result: (n: number) => `You got ${n} of 10`,
    again: 'Play again',
    home: 'Back to the start page',
    back: 'Back to menu',
    leave: 'Leave this round?',
    stay: 'Keep playing',
  },
  nb: {
    card: /^Målelaben/,
    description: 'Gjør om og sammenlign meter, gram, liter og minutter.',
    options: 'Velg svaret',
    progress: (n: number) => `Oppgave ${n} av 10`,
    right: 'Riktig!',
    wrong: 'Ikke helt.',
    why: 'La oss se på enhetene',
    otto: 'La oss gå ned trappa sammen!',
    ottoTime: 'La oss klatre i tidsstigen sammen!',
    gotIt: 'Skjønner!',
    next: 'Neste',
    finish: 'Se resultatet',
    result: (n: number) => `Du fikk ${n} av 10`,
    again: 'Spill igjen',
    home: 'Tilbake til startsiden',
    back: 'Tilbake til menyen',
    leave: 'Vil du avslutte runden?',
    stay: 'Spill videre',
  },
  fr: {
    card: /^Le labo des mesures/,
    description: 'Convertis et compare des mètres, des grammes, des litres et des minutes.',
    options: 'Choisis la réponse',
    progress: (n: number) => `Question ${n} sur 10`,
    right: `C’est juste${NNBSP}!`,
    wrong: 'Pas tout à fait.',
    why: 'Regardons les unités',
    otto: `Descendons l’escalier ensemble${NNBSP}!`,
    ottoTime: `Grimpons ensemble sur l’échelle du temps${NNBSP}!`,
    gotIt: 'J’ai compris',
    next: 'Suivant',
    finish: 'Voir mon résultat',
    result: (n: number) => `Tu as ${n} sur 10`,
    again: 'Rejouer',
    home: 'Retour à l’accueil',
    back: 'Retour au menu',
    leave: `Quitter cette manche${NNBSP}?`,
    stay: 'Continuer à jouer',
  },
} as const;

type BrowserDoc = {
  document: { documentElement: { style: { fontSize: string } } };
};

/** "convert:3000:m:cm" or "compare:800:kg:750:g" -> the question parameters. */
function parseQuestion(key: string): Question {
  const [kind, base, unit, x, y] = key.split(':');
  expect(KINDS).toContain(kind);
  expect(isUnit(unit)).toBe(true);
  const q = { base: Number(base), unit: unit as Unit };
  if (kind === 'compare') return { kind, q, b: { base: Number(x), unit: y as Unit } };
  return { kind: kind as Kind, q, to: x as Unit };
}

async function currentQuestion(page: Page): Promise<Question> {
  return parseQuestion((await page.getByTestId('ml-question').getAttribute('data-question'))!);
}

/** The options on screen as choices (from `data-value`). */
async function shownOptions(page: Page): Promise<Choice[]> {
  const values = await page
    .locator('.ml-option')
    .evaluateAll((els) =>
      els.map((el) => (el as unknown as { dataset: { value: string } }).dataset.value),
    );
  return values.map((v) => (/^\d+$/.test(v) ? Number(v) : (v as Choice)));
}

const option = (page: Page, c: Choice) => page.locator(`.ml-option[data-value="${choiceKey(c)}"]`);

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
  q: q.q,
  ...(q.to === undefined ? {} : { to: q.to }),
  ...(q.b === undefined ? {} : { b: q.b }),
  chosen,
  ms,
});

/** Perfect rounds through the API (scored as usual) until the kid is on `target`. */
async function levelUpTo(page: Page, target: number, from = 1) {
  let level = from;
  for (let i = 0; i < 10 && level < target; i++) {
    const answers = makeRound(level, seededRng(3000 + i)).map((q) =>
      toAnswer(
        q,
        q.options.find((o) => isRightChoice(q, o))!,
      ),
    );
    const res = await postJson(page.request, '/api/apps/measure-lab/results', { answers });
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
  const level2 = makeRound(2, seededRng(7)).map((q) => toAnswer(q, q.options[0]!));
  const forged = [
    nine, // 9 answers
    [...good, last], // 11 answers
    [...nine, good[0]], // a question twice
    [...nine, { ...last, q: { base: 3000, unit: 'yd' } }], // unknown unit
    [...nine, { kind: 'convert', q: { base: 2000, unit: 'kg' }, to: 'ml', chosen: 2000, ms: 2000 }],
    [...nine, { ...last, q: { base: 1.5, unit: 'm' } }], // a float
    [
      ...nine,
      {
        kind: 'convert',
        q: { base: 99_000_000, unit: 'km' },
        to: 'm',
        chosen: 99_000_000,
        ms: 2000,
      },
    ],
    [...nine, level2[0]], // a level-2 question in a level-1 round
    [...nine, { ...last, chosen: 'left' }], // a side on a convert question
  ];
  for (const answers of forged) {
    const res = await postJson(page.request, '/api/apps/measure-lab/results', {
      answers,
      xp: 1000,
      correct: 10,
    });
    expect(res.status(), JSON.stringify(answers.at(-1))).toBe(400);
    expect(await errorCode(res)).toBe('VALIDATION');
  }
}

test.describe('measuring lab (ENH-0058)', () => {
  test.setTimeout(90_000);

  test('a new kid: card with "New!", level 1, a round with a wrong answer, back-to-menu asks', async ({
    page,
    pageErrors,
  }) => {
    const t = TEXT.en;
    await newKid(page, 'ml', 'en');

    await postForgedResults(page);
    const progress = await (await page.request.get('/api/apps/measure-lab/progress')).json();
    expect(progress).toMatchObject({ progress: { xp: 0, level: 1, data: { rounds: 0 } } });

    await page.goto('/');
    const card = page.getByRole('link', { name: t.card });
    await expect(card).toContainText('New!');
    await expect(card).toContainText(t.description);
    await expect(card.locator('img')).toHaveCount(1);
    await card.click();
    await expect(page).toHaveURL(/\/apps\/measure-lab$/);
    await expect(page.getByText('Level 1', { exact: true })).toBeVisible();

    const options = page.getByRole('group', { name: t.options }).getByRole('button');
    const status = page.getByRole('status');
    const played: { right: boolean; ms: number }[] = [];
    for (let i = 0; i < 10; i++) {
      await expect(page.getByTestId('ml-progress')).toHaveText(t.progress(i + 1));
      await expect(options).toHaveCount(4);
      const q = await currentQuestion(page);
      expect(q.kind).toBe('convert');
      expect(['m', 'cm', 'mm']).toContain(q.q.unit);
      const shown = await shownOptions(page);
      expect(shown.filter((o) => isRightChoice(q, o))).toHaveLength(1);
      // A real think: answers under 300 ms earn no XP.
      await page.waitForTimeout(350);
      if (i === 0) {
        await option(
          page,
          shown.find((o) => !isRightChoice(q, o))!,
        ).click();
        await expect(page.getByTestId('ml-feedback')).toContainText(t.wrong);
        const why = status.getByTestId('ml-why');
        await expect(why).toContainText(t.why);
        // The staircase: km .. mm, with the from and to steps lit and tagged.
        await expect(why.getByTestId('ml-step')).toHaveCount(7);
        await expect(why.locator(`[data-lit="from"][data-unit="${q.q.unit}"]`)).toContainText(
          'from',
        );
        await expect(why.locator(`[data-lit="to"][data-unit="${q.to}"]`)).toContainText('to');
        await expect(why.locator('[data-line="equals"]')).toBeVisible();
        await expect(status.getByTestId('game-mascot')).toContainText(t.otto);
        await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'help');

        // ENH-0053: one answer given, so "Back to menu" asks first; "Keep playing" stays.
        await page.getByRole('button', { name: t.back, exact: true }).click();
        const dialog = page.getByRole('dialog', { name: t.leave });
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: t.stay }).click();
        await expect(dialog).toBeHidden();
        await expect(page).toHaveURL(/\/apps\/measure-lab$/);

        await page.getByRole('button', { name: t.gotIt }).click();
        played.push({ right: false, ms: 2000 });
      } else {
        await option(
          page,
          shown.find((o) => isRightChoice(q, o))!,
        ).click();
        await expect(page.getByTestId('ml-feedback')).toContainText(t.right);
        await expect(status.getByTestId('ml-why')).toHaveCount(0);
        await page.getByRole('button', { name: i < 9 ? t.next : t.finish }).click();
        played.push({ right: true, ms: 2000 });
      }
    }
    await expect(page.getByRole('heading', { level: 2, name: t.result(9) })).toBeVisible();
    await expect(page.getByTestId('ml-xp')).toContainText(`+${scoreRound(played).xp} XP`);
    await expect(page.getByTestId('game-stars')).toBeVisible();
    await page.getByRole('button', { name: t.home }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: t.card })).not.toContainText('New!');
    expect(pageErrors).toEqual([]);
  });
});

// ---- fixed-seed layout suite (retro sprint 04 + 06) ----

/** Seeds start here (a real date, so nothing in the app sees 1970). */
const SEED_BASE = Date.UTC(2026, 11, 17);
/** How many seeds the suite looks at per level to find every variant. */
const SEED_WINDOW = 1500;

/**
 * The string variants one question shows: its kind, the unit word in the prompt, decimal and
 * mixed amounts, the compare answer and, after the wrong pick `wrong`, every explanation line
 * (with its plural form) and the named slip.
 */
function variantsOf(q: Question, wrong: Choice): string[] {
  const tags = [`kind:${q.kind}`];
  if (q.kind === 'compare') {
    tags.push(`side:${answerOf(q)}`, `pair:${[q.q.unit, q.b!.unit].sort().join('-')}`);
  } else {
    tags.push(`to:${q.to}`, `from:${q.q.unit}`);
    if (isDecimal(answerAmount(q))) tags.push('decimal-answer');
    if (isDecimal(q.q)) tags.push('decimal-question');
    if (isMixed(q.to!)) tags.push('mixed-answer');
    if (isMixed(q.q.unit)) tags.push('mixed-question');
  }
  for (const line of explain(q, wrong).lines) {
    tags.push(
      `line:${line.key}${line.count === undefined ? '' : line.count === 1 ? '.one' : '.other'}`,
    );
  }
  return tags;
}

/** The wrong options of `q`, the named slips first. */
const wrongOptions = (q: AskedQuestion): Choice[] => {
  const wrong = q.options.filter((o) => !isRightChoice(q, o));
  return [...wrong.filter((o) => slipOf(q, o)), ...wrong.filter((o) => !slipOf(q, o))];
};

interface Visit {
  seed: number;
  /** Per question index: the wrong pick to make, or null to answer right and move on. */
  picks: (Choice | null)[];
}

/**
 * Seeds (from SEED_BASE) whose rounds together show every variant `level` has in the window,
 * each with the wrong pick per question that shows the most new variants. Greedy and
 * deterministic: the same visits on every run.
 */
function visitsFor(level: number): { visits: Visit[]; all: Set<string> } {
  const rounds = Array.from({ length: SEED_WINDOW }, (_, i) => ({
    seed: SEED_BASE + i,
    round: makeRound(level, seededRng(SEED_BASE + i)),
  }));
  const all = new Set<string>();
  for (const { round } of rounds)
    for (const q of round)
      for (const w of wrongOptions(q)) variantsOf(q, w).forEach((v) => all.add(v));
  const covered = new Set<string>();
  const visits: Visit[] = [];
  for (const { seed, round } of rounds) {
    if (covered.size === all.size) break;
    const picks: (Choice | null)[] = round.map((q) => {
      let best: Choice | null = null;
      let gain = 0;
      for (const w of wrongOptions(q)) {
        const fresh = variantsOf(q, w).filter((v) => !covered.has(v)).length;
        if (fresh > gain) [best, gain] = [w, fresh];
      }
      if (best !== null) variantsOf(q, best).forEach((v) => covered.add(v));
      return best;
    });
    if (picks.some((p) => p !== null)) visits.push({ seed, picks });
  }
  return { visits, all };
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

type Box = { x: number; y: number; width: number; height: number };

/** The answers sit in 2 columns and 2 rows (2 + 1 for the 3 compare answers). */
async function expectTwoByTwo(page: Page, what: string) {
  const boxes: Box[] = [];
  const options = page.locator('.ml-option');
  for (let i = 0; i < (await options.count()); i++)
    boxes.push((await options.nth(i).boundingBox())!);
  expect(new Set(boxes.map((b) => Math.round(b.x))).size, `${what}: answer columns`).toBe(2);
  expect(new Set(boxes.map((b) => Math.round(b.y))).size, `${what}: answer rows`).toBe(2);
}

/** ENH-0060: each side of the sum is on one line, inside the card's text area. */
async function expectSumFits(page: Page, what: string) {
  const parts = page.locator('.ml-equation .ml-nowrap');
  await expect(parts).toHaveCount(2);
  const card = (await page.locator('.ml-question').boundingBox())!;
  for (let i = 0; i < 2; i++) {
    // One box per text node, so count the different lines they sit on.
    const lines = await parts.nth(i).evaluate((el) => {
      const rects = (
        el as unknown as { getClientRects(): ArrayLike<{ bottom: number }> }
      ).getClientRects();
      return new Set(Array.from(rects, (r) => Math.round(r.bottom))).size;
    });
    expect(lines, `${what}: side ${i + 1} of the sum on one line`).toBe(1);
    const b = (await parts.nth(i).boundingBox())!;
    expect(b.x, `${what}: side ${i + 1} of the sum, left`).toBeGreaterThanOrEqual(card.x - 0.5);
    expect(b.x + b.width, `${what}: side ${i + 1} of the sum, right`).toBeLessThanOrEqual(
      card.x + card.width + 0.5,
    );
  }
}

/** Checks the question and its answers before a pick. */
async function checkQuestion(page: Page, what: string, q: AskedQuestion, width: number) {
  await expect(page.getByTestId('ml-question')).toHaveAttribute('data-question', questionKey(q));
  await expect(page.locator('.ml-option')).toHaveCount(q.kind === 'compare' ? 3 : 4);
  await expectButtonsFit(page, `${what} before`, '.ml-option', width);
  await expectWholeWords(page, `${what} question`, '.ml-question');
  if (q.kind !== 'compare') await expectSumFits(page, what);
  await expectWholeWords(page, `${what} options`, '.ml-option');
}

/** Picks `wrong` and checks the feedback, the explanation and Got it. */
async function checkWrong(
  page: Page,
  lang: Lang,
  what: string,
  q: AskedQuestion,
  wrong: Choice,
  width: number,
) {
  const t = TEXT[lang];
  await option(page, wrong).click();
  const why = page.getByTestId('ml-why');
  await expect(why).toBeVisible();
  await expect(page.getByTestId('ml-feedback')).toContainText(t.wrong);
  const expected = explain(q, wrong);
  await expect(why.getByTestId('ml-why-line')).toHaveCount(expected.lines.length);
  const shownLines = await why
    .getByTestId('ml-why-line')
    .evaluateAll((els) =>
      els.map((el) => (el as unknown as { dataset: { line: string } }).dataset.line),
    );
  expect(shownLines, `${what}: explanation lines`).toEqual(expected.lines.map((l) => l.key));
  await expect(
    why.getByTestId(expected.type === 'stairs' ? 'ml-stairs' : 'ml-ladder'),
  ).toBeVisible();
  await expect(why.locator('[data-lit="from"]').first()).toBeVisible();
  await expect(why.locator('[data-lit="to"]').first()).toBeVisible();
  await expect(page.getByTestId('game-mascot')).toContainText(
    q.kind === 'time' ? t.ottoTime : t.otto,
  );
  await expect(page.locator('.ml-next')).toHaveText(t.gotIt);

  await expectButtonsFit(page, `${what} after`, '.ml-option', width);
  await expectButtonsFit(page, `${what} got it`, '.ml-next', width);
  await expectWholeWords(page, `${what} options after`, '.ml-option');
  await expectWholeWords(page, `${what} feedback`, '.ml-feedback');
  await expectWholeWords(page, `${what} explanation`, '.ml-why');
  await expectWholeWords(page, `${what} got it`, '.ml-next');
  await expectInside(page, what, '.ml-why', width);
}

/** Finishes the round on screen (any answers) and checks the result buttons. */
async function checkResult(page: Page, lang: Lang, width: number) {
  const t = TEXT[lang];
  for (let i = 0; i < 10; i++) {
    // After "See my result" the game shows "Saving…" for a moment: wait for either screen.
    const heading = page.getByRole('heading', { level: 2 });
    await expect(heading.or(page.locator('.ml-option').first())).toBeVisible();
    if (await heading.isVisible()) break;
    const next = page.locator('.ml-next');
    if (!(await next.isVisible())) await page.locator('.ml-option').first().click();
    await next.click();
    if (await page.getByRole('heading', { level: 2 }).isVisible()) break;
  }
  await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
  await expect(page.getByRole('button', { name: t.again })).toBeVisible();
  await expectButtonsFit(page, `${lang} ${width} result`, '.ml-actions .ml-button', width);
  await expectWholeWords(page, `${lang} ${width} result`, '.ml-actions .ml-button');
}

async function largeText(page: Page) {
  await page.evaluate(() => {
    (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
  });
}

test.describe('measuring lab: every kind x level x string variant at 320 px / 200% text', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test.setTimeout(300_000);

  for (const lang of LANGS) {
    for (let level = 1; level <= 5; level++) {
      test(`${lang} level ${level}: fits, whole words, no sideways scroll`, async ({
        page,
        pageErrors,
      }, testInfo) => {
        test.skip(testInfo.project.name !== 'mobile-chromium', 'runs once, in mobile-chromium');
        const t = TEXT[lang];
        const { visits, all } = visitsFor(level);
        const seen = new Set<string>();
        await newKid(page, `ml320${lang}${level}`, lang);
        await levelUpTo(page, level);
        for (const [v, visit] of visits.entries()) {
          await page.clock.setFixedTime(visit.seed);
          await page.goto('/apps/measure-lab');
          await expect(page.getByText(t.progress(1))).toBeVisible();
          await largeText(page);
          const round = makeRound(level, seededRng(visit.seed));
          const lastPick = visit.picks.reduce<number>((at, p, i) => (p === null ? at : i), -1);
          for (const [i, q] of round.entries()) {
            const what = `${lang} 320/200 L${level} seed ${visit.seed} q${i + 1}`;
            const wrong = visit.picks[i];
            if (wrong === null || wrong === undefined) {
              await option(
                page,
                round[i]!.options.find((o) => isRightChoice(q, o))!,
              ).click();
              await page.locator('.ml-next').click();
              continue;
            }
            await checkQuestion(page, what, q, 320);
            await checkWrong(page, lang, what, q, wrong, 320);
            variantsOf(q, wrong).forEach((x) => seen.add(x));
            // The last visit of level 1 plays on to the result screen.
            if (i === lastPick && !(level === 1 && v === visits.length - 1)) break;
            await page.locator('.ml-next').click();
          }
          if (level === 1 && v === visits.length - 1) await checkResult(page, lang, 320);
        }
        expect([...seen].sort(), 'every variant of the level was shown').toEqual([...all].sort());
        expect(pageErrors).toEqual([]);
      });
    }
  }
});

/** About how long an amount is on screen ("5 h 45 min", "12,5 km"); only used to compare. */
function lengthOf(a: Amount): number {
  if (isMixed(a.unit)) return mixedParts(a).join('').length + (a.unit === 'hmin' ? 8 : 9);
  return `${a.base / factorOf(a.unit)} ${a.unit}`.length;
}

/** Per pair of units: the first question of a pinned round on `level` with the longest sum. */
function longestSums(level: number): { seed: number; q: AskedQuestion }[] {
  const best = new Map<string, { seed: number; q: AskedQuestion }>();
  for (let seed = SEED_BASE; seed < SEED_BASE + SEED_WINDOW; seed++) {
    const q = makeRound(level, seededRng(seed))[0]!;
    if (q.kind === 'compare') continue;
    const pair = `${q.q.unit}-${q.to}`;
    const old = best.get(pair);
    if (!old || lengthOf(q.q) > lengthOf(old.q.q)) best.set(pair, { seed, q });
  }
  return [...best.values()];
}

test.describe('measuring lab: the sum is big (ENH-0060)', () => {
  test.setTimeout(300_000);

  test('normal text: 36 px, at least 24 px on a 320 px phone, other lines unchanged', async ({
    page,
  }, testInfo) => {
    await newKid(page, 'mlsum', 'en');
    await page.clock.setFixedTime(SEED_BASE);
    await page.goto('/apps/measure-lab');
    const sum = page.getByTestId('ml-equation');
    const prompt = page.locator('.ml-question__prompt');
    await expect(sum).toHaveCSS('font-size', '36px');
    await expect(prompt).toHaveCSS('font-size', '18px');
    if (testInfo.project.name !== 'mobile-chromium') return;
    await page.setViewportSize({ width: 320, height: 640 });
    const size = await sum.evaluate((el) =>
      parseFloat(
        (
          globalThis as unknown as { getComputedStyle(e: unknown): { fontSize: string } }
        ).getComputedStyle(el).fontSize,
      ),
    );
    expect(size).toBeGreaterThanOrEqual(24);
    await expect(prompt).toHaveCSS('font-size', '18px');
    await expectSumFits(page, 'en 320/100%');
  });

  for (const lang of LANGS) {
    test(`${lang}: the longest sums fit at 320 px / 200% text`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'mobile-chromium', 'runs once, in mobile-chromium');
      await page.setViewportSize({ width: 320, height: 640 });
      await newKid(page, `mlsum${lang}`, lang);
      let mixed = 0;
      for (let level = 1; level <= 5; level++) {
        const sums = longestSums(level);
        if (level > 1) await levelUpTo(page, level, level - 1);
        for (const { seed, q } of sums) {
          if (isMixed(q.to!) || isMixed(q.q.unit)) mixed++;
          await page.clock.setFixedTime(seed);
          await page.goto('/apps/measure-lab');
          await expect(page.getByTestId('ml-question')).toBeVisible();
          await largeText(page);
          await checkQuestion(page, `${lang} 320/200 L${level} ${questionKey(q)}`, q, 320);
        }
      }
      expect(mixed, 'sums with "h min" or "min s"').toBeGreaterThan(0);
    });
  }
});

const WIDE = [
  { width: 820, height: 1180, project: 'tablet-chromium' },
  { width: 1280, height: 800, project: 'desktop-chromium' },
] as const;

for (const vp of WIDE) {
  test.describe(`measuring lab at ${vp.width} px / 100% text: answers 2 x 2`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      ...(vp.width < 1000 ? { hasTouch: true, isMobile: true } : {}),
    });
    test.setTimeout(180_000);

    for (const lang of LANGS) {
      test(`${lang}: every level fits, answers 2 x 2`, async ({ page, pageErrors }, testInfo) => {
        test.skip(testInfo.project.name !== vp.project, `runs once, in ${vp.project}`);
        await newKid(page, `ml${vp.width}${lang}`, lang);
        for (let level = 1; level <= 5; level++) {
          if (level > 1) await levelUpTo(page, level);
          const { visits } = visitsFor(level);
          const seed = visits[0]!.seed;
          const q = makeRound(level, seededRng(seed))[0]!;
          const what = `${lang} ${vp.width} L${level}`;
          await page.clock.setFixedTime(seed);
          await page.goto('/apps/measure-lab');
          await checkQuestion(page, what, q, vp.width);
          await expectTwoByTwo(page, what);
          await checkWrong(page, lang, what, q, wrongOptions(q)[0]!, vp.width);
          await expectTwoByTwo(page, `${what} after`);
        }
        expect(pageErrors).toEqual([]);
      });
    }
  });
}

// BUG-0022, BUG-0030: "Got it" in the page flow after the explanation, at 320/200 and 375 x 667.
describeGotIt({ id: 'measure-lab', p: 'ml', picture: '.ml-question' });
