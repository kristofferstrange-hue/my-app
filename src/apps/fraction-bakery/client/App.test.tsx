import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../../client/i18n';
import type { AppProgress, SubmitResultResponse } from '../../types';
import {
  choiceKey,
  gcd,
  hundredthsOf,
  isRightChoice,
  sameValue,
  makeRound,
  seededRng,
  slipOf,
  type AskedQuestion,
  type Choice,
} from '../logic/fractions';
import { fractionBakery } from '../manifest';
import { fractionResult, fractionServer, type FractionData } from '../server';
import FractionBakeryApp from './App';
import {
  expectNextAfterAnswers,
  expectWhyFocus,
} from '../../../client/components/game/test-helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SEED = 1_700_000_000_000;
let now = SEED;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  now = SEED;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const $ = (sel: string) => container.querySelector(sel);
const $$ = (sel: string) => [...container.querySelectorAll(sel)];
const text = (testId: string) => $(`[data-testid="${testId}"]`)?.textContent ?? null;
const rightOf = (q: AskedQuestion) => q.options.find((o) => isRightChoice(q, o))!;
const wrongOf = (q: AskedQuestion, want?: (o: Choice) => boolean) =>
  q.options.find((o) => !isRightChoice(q, o) && (want ? want(o) : true))!;
const pick = (c: Choice) =>
  act(() =>
    (container.querySelector(`.fb-option[data-value="${choiceKey(c)}"]`) as HTMLElement).click(),
  );
const nextButton = () => act(() => ($('.fb-next') as HTMLButtonElement).click());

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
}

let roundInProgress = vi.fn<(active: boolean) => void>();
const lastRound = () => roundInProgress.mock.calls.at(-1)?.[0];

function render(locale: 'en' | 'nb' | 'fr', level = 1) {
  roundInProgress = vi.fn<(active: boolean) => void>();
  const start: AppProgress<FractionData> = { ...fractionServer.initialProgress(), level };
  const submit = vi.fn(async (body: unknown): Promise<SubmitResultResponse<FractionData>> => {
    const { next, xpAwarded } = fractionServer.applyResult(
      start,
      fractionResult.parse(body),
      new Date(),
    );
    return { progress: next, xpAwarded };
  });
  const i18n = createI18n({ lng: locale, apps: [fractionBakery] });
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <FractionBakeryApp
          locale={locale}
          progress={start}
          submitResult={submit}
          exit={vi.fn()}
          setRoundInProgress={roundInProgress}
        />
      </I18nextProvider>,
    ),
  );
  return { submit, questions: makeRound(level, seededRng(SEED)) };
}

/** Answers right up to (not including) the first question `want` accepts; returns it. */
function skipTo(questions: AskedQuestion[], want: (q: AskedQuestion) => boolean) {
  const i = questions.findIndex(want);
  expect(i).toBeGreaterThanOrEqual(0);
  for (const q of questions.slice(0, i)) {
    now += 2000;
    pick(rightOf(q));
    nextButton();
  }
  now += 2000;
  return questions[i]!;
}

async function play(questions: AskedQuestion[], wrong: number[], from = 0) {
  for (const [i, q] of questions.entries()) {
    if (i < from) continue;
    now += 2000;
    pick(wrong.includes(i) ? wrongOf(q) : rightOf(q));
    nextButton();
    if (i === questions.length - 1) await settle();
  }
}

describe('FractionBakeryApp (ENH-0044)', () => {
  it('plays a round in en; sends only parameters, choices and times', async () => {
    const { submit, questions } = render('en', 1);
    expect(text('fb-progress')).toBe('Question 1 of 10');
    expect($$('.fb-option')).toHaveLength(4);
    await play(questions, [3]);
    expect(submit).toHaveBeenCalledTimes(1);
    const sent = (submit.mock.calls[0]![0] as { answers: Record<string, unknown>[] }).answers;
    expect(sent).toHaveLength(10);
    expect(sent[0]).not.toHaveProperty('options');
    expect(sent[0]).not.toHaveProperty('right');
    expect($('h2')!.textContent).toBe('You got 9 of 10');
    expect($('[data-testid="game-stars"]')).not.toBeNull();
  });

  it('name: the picture has a name, options are stacked fractions named "3 of 8"', () => {
    const { questions } = render('en', 1);
    const q = skipTo(questions, (x) => x.kind === 'name');
    expect(text('fb-question')).toContain('What fraction is coloured?');
    const pic = $('.fb-question [role="img"]')!;
    expect(pic.getAttribute('aria-label')).toBe(
      `${q.n} of ${q.d} equal ${q.shape === 'pizza' ? 'slices' : 'pieces'} are coloured.`,
    );
    expect(pic.querySelectorAll('[data-coloured="true"]')).toHaveLength(q.n);
    expect(pic.querySelectorAll('path')).toHaveLength(q.d);
    const names = $$('.fb-option .fb-frac').map((f) => f.getAttribute('aria-label'));
    expect(names).toEqual(q.options.map((o) => typeof o === 'object' && `${o.n} of ${o.d}`));
    expect($$('.fb-option .fb-frac__n').map((n) => n.textContent)).toEqual(
      q.options.map((o) => typeof o === 'object' && String(o.n)),
    );
  });

  it('name, swapped pick: numbered slices, the rule lines, the swap line and Otto (en)', () => {
    const { questions } = render('en', 1);
    const q = skipTo(questions, (x) => x.kind === 'name');
    pick({ n: q.d, d: q.n });
    expect(text('fb-feedback')).toBe(`Not quite. The right answer is ${q.n}${q.d}.`);
    expect($('[data-testid="fb-feedback"] .fb-frac')!.getAttribute('aria-label')).toBe(
      `${q.n} of ${q.d}`,
    );
    const numbers = $$('[data-testid="fb-why"] [data-testid="fb-slice-number"]');
    expect(numbers.map((n) => n.textContent)).toEqual(
      Array.from({ length: q.d }, (_, i) => String(i + 1)),
    );
    const lines = $$('[data-testid="fb-why-line"]').map((l) => l.getAttribute('data-line'));
    expect(lines).toEqual([`cut.${q.shape}`, `numbers.${q.shape}`, 'swapped']);
    expect($('[data-line="swapped"]')!.textContent).toBe('You swapped the top and the bottom.');
    expect(text('game-mascot')).toContain("Let's look at the slices together!");
    expect($('[data-testid="game-mascot"]')!.getAttribute('data-mood')).toBe('help');
    expect($('.fb-next')!.textContent).toBe('Got it');
  });

  it('pick (fr): the prompt shows the fraction stacked, each picture option has a name', () => {
    const { questions } = render('fr', 1);
    const q = skipTo(questions, (x) => x.kind === 'pick');
    const prompt = $('.fb-question__prompt')!;
    expect(prompt.textContent).toBe(`Quelle image montre ${q.n}${q.d}\u202f?`);
    // The "?" stays on the line of the fraction.
    expect(prompt.querySelector('.fb-nowrap')!.textContent).toBe(`${q.n}${q.d}\u202f?`);
    expect(prompt.querySelector('.fb-frac')!.getAttribute('aria-label')).toBe(`${q.n} sur ${q.d}`);
    const labels = $$('.fb-option [role="img"]').map((p) => p.getAttribute('aria-label'));
    expect(labels).toEqual(
      q.options.map(
        (o) => typeof o === 'object' && `${o.n} parts égales sur ${o.d} sont coloriées.`,
      ),
    );
    pick(wrongOf(q));
    expect($$('[data-testid="fb-slice-number"]')).toHaveLength(q.d);
    expect($$('[data-testid="fb-why-line"]').map((l) => l.getAttribute('data-line'))).toEqual([
      `cut.${q.shape}`,
      `numbers.${q.shape}`,
    ]);
    expect(text('game-mascot')).toContain('Regardons les parts ensemble\u202f!');
  });

  it('half (nb): 3 word answers; a miss draws the fraction and 1/2 as bars', () => {
    const { questions } = render('nb', 2);
    const q = skipTo(questions, (x) => x.kind === 'half');
    expect($$('.fb-option').map((b) => b.textContent)).toEqual([
      'Mer enn halvparten',
      'Mindre enn halvparten',
      'Nøyaktig halvparten',
    ]);
    pick(wrongOf(q));
    const rows = $$('[data-testid="fb-bar-row"]');
    expect(rows).toHaveLength(2);
    expect(rows[1]!.querySelector('.fb-frac')!.getAttribute('aria-label')).toBe('1 av 2');
    expect(text('fb-why-line')).toContain(`${q.n} + ${q.n} = ${2 * q.n}`);
  });

  it('compare (en): the two fractions, "They are the same.", a miss shows equal bars and the rule', () => {
    const { questions } = render('en', 3);
    const q = skipTo(questions, (x) => x.kind === 'compare' && x.n === 1 && x.n2 === 1);
    expect(text('fb-question')).toContain('Which is bigger?');
    expect($$('.fb-pair .fb-frac').map((f) => f.getAttribute('aria-label'))).toEqual([
      `1 of ${q.d}`,
      `1 of ${q.d2}`,
    ]);
    expect($$('.fb-option')[2]!.textContent).toBe('They are the same.');
    pick('eq');
    const bigger = q.d < q.d2! ? q.d : q.d2!;
    expect(text('fb-feedback')).toBe(`Not quite. 1${bigger} is bigger.`);
    expect($$('[data-testid="fb-bar-row"]')).toHaveLength(2);
    const bars = $$('[data-testid="fb-bars"] svg');
    expect(bars.map((b) => b.getAttribute('data-d'))).toEqual([String(q.d), String(q.d2)]);
    const lines = $$('[data-testid="fb-why-line"]').map((l) => l.textContent);
    expect(lines).toEqual([
      'More slices means smaller slices.',
      `${Math.max(q.d, q.d2!)} is bigger than ${Math.min(q.d, q.d2!)}, but the pieces are smaller.`,
    ]);
  });

  it('a right answer: Otto cheers, no explanation, buttons locked', () => {
    const { questions } = render('en', 2);
    pick(rightOf(questions[0]!));
    expect($('[data-testid="game-mascot"]')!.getAttribute('data-mood')).toBe('cheer');
    expect($('[data-testid="fb-why"]')).toBeNull();
    expect(text('fb-feedback')).toBe('Right!');
    expect($$('.fb-option').every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
  });
});

describe('FractionBakeryApp: equal fractions and simplest form (ENH-0048)', () => {
  it('"2/4 = ?/8" (en): a missing-number box, number answers, a miss shows both pictures cut', async () => {
    const { submit, questions } = render('en', 4);
    const q = skipTo(questions, (x) => x.blank === 'n');
    const k = q.k!;
    expect(text('fb-question')).toContain('Fill in the missing number.');
    const parts = $$('[data-testid="fb-equation-question"] .fb-frac');
    expect(parts.map((f) => f.getAttribute('aria-label'))).toEqual([
      `${q.n} of ${q.d}`,
      `? of ${q.d * k}`,
    ]);
    expect($$('[data-testid="fb-blank"]')).toHaveLength(1);
    expect($$('.fb-option').map((b) => b.textContent)).toEqual(
      q.options.map((o) => typeof o === 'object' && String(o.n)),
    );
    pick(wrongOf(q));
    expect(text('fb-feedback')).toBe(`Not quite. The right answer is ${q.n * k}${q.d * k}.`);
    const pics = $$('[data-testid="fb-cut-pic"] svg');
    expect(pics.map((p) => [p.getAttribute('data-n'), p.getAttribute('data-d')])).toEqual([
      [String(q.n), String(q.d)],
      [String(q.n * k), String(q.d * k)],
    ]);
    // Same coloured area: the finer picture is the coarse one plus thin cut lines.
    expect(pics[1]!.querySelectorAll('[data-coloured="true"]')).toHaveLength(q.n);
    expect(pics[1]!.querySelectorAll('[data-testid="fb-cut-line"]')).toHaveLength(q.d * (k - 1));
    expect(pics[0]!.querySelectorAll('[data-testid="fb-cut-line"]')).toHaveLength(0);
    expect($('[data-testid="fb-equation"]')!.getAttribute('aria-label')).toBe(
      `${q.n} of ${q.d} is the same as ${q.n * k} of ${q.d * k}`,
    );
    expect($('[data-testid="fb-equation"]')!.textContent).toBe(
      `${q.n}${q.d}=${q.n} × ${k}${q.d} × ${k}=${q.n * k}${q.d * k}`,
    );
    expect(text('fb-why-line')).toBe(
      `Cut every piece into ${k}: there are ${k} times as many pieces, and ${k} times as many coloured ones. The amount stays the same.`,
    );
    nextButton();
    const rest = questions.slice(questions.indexOf(q) + 1);
    for (const x of rest) {
      now += 2000;
      pick(rightOf(x));
      nextButton();
    }
    await settle();
    const sent = (submit.mock.calls[0]![0] as { answers: Record<string, unknown>[] }).answers;
    expect(sent.every((a) => a.kind === 'equiv' && typeof a.k === 'number' && a.blank)).toBe(true);
    expect(sent.some((a) => 'options' in a)).toBe(false);
  });

  it('"3/? = 9/12" (fr): the bottom is missing, number answers, the equation multiplies', () => {
    const { questions } = render('fr', 4);
    const q = skipTo(questions, (x) => x.blank === 'd');
    expect(text('fb-question')).toContain('Trouve le nombre qui manque.');
    expect(
      $$('[data-testid="fb-equation-question"] .fb-frac').map((f) => f.getAttribute('aria-label')),
    ).toEqual([`${q.n} sur ?`, `${q.n * q.k!} sur ${q.d * q.k!}`]);
    expect($$('.fb-option').map((b) => b.textContent)).toEqual(
      q.options.map((o) => typeof o === 'object' && String(o.d)),
    );
    pick(wrongOf(q));
    expect(text('fb-equation')).toContain(`${q.n} × ${q.k}`);
  });

  it('the picture question (nb): the fraction and its picture, 4 named pictures', () => {
    const { questions } = render('nb', 4);
    const p = skipTo(questions, (x) => x.blank === 'pic');
    expect(text('fb-question')).toContain('Hvilket bilde viser like mye?');
    expect($('.fb-question svg')!.getAttribute('aria-label')).toBe(
      `${p.n} av ${p.d} like store biter er farget.`,
    );
    expect($$('.fb-option svg').map((s) => s.getAttribute('aria-label'))).toEqual(
      p.options.map((o) => typeof o === 'object' && `${o.n} av ${o.d} like store biter er farget.`),
    );
    pick(wrongOf(p));
    expect($$('[data-testid="fb-cut-pic"]')).toHaveLength(2);
    expect(text('fb-equation')).toContain(`${p.n} · ${p.k}`);
  });

  it('simplest form (fr): a not-simplest pick says "you can still divide by"', () => {
    const { questions } = render('fr', 5);
    const q = skipTo(questions, (x) => x.kind === 'simplify');
    expect(text('fb-question')).toContain('Écris-la sous sa forme la plus simple.');
    const trap = wrongOf(q, (o) => typeof o === 'object' && sameValue(o, q));
    if (typeof trap !== 'object') throw new Error('no trap');
    pick(trap);
    const g = gcd(q.n, q.d);
    const lines = $$('[data-testid="fb-why-line"]').map((l) => l.textContent);
    expect(lines).toEqual([
      `Divise le nombre du haut et celui du bas par ${g}.`,
      `Tu peux encore diviser par ${gcd(trap.n, trap.d)}.`,
    ]);
    expect(text('fb-equation')).toContain(`${q.n} : ${g}`);
    const pics = $$('[data-testid="fb-cut-pic"] svg');
    expect(pics[0]!.getAttribute('data-cut')).toBe(String(g));
  });
});

describe('FractionBakeryApp: percent and decimals (ENH-0049)', () => {
  const lines = () => $$('[data-testid="fb-why-line"]').map((l) => l.textContent);

  it('"3/4 = ?%" (en): percent answers, a miss shows the 100-square bar and the chain', () => {
    const { questions } = render('en', 6);
    const q = skipTo(questions, (x) => x.kind === 'toPercent');
    const h = hundredthsOf(q);
    expect(text('fb-question')).toContain('What percent is it?');
    expect(text('fb-equation-question')).toBe(`${q.n}${q.d}=?%`);
    expect($$('.fb-option').map((b) => b.textContent)).toEqual(q.options.map((o) => `${o}%`));
    pick(wrongOf(q));
    expect(text('fb-feedback')).toContain(`The right answer is ${h}%.`);
    const bar = $('[data-testid="fb-hundred"]')!;
    expect(bar.getAttribute('data-h')).toBe(String(h));
    expect(bar.querySelectorAll('[data-coloured="true"]')).toHaveLength(h);
    expect(bar.getAttribute('aria-label')).toBe(`${h} of 100 equal squares are coloured.`);
    expect(text('fb-chain-percent')).toBe(`${h}%`);
    expect(text('fb-chain-decimal')).toBe(new Intl.NumberFormat('en').format(h / 100));
    expect($('[data-testid="fb-chain"]')!.getAttribute('aria-label')).toBe(
      `${q.n} of ${q.d} is ${h}% and ${text('fb-chain-decimal')}.`,
    );
    expect(lines()).toEqual([
      `Colour ${q.n}${q.d} of the chocolate bar: that is ${h} squares of 100, so ${h} hundredths.`,
      'Percent means “out of 100”.',
    ]);
  });

  it('"75 % = ?" (fr): the percent with a no-break space, fraction answers, comma in the chain', () => {
    const { questions } = render('fr', 6);
    const q = skipTo(questions, (x) => x.kind === 'fromPercent');
    const h = hundredthsOf(q);
    expect(text('fb-question')).toContain('C’est quelle fraction\u202f?');
    expect(text('fb-value')).toMatch(new RegExp(`^${h}[\\u00a0\\u202f]%$`));
    expect($$('.fb-option .fb-frac').map((f) => f.getAttribute('aria-label'))).toEqual(
      q.options.map((o) => typeof o === 'object' && `${o.n} sur ${o.d}`),
    );
    pick(wrongOf(q));
    expect(text('fb-chain-decimal')).toMatch(/^0,\d{1,2}$/);
    expect(lines()[1]).toBe('«\u00a0Pour cent\u00a0» veut dire «\u00a0sur 100\u00a0».');
  });

  it('decimal (nb): "0,4" answers; the 0,04 slip says "Ikke 4 hundredeler"', () => {
    const { questions } = render('nb', 7);
    const q = skipTo(questions, (x) => x.kind === 'toDecimal' && slipOf(hundredthsOf(x)) !== null);
    const h = hundredthsOf(q);
    const slip = slipOf(h)!;
    expect(text('fb-question')).toContain('Skriv det som desimaltall.');
    for (const b of $$('.fb-option')) expect(b.textContent).toMatch(/^0,\d{1,2}$/);
    expect(q.options).toContain(slip);
    pick(slip);
    const dec = (x: number) => new Intl.NumberFormat('nb').format(x / 100);
    expect(lines().slice(1)).toEqual([
      `${dec(h)} er ${h} ${h === 1 ? 'hundredel' : 'hundredeler'}.`,
      `Ikke ${slip} ${slip === 1 ? 'hundredel' : 'hundredeler'}: det er ${dec(slip)}.`,
    ]);
    expect($('[data-line="slip"]')!.className).toContain('fb-why__mistake');
  });

  it('level 7 (en): the round sends whole hundredths or fractions and passes the server', async () => {
    const { questions, submit } = render('en', 7);
    await play(questions, [0, 3]);
    const sent = fractionResult.parse(submit.mock.calls[0]![0]);
    for (const a of sent.answers) {
      if (a.kind === 'toPercent' || a.kind === 'toDecimal') {
        expect(Number.isInteger(a.chosen)).toBe(true);
      } else expect(typeof a.chosen).toBe('object');
    }
  });
});

describe('FractionBakeryApp: round in progress for "Back to menu" (ENH-0053)', () => {
  it('false before the first answer, true after it, false on the result screen', async () => {
    const { questions } = render('en');
    expect(lastRound()).toBe(false);
    now += 2000;
    pick(rightOf(questions[0]!));
    expect(lastRound()).toBe(true);
    nextButton();
    await play(questions, [], 1);
    expect($('h2')!.textContent).toBe('You got 10 of 10');
    expect(lastRound()).toBe(false);
  });

  it('true on the "could not save" screen', async () => {
    const { submit, questions } = render('en');
    submit.mockRejectedValueOnce(new Error('offline'));
    await play(questions, []);
    expect($('[role="alert"]')).not.toBeNull();
    expect(lastRound()).toBe(true);
    // ENH-0054: "Try again" is the game's only button here; the host's "Back to menu" leaves.
    expect(Array.from(container.querySelectorAll('button'), (b) => b.textContent)).toEqual([
      'Try again',
    ]);
  });
});

describe('FractionBakeryApp: "Got it" in the page flow (BUG-0022, BUG-0030)', () => {
  it('wrong: focus on the explanation, "Got it" right after it and the next Tab stop', () => {
    const { questions } = render('en');
    now += 2000;
    pick(wrongOf(questions[0]!));
    const gotIt = $('.fb-next') as HTMLButtonElement;
    expect(gotIt.textContent).toBe('Got it');
    expectWhyFocus(container, gotIt, "Let's look at the slices");
    // Feedback and Otto stay in the live region, above the explanation.
    const status = $('[role="status"]')!;
    expect(status.querySelector('[data-testid="fb-feedback"]')).not.toBeNull();
    expect(status.querySelector('[data-testid="game-mascot"]')).not.toBeNull();
    // "Got it" comes before the (locked) answers.
    const answers = $('[role="group"]')!;
    expect(gotIt.compareDocumentPosition(answers) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });

  it('right: "Next" as before (focused, below the answers, no explanation)', () => {
    const { questions } = render('en');
    now += 2000;
    pick(rightOf(questions[0]!));
    const next = $('.fb-next') as HTMLButtonElement;
    expect(next.textContent).toBe('Next');
    expectNextAfterAnswers(container, next);
  });
});

describe('FractionBakeryApp: focus on "Try again" when saving fails (ENH-0056)', () => {
  const tryAgain = () =>
    [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent === 'Try again',
    );

  it('first failure: focus is on "Try again"; a second failure puts it there again', async () => {
    const { submit, questions } = render('en');
    // Offline first, then a server error, then the save works.
    submit.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('INTERNAL'));
    await play(questions, []);
    expect(container.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(tryAgain()).toBeDefined();
    expect(document.activeElement).toBe(tryAgain());

    act(() => tryAgain()!.click());
    await settle();
    expect(submit).toHaveBeenCalledTimes(2);
    expect(container.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(document.activeElement).toBe(tryAgain());

    act(() => tryAgain()!.click());
    await settle();
    expect(submit).toHaveBeenCalledTimes(3);
    expect($('h2')!.textContent).toBe('You got 10 of 10');
  });
});
