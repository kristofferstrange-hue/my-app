import {
  gapsFor,
  KINDS,
  makeRound,
  nextOf,
  patternKey,
  seededRng,
  shape2Count,
  type Kind,
  type Pattern,
  type Question,
} from '../src/apps/pattern-hunt/logic/patterns';
import { scoreRound } from '../src/shared/game/scoring';
import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { errorCode, postJson } from './helpers/api';
import { loginViaApi, logout, requireCredentials } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';
import { expectWholeWords } from './helpers/words';

/**
 * "Pattern hunt" (ENH-0046): a new kid sees the "Pattern hunt" card with "New!" and its icon,
 * opens the game on level 1 and plays a round of 10 ("4, 7, 10, 13, 16, ?" or shapes, 4
 * buttons). A wrong number answer shows the jumps, the rule and the equation (en); a wrong
 * shape answer shows the repeating block boxed (nb). On a 320 px phone with 200% text the
 * terms wrap without overlap and the buttons stay reachable. Forged results get 400 VALIDATION
 * and store nothing. Plays rounds (writes progress), so it skips on production.
 *
 * The questions are random: the spec reads each one from `data-question` ("add:4:3") and works
 * out the answer with the game's own `nextOf`. The large-text regression tests (BUG-0027,
 * BUG-0028) pin the round instead: the app seeds a round with `Date.now()`, so the spec fixes the
 * page clock to a seed whose first question is the kind under test.
 */

test.skip(isProductionTarget(), 'plays rounds (writes progress)');

const TEXT = {
  en: {
    card: /^Pattern hunt/,
    question: 'What comes next?',
    options: 'Choose the answer',
    sequence: 'The pattern',
    next: 'what comes next',
    progress: (n: number) => `Question ${n} of 10`,
    right: 'Right!',
    wrong: 'Not quite. The right answer is',
    why: 'How to think',
    gotIt: 'Got it',
    nextButton: 'Next',
    finish: 'See my result',
    result: (n: number) => `You got ${n} of 10`,
    home: 'Back to the start page',
    jumps: 'Look at the jumps between the numbers!',
    repeat: 'Look for the part that repeats!',
    repeats: (n: number) => `The pattern repeats every ${n} shapes.`,
  },
  nb: {
    card: /^Mønsterjakt/,
    question: 'Hva kommer etterpå?',
    options: 'Velg svaret',
    sequence: 'Mønsteret',
    next: 'hva som kommer etterpå',
    progress: (n: number) => `Oppgave ${n} av 10`,
    right: 'Riktig!',
    wrong: 'Ikke helt. Riktig svar er',
    why: 'Slik kan du tenke',
    gotIt: 'Skjønner!',
    nextButton: 'Neste',
    finish: 'Se resultatet',
    result: (n: number) => `Du fikk ${n} av 10`,
    home: 'Tilbake til startsiden',
    jumps: 'Se på hoppene mellom tallene!',
    repeat: 'Se etter biten som gjentar seg!',
    repeats: (n: number) => `Mønsteret gjentar seg etter ${n} figurer.`,
  },
} as const;
type Lang = keyof typeof TEXT;

type BrowserDoc = {
  document: {
    documentElement: { scrollWidth: number; clientWidth: number; style: { fontSize: string } };
  };
};

/** "alt:10:5:2" -> {kind: 'alt', a: 10, b: 5, c: 2}; "add:4:3@2" -> {..., gap: 2} */
function parseQuestion(key: string): Pattern {
  const [params, gap] = key.split('@');
  const [kind, a, b, c] = params!.split(':');
  expect(KINDS).toContain(kind);
  return {
    kind: kind as Pattern['kind'],
    a: Number(a),
    b: Number(b),
    ...(c === undefined ? {} : { c: Number(c) }),
    ...(gap === undefined ? {} : { gap: Number(gap) }),
  };
}

async function currentQuestion(page: Page): Promise<Pattern> {
  return parseQuestion((await page.getByTestId('ph-seq').getAttribute('data-question'))!);
}

const option = (page: Page, value: number) => page.locator(`.ph-option[data-value="${value}"]`);

/** The `data-value` of every answer button (the number, or the shape index). */
async function valuesOf(options: ReturnType<Page['locator']>): Promise<(string | null)[]> {
  const out: (string | null)[] = [];
  for (let i = 0; i < (await options.count()); i++)
    out.push(await options.nth(i).getAttribute('data-value'));
  return out;
}

async function showInNorwegian(page: Page) {
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH' ? route.abort() : route.fallback(),
  );
  await page.getByRole('button', { name: 'Norsk (bokmål)' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'nb');
}

/**
 * Plays a full round. The first question of kind `missOn` ('number' or 'shape') is answered
 * wrong, every other one right. Ends on the result screen and checks the server's XP.
 */
async function playRound(page: Page, lang: Lang, missOn: 'number' | 'shape') {
  const t = TEXT[lang];
  const options = page.getByRole('group', { name: t.options }).getByRole('button');
  const played: { right: boolean; ms: number }[] = [];
  let missed = false;
  for (let i = 0; i < 10; i++) {
    await expect(page.getByText(t.progress(i + 1))).toBeVisible();
    await expect(page.getByText(t.question, { exact: true })).toBeVisible();
    await expect(options).toHaveCount(4);
    const seq = page.getByRole('list', { name: t.sequence });
    await expect(seq.getByRole('listitem')).toHaveCount(6);
    await expect(seq.getByRole('listitem').last()).toHaveText(`${t.next}?`);
    const q = await currentQuestion(page);
    const answer = nextOf(q);
    const values = await valuesOf(options);
    expect(new Set(values).size).toBe(4);
    expect(values).toContain(String(answer));
    // A real think: answers under 300 ms earn no XP.
    await page.waitForTimeout(350);
    const status = page.getByRole('status');
    const isShape = q.kind === 'shape';
    if (!missed && (missOn === 'shape') === isShape) {
      missed = true;
      const wrong = Number(values.find((v) => v !== String(answer)));
      await option(page, wrong).click();
      await expect(page.getByTestId('ph-feedback')).toContainText(t.wrong);
      const why = status.getByTestId('ph-why');
      await expect(why).toContainText(t.why);
      await expect(why.getByTestId('ph-rule')).toBeVisible();
      if (isShape) {
        await expect(why.getByTestId('ph-rule')).toHaveText(t.repeats(q.a));
        await expect(why.getByTestId('ph-block')).toHaveCount(Math.ceil(6 / q.a));
        await expect(status.getByTestId('game-mascot')).toContainText(t.repeat);
      } else {
        await expect(why.getByTestId('ph-jump')).toHaveCount(5);
        await expect(why.getByTestId('ph-eq')).toHaveText(new RegExp(`= ${answer}$`));
        await expect(status.getByTestId('game-mascot')).toContainText(t.jumps);
      }
      await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'help');
      await page.getByRole('button', { name: t.gotIt }).click();
      played.push({ right: false, ms: 2000 });
    } else {
      await option(page, answer).click();
      await expect(page.getByTestId('ph-feedback')).toContainText(t.right);
      await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'cheer');
      await expect(status.getByTestId('ph-why')).toHaveCount(0);
      await page.getByRole('button', { name: i < 9 ? t.nextButton : t.finish }).click();
      played.push({ right: true, ms: 2000 });
    }
  }
  expect(missed).toBe(true);
  await expect(page.getByRole('heading', { level: 2, name: t.result(9) })).toBeVisible();
  await expect(page.getByTestId('ph-xp')).toContainText(`+${scoreRound(played).xp} XP`);
  await expect(page.getByTestId('game-stars')).toBeVisible();
}

/** API login as the admin; waits while setup.spec.ts briefly has no admin. */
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

/** A fresh kid (admin API), signed in on `page`. */
async function newKid(page: Page, prefix: string, language: Lang | 'fr') {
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

/** Forged rounds the server must refuse with 400 VALIDATION, storing nothing. */
async function postForgedResults(page: Page) {
  const good = makeRound(1, seededRng(7)).map(({ kind, a, b, c }) => ({
    kind,
    a,
    b,
    ...(c === undefined ? {} : { c }),
    chosen: 0,
    ms: 2000,
  }));
  const last = good[9]!;
  const forged = [
    good.slice(0, 9), // 9 answers
    [...good, last], // 11 answers
    [...good.slice(0, 9), good[0]], // a question twice
    [...good.slice(0, 9), { ...last, kind: 'add', a: 990, b: 5, chosen: 1000 }], // above 1000
    [...good.slice(0, 9), { ...last, kind: 'sub', a: 20, b: 5, chosen: 0 }], // below 0
    [...good.slice(0, 9), { ...last, kind: 'mul', a: 1, b: 10, chosen: 0 }], // not a factor
    [...good.slice(0, 9), { ...last, kind: 'shape', a: 5, b: 0, chosen: 0 }], // period 5
    [...good.slice(0, 9), { ...last, kind: 'shape', a: 2, b: 9999, chosen: 0 }], // no block
    [...good.slice(0, 9), { ...last, kind: 'shape', a: 2, b: 0, chosen: 4 }], // no 5th shape
    // ENH-0047: shape and colour, and missing terms.
    [...good.slice(0, 9), { ...last, kind: 'shape2', a: 3, b: 3, c: 0, chosen: 0 }], // same periods
    [...good.slice(0, 9), { ...last, kind: 'shape2', a: 2, b: 3, c: shape2Count(2, 3), chosen: 0 }],
    [...good.slice(0, 9), { ...last, kind: 'shape2', a: 2, b: 3, c: 0, chosen: 16 }], // no token 16
    [...good.slice(0, 9), { ...last, kind: 'add', a: 4, b: 3, gap: 4, chosen: 16 }], // gap 4
    [...good.slice(0, 9), { ...last, kind: 'add', a: 4, b: 3, gap: 0, chosen: 4 }], // gap 0
    [...good.slice(0, 9), { ...last, kind: 'fib', a: 2, b: 3, gap: 1, chosen: 3 }], // fib gap 1
    [...good.slice(0, 9), { ...last, kind: 'shape', a: 2, b: 0, gap: 2, chosen: 0 }], // shape gap
  ];
  for (const answers of forged) {
    const res = await postJson(page.request, '/api/apps/pattern-hunt/results', {
      answers,
      xp: 1000,
      correct: 10,
    });
    expect(res.status()).toBe(400);
    expect(await errorCode(res)).toBe('VALIDATION');
  }
}

test.describe('pattern hunt (ENH-0046)', () => {
  test.setTimeout(90_000);

  test('a new kid: card with "New!", level 1, a round in en with a wrong number answer', async ({
    page,
    pageErrors,
  }) => {
    await newKid(page, 'ph', 'en');

    // Forged results are refused and store nothing: the kid is still new, with 0 XP.
    await postForgedResults(page);
    const progress = await (await page.request.get('/api/apps/pattern-hunt/progress')).json();
    expect(progress).toMatchObject({ progress: { xp: 0, level: 1, data: { rounds: 0 } } });

    await page.goto('/');
    const card = page.getByRole('link', { name: TEXT.en.card });
    await expect(card).toContainText('New!');
    await expect(card).toContainText('Find what comes next in the pattern.');
    await expect(card.locator('img')).toHaveCount(1);
    await card.click();
    await expect(page).toHaveURL(/\/apps\/pattern-hunt$/);
    await expect(page.getByText('Level 1', { exact: true })).toBeVisible();
    await playRound(page, 'en', 'number');
    await page.getByRole('button', { name: TEXT.en.home }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: TEXT.en.card })).not.toContainText('New!');
    expect(pageErrors).toEqual([]);
  });

  test('a round in nb with a wrong shape answer: the block is boxed', async ({
    page,
    pageErrors,
  }) => {
    // A fresh kid on level 1 (shapes are asked on levels 1, 2 and 5 only).
    await newKid(page, 'phnb', 'en');
    await page.goto('/');
    await showInNorwegian(page);
    await page.getByRole('link', { name: TEXT.nb.card }).click();
    await expect(page).toHaveURL(/\/apps\/pattern-hunt$/);
    await playRound(page, 'nb', 'shape');
    expect(pageErrors).toEqual([]);
  });
});

test.describe('pattern hunt on a 320 px phone with 200% text', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test.setTimeout(90_000);

  test('terms wrap without overlap, buttons stay big and reachable, no sideways scroll', async ({
    page,
  }) => {
    await newKid(page, 'ph320', 'en');
    await page.goto('/apps/pattern-hunt');
    const options = page.getByRole('group', { name: TEXT.en.options }).getByRole('button');
    await expect(options).toHaveCount(4);
    await page.evaluate(() => {
      (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
    });
    type Box = { x: number; y: number; width: number; height: number };
    const overlaps = (a: Box, b: Box) =>
      a.x < b.x + b.width - 0.5 &&
      b.x < a.x + a.width - 0.5 &&
      a.y < b.y + b.height - 0.5 &&
      b.y < a.y + a.height - 0.5;

    // Find a number question (the first 3 or so can be shapes), answering right until then.
    for (let i = 0; i < 10; i++) {
      const q = await currentQuestion(page);
      if (q.kind !== 'shape') break;
      await option(page, nextOf(q)).click();
      await page.getByRole('button', { name: TEXT.en.nextButton }).click();
    }
    const q = await currentQuestion(page);
    const terms = page.getByTestId('ph-seq').getByRole('listitem');
    const boxes: Box[] = [];
    for (let i = 0; i < (await terms.count()); i++) boxes.push((await terms.nth(i).boundingBox())!);
    expect(boxes).toHaveLength(6);
    for (let i = 0; i < boxes.length; i++) {
      expect(boxes[i]!.x).toBeGreaterThanOrEqual(0);
      expect(boxes[i]!.x + boxes[i]!.width).toBeLessThanOrEqual(320);
      for (let j = i + 1; j < boxes.length; j++) expect(overlaps(boxes[i]!, boxes[j]!)).toBe(false);
    }

    const answer = nextOf(q);
    const values = await valuesOf(options);
    await option(page, Number(values.find((v) => v !== String(answer)))).click();
    await expect(page.getByTestId('ph-why')).toBeVisible();
    await expect(page.getByTestId('ph-eq')).toHaveText(new RegExp(`= ${answer}$`));

    const seq = (await page.getByTestId('ph-seq').boundingBox())!;
    const otto = (await page.getByTestId('game-mascot').boundingBox())!;
    const why = (await page.getByTestId('ph-why').boundingBox())!;
    expect(seq.y + seq.height).toBeLessThanOrEqual(otto.y + 1);
    expect(otto.y + otto.height).toBeLessThanOrEqual(why.y + 1);
    for (let i = 0; i < 4; i++) {
      const b = (await options.nth(i).boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.width).toBeGreaterThanOrEqual(44);
      expect(b.y).toBeGreaterThanOrEqual(why.y + why.height - 1);
    }
    // "Got it" stays reachable.
    const gotIt = page.getByRole('button', { name: TEXT.en.gotIt });
    await gotIt.scrollIntoViewIfNeeded();
    await expect(gotIt).toBeInViewport();
    const { scrollWidth, clientWidth } = await page.evaluate(() => {
      const el = (globalThis as unknown as BrowserDoc).document.documentElement;
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
    });
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    await gotIt.click();
    await expect(page.getByTestId('ph-why')).toHaveCount(0);
  });
});

/**
 * Plays perfect rounds through the API (the server scores them as usual: two good rounds in a
 * row move up a level) until the kid is on `target`.
 */
async function levelUpTo(page: Page, target: number) {
  let level = 1;
  for (let i = 0; i < 20 && level < target; i++) {
    const answers = makeRound(level, seededRng(1000 + i)).map((q) => ({
      kind: q.kind,
      a: q.a,
      b: q.b,
      ...(q.c === undefined ? {} : { c: q.c }),
      ...(q.gap === undefined ? {} : { gap: q.gap }),
      chosen: nextOf(q),
      ms: 2000,
    }));
    const res = await postJson(page.request, '/api/apps/pattern-hunt/results', { answers });
    expect(res.status()).toBe(200);
    level = ((await res.json()) as { progress: { level: number } }).progress.level;
  }
  expect(level).toBe(target);
}

/** Seeds start here (a real date, so nothing in the app sees 1970). */
const SEED_BASE = Date.UTC(2026, 11, 8);

/**
 * The first fixed seed from SEED_BASE whose round on `level` starts with a question that `want`
 * accepts. The search is deterministic, so every run gets the same round.
 */
function seedFor(level: number, want: (q: Question) => boolean): { seed: number; q: Question } {
  for (let seed = SEED_BASE; seed < SEED_BASE + 5000; seed++) {
    const q = makeRound(level, seededRng(seed))[0]!;
    if (want(q)) return { seed, q };
  }
  throw new Error(`no seed for level ${level}`);
}

/**
 * Opens the game with the page clock fixed to `seed` (the app seeds its round with Date.now()),
 * checks the first question is `q` and sets 200% text.
 */
async function openSeeded(page: Page, seed: number, q: Question) {
  await page.clock.setFixedTime(seed);
  await page.goto('/apps/pattern-hunt');
  await expect(page.getByTestId('ph-seq')).toHaveAttribute('data-question', patternKey(q));
  await page.evaluate(() => {
    (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
  });
}

type Box = { x: number; y: number; width: number; height: number };

/**
 * Nothing scrolls sideways, every answer button is big, inside the screen, apart from the others,
 * and its number (and check or cross) fits inside it.
 */
async function expectLargeTextFits(page: Page, label: string, width: number) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const el = (globalThis as unknown as BrowserDoc).document.documentElement;
    return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
  });
  expect(scrollWidth, `${label}: sideways scroll`).toBeLessThanOrEqual(clientWidth);
  const options = page.locator('.ph-option');
  await expect(options).toHaveCount(4);
  const boxes: Box[] = [];
  for (let i = 0; i < 4; i++) {
    const button = options.nth(i);
    const b = (await button.boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.width).toBeGreaterThanOrEqual(44);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(width);
    const spill = await button.evaluate((el) => {
      const e = el as unknown as { scrollWidth: number; clientWidth: number };
      return e.scrollWidth - e.clientWidth;
    });
    expect(spill, `${label}: button ${i + 1} content wider than the button`).toBeLessThanOrEqual(0);
    boxes.push(b);
  }
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 4; j++) {
      const [a, b] = [boxes[i]!, boxes[j]!];
      const apart =
        a.x + a.width <= b.x + 0.5 ||
        b.x + b.width <= a.x + 0.5 ||
        a.y + a.height <= b.y + 0.5 ||
        b.y + b.height <= a.y + 0.5;
      expect(apart, `${label}: buttons ${i + 1} and ${j + 1} overlap`).toBe(true);
    }
  // Number buttons: the number stays whole and inside its button. (Shape buttons have no
  // visible words, only a screen-reader name in a 1 px box.)
  if ((await page.locator('.ph-option .ph-sr-only').count()) === 0)
    await expectWholeWords(page, `${label} buttons`, '.ph-option');
}

/** Every element of "How to think" stays inside the screen. */
async function expectWhyInside(page: Page, label: string, width: number) {
  await expect(page.getByTestId('ph-why')).toBeVisible();
  const right = await page
    .getByTestId('ph-why')
    .locator('*')
    .evaluateAll((els) =>
      Math.max(
        ...els.map(
          (el) =>
            (
              el as unknown as { getBoundingClientRect(): { right: number } }
            ).getBoundingClientRect().right,
        ),
      ),
    );
  expect(right, `${label}: "How to think" sticks out`).toBeLessThanOrEqual(width);
  await expectWholeWords(page, `${label} how to think`, '.ph-why');
}

test.describe('pattern hunt large text, fixed rounds (BUG-0027, BUG-0028)', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test.setTimeout(120_000);

  test('320 px / 200%: a wrong answer on a block of 4 shapes (level 2) does not scroll sideways', async ({
    page,
    pageErrors,
  }) => {
    await newKid(page, 'ph4s', 'en');
    await levelUpTo(page, 2);
    const { seed, q } = seedFor(2, (x) => x.kind === 'shape' && x.a === 4);
    await openSeeded(page, seed, q);
    await expect(page.getByText('Level 2', { exact: true })).toBeVisible();
    await expectLargeTextFits(page, 'shape:4 before', 320);
    await option(page, (nextOf(q) + 1) % 4).click();
    await expect(page.getByTestId('ph-rule')).toHaveText(TEXT.en.repeats(4));
    await expect(page.getByTestId('ph-block')).toHaveCount(2);
    await expectWhyInside(page, 'shape:4', 320);
    await expectLargeTextFits(page, 'shape:4 after', 320);
    expect(pageErrors).toEqual([]);
  });

  for (const width of [320, 375]) {
    test(`${width} px / 200%: 3-digit answers fit their buttons; "x2 then +1" (level 5) does not scroll sideways`, async ({
      page,
      pageErrors,
    }) => {
      await page.setViewportSize({ width, height: 700 });
      await newKid(page, `ph3d${width}`, 'nb');
      await levelUpTo(page, 5);
      const { seed, q } = seedFor(5, (x) => x.kind === 'dbl1' && nextOf(x) >= 100);
      await openSeeded(page, seed, q);
      const answer = nextOf(q);
      expect(Math.min(...q.options)).toBeGreaterThanOrEqual(100);
      await expectLargeTextFits(page, `dbl1 ${width} before`, width);
      await option(
        page,
        q.options.find((v) => v !== answer)!,
      ).click();
      await expect(page.getByTestId('ph-eq')).toHaveText(new RegExp(`= ${answer}$`));
      await expectWhyInside(page, `dbl1 ${width}`, width);
      await expectLargeTextFits(page, `dbl1 ${width} after`, width);
      expect(pageErrors).toEqual([]);
    });
  }
  // BUG-0028 round 2: after a pick the check or cross sits next to a 1- or 2-digit number too, so
  // the two-column grid spilled ("27" ran into "28") on levels 1 to 4.
  const small: { level: number; width: number; lang: Lang }[] = [
    { level: 1, width: 320, lang: 'en' },
    { level: 2, width: 320, lang: 'nb' },
    { level: 3, width: 320, lang: 'en' },
    { level: 4, width: 320, lang: 'nb' },
    { level: 1, width: 375, lang: 'nb' },
  ];
  for (const { level, width, lang } of small) {
    test(`${width} px / 200%: level ${level}, 1- and 2-digit answers fit their buttons after a pick (BUG-0028)`, async ({
      page,
      pageErrors,
    }) => {
      await page.setViewportSize({ width, height: 700 });
      await newKid(page, `ph2d${level}${width}`, lang);
      if (level > 1) await levelUpTo(page, level);
      const { seed, q } = seedFor(
        level,
        (x) => x.kind !== 'shape' && Math.max(...x.options) < 100 && Math.max(...x.options) >= 10,
      );
      await openSeeded(page, seed, q);
      const answer = nextOf(q);
      await expectLargeTextFits(page, `L${level} ${width} before`, width);
      await option(
        page,
        q.options.find((v) => v !== answer)!,
      ).click();
      await expect(page.getByTestId('ph-eq')).toHaveText(new RegExp(`= ${answer}$`));
      await expectWhyInside(page, `L${level} ${width}`, width);
      await expectLargeTextFits(page, `L${level} ${width} after`, width);
      expect(pageErrors).toEqual([]);
    });
  }
});

/**
 * Level 6 "detective" (ENH-0047), fixed rounds at 320 px / 200 % text (working agreement, retro
 * 04): shape-and-colour (`shape2`) and a gap question of EVERY number kind, in en, nb and fr,
 * each answered wrong (explanation) and right. Every screen: no sideways scroll, the button fit
 * check, whole words in the options and the explanation, both rows of the shape explanation
 * inside the screen.
 *
 * TODO(ENH-0053): switch `expectLargeTextFits` to `expectButtonsFit` from `e2e/helpers/layout.ts`
 * once that helper is on main.
 */
const DETECTIVE = {
  en: {
    level: 'Level 6',
    missing: 'What is missing?',
    next: 'What comes next?',
    right: 'Right!',
    gap: 'The jump on both sides of the gap must fit the rule.',
    own: 'Shape and colour each repeat on their own.',
    shapeRow: (n: number) => `The shape repeats every ${n}`,
    colourRow: (n: number) => `The colour repeats every ${n}`,
  },
  nb: {
    level: 'Nivå 6',
    missing: 'Hva mangler?',
    next: 'Hva kommer etterpå?',
    right: 'Riktig!',
    gap: 'Hoppet på begge sider av hullet må passe med regelen.',
    own: 'Formen og fargen gjentar seg hver for seg.',
    shapeRow: (n: number) => `Formen gjentar seg etter ${n}`,
    colourRow: (n: number) => `Fargen gjentar seg etter ${n}`,
  },
  fr: {
    level: 'Niveau 6',
    missing: 'Qu’est-ce qui manque ?',
    next: 'Qu’est-ce qui vient ensuite ?',
    right: 'C’est juste !',
    gap: 'Le saut doit suivre la règle des deux côtés du trou.',
    own: 'La forme et la couleur se répètent chacune à leur rythme.',
    shapeRow: (n: number) => `La forme se répète toutes les ${n} cases`,
    colourRow: (n: number) => `La couleur se répète toutes les ${n} cases`,
  },
} as const;

/** Every number kind of levels 1-5: each is asked as a gap question on level 6. */
const NUMBER_KINDS = KINDS.filter((k) => gapsFor(k).length > 0);

test.describe('pattern hunt detective level 6 (ENH-0047), 320 px / 200%, fixed rounds', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test.setTimeout(240_000);

  for (const lang of ['en', 'nb', 'fr'] as const) {
    const t = DETECTIVE[lang];

    test(`${lang}: shape and colour, wrong then right; tokens named by colour, fill and shape`, async ({
      page,
      pageErrors,
    }) => {
      await newKid(page, `ph6s${lang}`, lang);
      // Level 5 mastered (2 good rounds) moves the kid up to level 6.
      await levelUpTo(page, 6);
      const { seed, q } = seedFor(6, (x) => x.kind === 'shape2');
      await openSeeded(page, seed, q);
      await expect(page.getByText(t.level, { exact: true })).toBeVisible();
      await expect(page.getByText(t.next, { exact: true })).toBeVisible();
      // Colour is never alone: every token has a fill style and a name with colour and shape.
      const tokens = page.getByTestId('ph-seq').locator('svg[data-fill]');
      await expect(tokens).toHaveCount(5);
      for (let i = 0; i < 5; i++) {
        await expect(tokens.nth(i)).toHaveAttribute('role', 'img');
        expect((await tokens.nth(i).getAttribute('aria-label'))!.split(' ').length).toBeGreaterThan(
          2,
        );
      }
      await expectLargeTextFits(page, `${lang} shape2 before`, 320);
      await expectNoA11yViolations(page);

      const answer = nextOf(q);
      await option(
        page,
        q.options.find((v) => v !== answer)!,
      ).click();
      await expect(page.getByTestId('ph-rule')).toHaveText(t.own);
      await expect(page.getByTestId('ph-shape-row-label')).toHaveText(t.shapeRow(q.a));
      await expect(page.getByTestId('ph-colour-row-label')).toHaveText(t.colourRow(q.b));
      await expect(page.getByTestId('ph-shape-row').getByTestId('ph-block')).toHaveCount(
        Math.ceil(6 / q.a),
      );
      await expect(page.getByTestId('ph-colour-row').getByTestId('ph-block')).toHaveCount(
        Math.ceil(6 / q.b),
      );
      // Both rows stay inside the screen.
      for (const row of ['ph-shape-row', 'ph-colour-row']) {
        const box = (await page.getByTestId(row).boundingBox())!;
        expect(box.x, `${lang} ${row}`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${lang} ${row}`).toBeLessThanOrEqual(320);
      }
      await expectWhyInside(page, `${lang} shape2`, 320);
      await expectLargeTextFits(page, `${lang} shape2 after wrong`, 320);
      await expectNoA11yViolations(page);

      await openSeeded(page, seed, q);
      await option(page, answer).click();
      await expect(page.getByTestId('ph-feedback')).toHaveText(t.right);
      await expect(page.getByTestId('ph-why')).toHaveCount(0);
      await expectLargeTextFits(page, `${lang} shape2 after right`, 320);
      expect(pageErrors).toEqual([]);
    });

    test(`${lang}: a gap question of every number kind, wrong then right`, async ({
      page,
      pageErrors,
    }) => {
      await newKid(page, `ph6g${lang}`, lang);
      await levelUpTo(page, 6);
      for (const kind of NUMBER_KINDS) {
        const label = `${lang} ${kind} gap`;
        const { seed, q } = seedFor(6, (x) => x.kind === (kind as Kind) && x.gap !== undefined);
        await openSeeded(page, seed, q);
        await expect(page.getByText(t.missing, { exact: true })).toBeVisible();
        // The "?" sits in the middle: term 2, 3 or 4 of 6.
        const items = page.getByTestId('ph-seq').getByRole('listitem');
        await expect(items).toHaveCount(6);
        await expect(items.nth(q.gap!)).toHaveAttribute('data-testid', 'ph-blank');
        await expectLargeTextFits(page, `${label} before`, 320);

        const answer = nextOf(q);
        await option(
          page,
          q.options.find((v) => v !== answer)!,
        ).click();
        await expect(page.getByTestId('ph-eq')).toHaveText(new RegExp(`= ${answer}$`));
        await expect(page.getByTestId('ph-gap-rule')).toHaveText(t.gap);
        // The jumps on both sides of the gap are highlighted.
        const jumps = page.getByTestId('ph-jump');
        await expect(jumps).toHaveCount(5);
        await expect(jumps.nth(q.gap! - 1)).toHaveAttribute('data-missing', 'true');
        await expect(jumps.nth(q.gap!)).toHaveAttribute('data-missing', 'true');
        await expect(page.locator('[data-testid="ph-jump"][data-missing]')).toHaveCount(2);
        await expectWhyInside(page, label, 320);
        await expectLargeTextFits(page, `${label} after wrong`, 320);

        await openSeeded(page, seed, q);
        await option(page, answer).click();
        await expect(page.getByTestId('ph-feedback')).toHaveText(t.right);
        await expect(items.nth(q.gap!)).toHaveText(String(answer));
        await expectLargeTextFits(page, `${label} after right`, 320);
      }
      expect(pageErrors).toEqual([]);
    });
  }
});
