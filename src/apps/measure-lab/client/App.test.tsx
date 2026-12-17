import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../../client/i18n';
import {
  expectNextAfterAnswers,
  expectWhyFocus,
} from '../../../client/components/game/test-helpers';
import type { AppProgress, SubmitResultResponse } from '../../types';
import {
  answerOf,
  choiceKey,
  isRightChoice,
  makeRound,
  seededRng,
  slipOf,
  type AskedQuestion,
  type Choice,
} from '../logic/generate';
import { measureLab } from '../manifest';
import { measureResult, measureServer, type MeasureData } from '../server';
import MeasureLabApp from './App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SEED = 1_700_000_000_000;
const NBSP = '\u00a0';
const NNBSP = '\u202f';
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
    (container.querySelector(`.ml-option[data-value="${choiceKey(c)}"]`) as HTMLElement).click(),
  );
const nextButton = () => act(() => ($('.ml-next') as HTMLButtonElement).click());
const lines = () => $$('[data-testid="ml-why-line"]');

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
}

let roundInProgress = vi.fn<(active: boolean) => void>();
const lastRound = () => roundInProgress.mock.calls.at(-1)?.[0];

function render(locale: 'en' | 'nb' | 'fr', level = 1) {
  roundInProgress = vi.fn<(active: boolean) => void>();
  const start: AppProgress<MeasureData> = { ...measureServer.initialProgress(), level };
  const submit = vi.fn(async (body: unknown): Promise<SubmitResultResponse<MeasureData>> => {
    const { next, xpAwarded } = measureServer.applyResult(
      start,
      measureResult.parse(body),
      new Date(),
    );
    return { progress: next, xpAwarded };
  });
  const i18n = createI18n({ lng: locale, apps: [measureLab] });
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <MeasureLabApp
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

describe('MeasureLabApp (ENH-0058)', () => {
  it('plays a round in en; sends only parameters, choices and times', async () => {
    const { submit, questions } = render('en', 1);
    expect(text('ml-progress')).toBe('Question 1 of 10');
    expect($$('.ml-option')).toHaveLength(4);
    await play(questions, [3]);
    expect(submit).toHaveBeenCalledTimes(1);
    const sent = (submit.mock.calls[0]![0] as { answers: Record<string, unknown>[] }).answers;
    expect(sent).toHaveLength(10);
    expect(Object.keys(sent[0]!).sort()).toEqual(['chosen', 'kind', 'ms', 'q', 'to']);
    expect($('h2')!.textContent).toBe('You got 9 of 10');
    expect($('[data-testid="game-stars"]')).not.toBeNull();
  });

  it('convert (en): the prompt in words, the sum, amounts named with the full unit word', () => {
    const { questions } = render('en', 1);
    const q = skipTo(questions, (x) => x.q.unit === 'm' && x.to === 'cm');
    const m = q.q.base / 1000;
    expect($('.ml-question__prompt')!.textContent).toBe(`How much is ${m}${NBSP}m in centimetres?`);
    expect($('.ml-question__prompt [role="img"]')!.getAttribute('aria-label')).toBe(
      `${m} ${m === 1 ? 'metre' : 'metres'}`,
    );
    expect(text('ml-equation')).toBe(`${m}${NBSP}m = ?${NBSP}cm`);
    // English groups thousands: "3,000 centimetres".
    expect($$('.ml-option [role="img"]').map((a) => a.getAttribute('aria-label'))).toEqual(
      q.options.map((o) => `${((o as number) / 10).toLocaleString('en-GB')} centimetres`),
    );
  });

  it('a wrong factor: the staircase with m and cm lit, steps, the worked line, the slip', () => {
    const { questions } = render('en', 1);
    const q = skipTo(questions, (x) => x.q.unit === 'm' && x.to === 'cm');
    const m = q.q.base / 1000;
    pick(q.q.base * 10);
    expect(text('ml-feedback')).toBe(`Not quite. The right answer is ${m * 100}${NBSP}cm.`);
    const steps = $$('[data-testid="ml-step"]');
    expect(steps.map((s) => s.getAttribute('data-unit'))).toEqual([
      'km',
      'hm',
      'dam',
      'm',
      'dm',
      'cm',
      'mm',
    ]);
    expect(steps.map((s) => s.getAttribute('data-lit'))).toEqual([
      null,
      null,
      null,
      'from',
      null,
      'to',
      null,
    ]);
    expect(steps[3]!.textContent).toBe(`mfrom×${NBSP}10`);
    expect(steps.at(-1)!.textContent).toBe('mm');
    expect(lines().map((l) => l.textContent)).toEqual([
      'One step down the staircase is × 10.',
      'From m to cm is 2 steps down, so multiply by 100.',
      `${m}${NBSP}m = ${m * 100}${NBSP}cm.`,
      'You multiplied by 1,000, but it is 100.',
    ]);
    expect(lines().at(-1)!.classList.contains('ml-why__mistake')).toBe(true);
    expect(text('game-mascot')).toContain("Let's walk down the staircase together!");
    expect($('[data-testid="game-mascot"]')!.getAttribute('data-mood')).toBe('help');
    expect($('.ml-next')!.textContent).toBe('Got it');
  });

  it('decimals (nb): a decimal comma, the comma slip named', () => {
    const { questions } = render('nb', 3);
    const q = skipTo(questions, (x) => x.options.some((o) => slipOf(x, o)?.key === 'comma'));
    const comma = q.options.find((o) => slipOf(q, o)?.key === 'comma')!;
    pick(comma);
    const last = lines().at(-1)!;
    expect(last.getAttribute('data-line')).toBe('slip.comma');
    expect(last.textContent).toMatch(/^Pass på kommaet: \d+(,\d+)?\u00a0\w+ er /);
    // Every decimal amount on screen uses a comma, never a point.
    const shown = $$('[data-testid="ml-amount"]').map((a) => a.textContent ?? '');
    expect(shown.some((s) => s.includes(','))).toBe(true);
    expect(shown.some((s) => /\d\.\d/.test(s))).toBe(false);
  });

  it('compare (en): the two amounts, 3 answers with "They are the same.", the conversion', () => {
    const { questions } = render('en', 4);
    const q = skipTo(questions, (x) => answerOf(x) !== 'same');
    expect($('.ml-question__prompt')!.textContent).toBe('Which is more?');
    expect($$('.ml-pair [role="img"]')).toHaveLength(2);
    expect($$('.ml-option').map((b) => b.getAttribute('data-value'))).toEqual([
      'left',
      'right',
      'same',
    ]);
    expect($$('.ml-option')[2]!.textContent).toBe('They are the same.');
    pick('same');
    expect(text('ml-feedback')).toMatch(/^Not quite\. .+ is more\.$/);
    expect(lines().map((l) => l.getAttribute('data-line'))).toEqual([
      'rule',
      'down',
      'equals',
      'compare.more',
    ]);
    expect($$('[data-lit]').map((s) => s.getAttribute('data-lit'))).toEqual(['from', 'to']);
    void q;
  });

  it('time (fr): the ladder x 60, the worked line, "One hour is 60 minutes, not 100."', () => {
    const { questions } = render('fr', 5);
    const q = skipTo(questions, (x) => x.options.some((o) => slipOf(x, o)?.key === 'hour100'));
    pick(q.options.find((o) => slipOf(q, o)?.key === 'hour100')!);
    expect(
      $$('[data-testid="ml-ladder"] [data-testid="ml-step"]').map((s) =>
        s.getAttribute('data-unit'),
      ),
    ).toEqual(['h', 'min', 's']);
    expect($('[data-testid="ml-ladder"]')!.textContent).toContain(`×${NBSP}60`);
    expect(lines()[0]!.textContent).toBe(
      'Une heure, c’est 60 minutes, et une minute, c’est 60 secondes.',
    );
    expect(lines().at(-1)!.textContent).toBe('Une heure, c’est 60 minutes, pas 100.');
    expect(text('game-mascot')).toContain(`Grimpons ensemble sur l’échelle du temps${NNBSP}!`);
    expect($('.ml-next')!.textContent).toBe('J’ai compris');
  });

  it('a mixed answer (en): "? h ? min" and named hours and minutes', () => {
    const { questions } = render('en', 5);
    const q = skipTo(questions, (x) => x.to === 'hmin');
    expect(text('ml-equation')).toMatch(/= \?\u00a0h \?\u00a0min$/);
    expect($('.ml-question__prompt')!.textContent).toMatch(/in hours and minutes\?$/);
    for (const a of $$('.ml-option [role="img"]')) {
      expect(a.getAttribute('aria-label')).toMatch(/^\d+ hours? \d+ minutes?$/);
    }
    void q;
  });

  it('a right answer: Otto cheers, no explanation, buttons locked', () => {
    const { questions } = render('en', 2);
    now += 2000;
    pick(rightOf(questions[0]!));
    expect($('[data-testid="game-mascot"]')!.getAttribute('data-mood')).toBe('cheer');
    expect($('[data-testid="ml-why"]')).toBeNull();
    expect(text('ml-feedback')).toBe('Right!');
    expect($$('.ml-option').every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
  });
});

describe('MeasureLabApp: round in progress for "Back to menu" (ENH-0053)', () => {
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

  it('true on the "could not save" screen, with only "Try again" (ENH-0054)', async () => {
    const { submit, questions } = render('en');
    submit.mockRejectedValueOnce(new Error('offline'));
    await play(questions, []);
    expect($('[role="alert"]')).not.toBeNull();
    expect(lastRound()).toBe(true);
    expect(Array.from(container.querySelectorAll('button'), (b) => b.textContent)).toEqual([
      'Try again',
    ]);
    await act(async () => ($('button') as HTMLButtonElement).click());
    await settle();
    expect(submit).toHaveBeenCalledTimes(2);
    expect($('h2')!.textContent).toBe('You got 10 of 10');
  });
});

describe('MeasureLabApp: "Got it" in the page flow (BUG-0022, BUG-0030)', () => {
  it('wrong: focus on the explanation, "Got it" right after it and the next Tab stop', () => {
    const { questions } = render('en');
    now += 2000;
    pick(wrongOf(questions[0]!));
    const gotIt = $('.ml-next') as HTMLButtonElement;
    expect(gotIt.textContent).toBe('Got it');
    expectWhyFocus(container, gotIt, "Let's look at the units");
    const answers = $('[role="group"]')!;
    expect(gotIt.compareDocumentPosition(answers) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });

  it('right: "Next" as before (focused, below the answers, no explanation)', () => {
    const { questions } = render('en');
    now += 2000;
    pick(rightOf(questions[0]!));
    const next = $('.ml-next') as HTMLButtonElement;
    expect(next.textContent).toBe('Next');
    expectNextAfterAnswers(container, next);
  });
});

describe('MeasureLabApp: focus on "Try again" when saving fails (ENH-0056)', () => {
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
