import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../../client/i18n';
import type { AppProgress, SubmitResultResponse } from '../../types';
import { answerOf, makeRound, seededRng } from '../logic/problems';
import { math } from '../manifest';
import { mathResult, mathServer, type MathData } from '../server';
import MathApp from './App';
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
const options = () => [...container.querySelectorAll<HTMLButtonElement>('.m-option')];
const button = (text: string) => {
  const b = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (x) => x.textContent === text,
  );
  if (!b) throw new Error(`no button "${text}"`);
  return b;
};

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
}

/** ENH-0053: what the game last told the host about a round in progress. */
let roundInProgress = vi.fn<(active: boolean) => void>();
const lastRound = () => roundInProgress.mock.calls.at(-1)?.[0];

function render(locale: 'en' | 'nb' | 'fr', level = 3) {
  roundInProgress = vi.fn<(active: boolean) => void>();
  const start: AppProgress<MathData> = { ...mathServer.initialProgress(), level };
  const submit = vi.fn(async (body: unknown): Promise<SubmitResultResponse<MathData>> => {
    const { next, xpAwarded } = mathServer.applyResult(start, mathResult.parse(body), new Date());
    return { progress: next, xpAwarded };
  });
  const i18n = createI18n({ lng: locale, apps: [math] });
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <MathApp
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

/** Answers every question: right, except the indexes in `wrong`. */
async function play(questions: ReturnType<typeof makeRound>, wrong: number[], next: string) {
  for (const [i, q] of questions.entries()) {
    now += 2000;
    const want = wrong.includes(i) ? q.options.find((o) => o !== answerOf(q))! : answerOf(q);
    act(() =>
      options()
        .find((b) => b.textContent === String(want))!
        .click(),
    );
    const label = $('.m-next')!.textContent!;
    act(() => button(label).click());
    if (i === questions.length - 1) await settle();
    else expect(label === next || wrong.includes(i)).toBe(true);
  }
}

describe('MathApp (ENH-0015)', () => {
  it('shows the problem with 4 number buttons and plays a full round in en', async () => {
    const { submit, questions } = render('en');
    const q = questions[0]!;
    expect($('[data-testid="m-problem"]')!.getAttribute('data-problem')).toBe(
      `${q.a} + ${q.b} = ?`,
    );
    expect(options().map((b) => b.textContent)).toEqual(q.options.map(String));
    expect($('.m-sr-only')!.textContent).toBe(`${q.a} plus ${q.b} equals what number`);
    await play(questions, [], 'Next');
    expect(submit).toHaveBeenCalledTimes(1);
    const sent = (submit.mock.calls[0]![0] as { answers: unknown[] }).answers;
    expect(sent).toHaveLength(10);
    expect(sent[0]).not.toHaveProperty('xp');
    expect($('h2')!.textContent).toBe('You got 10 of 10');
    expect($('[data-testid="m-xp"]')!.textContent).toBe('+116 XP, including +16 streak bonus');
    expect($('[data-testid="game-stars"]')).not.toBeNull();
  });

  it('a wrong answer shows the right answer and the "make ten" explanation in nb', async () => {
    const { questions } = render('nb', 3);
    const q = questions[0]!;
    const wrong = q.options.find((o) => o !== answerOf(q))!;
    act(() =>
      options()
        .find((b) => b.textContent === String(wrong))!
        .click(),
    );
    expect($('[data-testid="m-feedback"]')!.textContent).toBe(
      `Ikke helt. Riktig svar er ${answerOf(q)}.`,
    );
    const why = $('[data-testid="m-why"]')!;
    expect(why.textContent).toContain('Slik kan du tenke');
    expect(why.textContent).toContain('Lag ti først');
    expect(why.textContent).toContain(`${q.a} + ${q.b} = ${q.a} + ${10 - q.a}`);
    expect($('[data-testid="game-mascot"]')!.getAttribute('data-mood')).toBe('help');
    expect($('.m-next')!.textContent).toBe('Skjønner!');
  });

  it('fr (ENH-0041): problem read aloud, wrong answer with "make ten", Otto, result screen', async () => {
    const { questions } = render('fr', 3);
    const q = questions[0]!;
    expect($('.m-sr-only')!.textContent).toBe(`${q.a} plus ${q.b} égale quel nombre`);
    const wrong = q.options.find((o) => o !== answerOf(q))!;
    act(() =>
      options()
        .find((b) => b.textContent === String(wrong))!
        .click(),
    );
    expect($('[data-testid="m-feedback"]')!.textContent).toBe(
      `Pas tout à fait. La bonne réponse est ${answerOf(q)}.`,
    );
    const why = $('[data-testid="m-why"]')!;
    expect(why.textContent).toContain('Comment réfléchir');
    expect(why.textContent).toContain(`D’abord, fais dix\u00a0: ${q.a} + ${10 - q.a} = 10.`);
    expect($('.m-next')!.textContent).toBe('J’ai compris');
    act(() => button('J’ai compris').click());
    await play(questions.slice(1), [], 'Suivant');
    expect($('h2')!.textContent).toBe('Tu as 9 sur 10');
    expect(container.textContent).not.toMatch(/You got|Next|Not quite/);
  });

  it('BUG-0018: Otto never says "make ten" on a question that does not make ten', () => {
    // Level 1 (add within 10) never makes ten; question 2 used to get the "make ten" line.
    const { questions } = render('en', 1);
    for (const [i, q] of questions.slice(0, 3).entries()) {
      now += 2000;
      const want = i === 0 ? answerOf(q) : q.options.find((o) => o !== answerOf(q))!;
      act(() =>
        options()
          .find((b) => b.textContent === String(want))!
          .click(),
      );
      if (i > 0) {
        const otto = $('[data-testid="game-mascot"]')!.textContent!;
        expect(otto).not.toContain('make ten');
        expect($('[data-testid="m-why"]')!.textContent).toContain('count on');
      }
      act(() => ($('.m-next') as HTMLButtonElement).click());
    }
  });

  it('BUG-0018: on a "make ten" question Otto does say "make ten"', () => {
    const { questions } = render('en', 3);
    const q = questions[0]!;
    act(() =>
      options()
        .find((b) => b.textContent !== String(answerOf(q)))!
        .click(),
    );
    expect($('[data-testid="game-mascot"]')!.textContent).toContain("Let's make ten.");
  });
});

describe('MathApp: times tables and division (ENH-0038)', () => {
  const pickWrong = (q: ReturnType<typeof makeRound>[number]) =>
    act(() =>
      options()
        .find((b) => b.textContent !== String(answerOf(q)))!
        .click(),
    );

  it('en, level 6: "4 × 5 = ?", read as "times", a wrong answer explains repeated addition', () => {
    const { questions } = render('en', 6);
    const q = questions[0]!;
    expect(q.op).toBe('x');
    expect($('[data-testid="m-problem"]')!.getAttribute('data-problem')).toBe(
      `${q.a} × ${q.b} = ?`,
    );
    expect($('.m-sr-only')!.textContent).toBe(`${q.a} times ${q.b} equals what number`);
    pickWrong(q);
    const why = $('[data-testid="m-why"]')!.textContent!;
    const sum = Array.from({ length: q.a }, () => q.b).join(' + ');
    if (q.a === 1) expect(why).toContain(`1 × ${q.b} is just one ${q.b}.`);
    else {
      expect(why).toContain(`${q.a} × ${q.b} means ${q.b} added ${q.a} times.`);
      expect(why).toContain(`${q.a} × ${q.b} = ${sum} = ${q.a * q.b}`);
    }
    expect($('[data-testid="game-mascot"]')!.textContent).not.toContain('make ten');
  });

  it('nb, level 8: division read as "delt på", explained by the table it undoes', () => {
    const { questions } = render('nb', 8);
    const q = questions[0]!;
    const answer = q.a / q.b;
    expect($('[data-testid="m-problem"]')!.getAttribute('data-problem')).toBe(
      `${q.a} : ${q.b} = ?`,
    );
    expect($('.m-sr-only')!.textContent).toBe(`${q.a} delt på ${q.b} er lik hvilket tall`);
    pickWrong(q);
    const why = $('[data-testid="m-why"]')!.textContent!;
    expect(why).toContain(`Hvilket tall ganger ${q.b} blir ${q.a}?`);
    expect(why).toContain(`${q.a} : ${q.b} = ${answer}`);
  });

  it('fr, level 7: a full tables round with one wrong answer, result screen', async () => {
    const { questions, submit } = render('fr', 7);
    expect($('.m-sr-only')!.textContent).toContain(' fois ');
    await play(questions, [0], 'Suivant');
    expect(submit).toHaveBeenCalledTimes(1);
    expect($('h2')!.textContent).toBe('Tu as 9 sur 10');
  });
});

describe('MathApp (ENH-0015), right answers', () => {
  it('a right answer: Otto cheers, no explanation', () => {
    const { questions } = render('en', 1);
    const q = questions[0]!;
    act(() =>
      options()
        .find((b) => b.textContent === String(answerOf(q)))!
        .click(),
    );
    expect($('[data-testid="game-mascot"]')!.getAttribute('data-mood')).toBe('cheer');
    expect($('[data-testid="m-why"]')).toBeNull();
    expect(options().every((b) => b.disabled)).toBe(true);
  });
});

describe('MathApp: "too fast to count" line (ENH-0037)', () => {
  /** Answers every question right; the first `fast` in 100 ms, the rest in 2 s. */
  async function playFast(questions: ReturnType<typeof makeRound>, fast: number) {
    for (const [i, q] of questions.entries()) {
      now += i < fast ? 100 : 2000;
      act(() =>
        options()
          .find((b) => b.textContent === String(answerOf(q)))!
          .click(),
      );
      act(() => button($('.m-next')!.textContent!).click());
    }
    await settle();
  }

  it('shows "3 answers were too fast to count" after the title, before the stars', async () => {
    const { questions } = render('en');
    await playFast(questions, 3);
    expect($('h2')!.textContent).toBe('You got 10 of 10');
    const line = $('[data-testid="game-too-fast"]')!;
    expect(line.textContent).toBe(
      '3 answers were too fast to count. Look carefully before you tap!',
    );
    expect(line.previousElementSibling?.querySelector('h2')).not.toBeNull();
    expect(line.nextElementSibling?.getAttribute('data-testid')).toBe('game-stars');
  });

  it('is not shown when every right answer counted', async () => {
    const { questions } = render('fr');
    await playFast(questions, 0);
    expect($('[data-testid="game-too-fast"]')).toBeNull();
  });
});

describe('MathApp: round in progress for "Back to menu" (ENH-0053)', () => {
  it('false before the first answer, true after it, false on the result screen', async () => {
    const { questions } = render('en');
    expect(lastRound()).toBe(false);
    const q = questions[0]!;
    act(() =>
      options()
        .find((b) => b.textContent === String(answerOf(q)))!
        .click(),
    );
    expect(lastRound()).toBe(true);
    act(() => button('Next').click());
    await play(questions.slice(1), [], 'Next');
    expect($('h2')!.textContent).toBe('You got 10 of 10');
    expect(lastRound()).toBe(false);
    act(() => button('Play again').click());
    expect(lastRound()).toBe(false);
  });

  it('true on the "could not save" screen (those answers are not saved yet)', async () => {
    const { submit, questions } = render('en');
    submit.mockRejectedValueOnce(new Error('offline'));
    await play(questions, [], 'Next');
    expect($('[role="alert"]')).not.toBeNull();
    expect(lastRound()).toBe(true);
    // ENH-0054: "Try again" is the game's only button here; the host's "Back to menu" leaves.
    expect(Array.from(container.querySelectorAll('button'), (b) => b.textContent)).toEqual([
      'Try again',
    ]);
  });
});

describe('MathApp: "Got it" in the page flow (BUG-0022, BUG-0030)', () => {
  it('wrong: focus on the explanation, "Got it" right after it and the next Tab stop', () => {
    const { questions } = render('en');
    const q = questions[0]!;
    const wrong = q.options.find((o) => o !== answerOf(q))!;
    act(() =>
      options()
        .find((b) => b.textContent === String(wrong))!
        .click(),
    );
    const gotIt = $('.m-next') as HTMLButtonElement;
    expect(gotIt.textContent).toBe('Got it');
    expectWhyFocus(container, gotIt, 'How to think');
    // Feedback and Otto stay in the live region, above the explanation.
    const status = $('[role="status"]')!;
    expect(status.querySelector('[data-testid="m-feedback"]')).not.toBeNull();
    expect(status.querySelector('[data-testid="game-mascot"]')).not.toBeNull();
    // "Got it" comes before the (locked) answers.
    const answers = $('[role="group"]')!;
    expect(gotIt.compareDocumentPosition(answers) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });

  it('right: "Next" as before (focused, below the answers, no explanation)', () => {
    const { questions } = render('en');
    const q = questions[0]!;
    act(() =>
      options()
        .find((b) => b.textContent === String(answerOf(q)))!
        .click(),
    );
    const next = $('.m-next') as HTMLButtonElement;
    expect(next.textContent).toBe('Next');
    expectNextAfterAnswers(container, next);
  });
});

describe('MathApp: focus on "Try again" when saving fails (ENH-0056)', () => {
  const tryAgain = () =>
    [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent === 'Try again',
    );

  it('first failure: focus is on "Try again"; a second failure puts it there again', async () => {
    const { submit, questions } = render('en');
    // Offline first, then a server error, then the save works.
    submit.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('INTERNAL'));
    await play(questions, [], 'Next');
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
