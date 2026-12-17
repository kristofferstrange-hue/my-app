import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../../client/i18n';
import type { AppProgress, SubmitResultResponse } from '../../types';
import {
  colourOfToken,
  COLOURS,
  FILLS,
  fillsOf,
  makeRound,
  nextOf,
  seededRng,
  shapeOfToken,
  tokenOf,
  SHAPES,
  termsOf,
  type Question,
} from '../logic/patterns';
import { patternHunt } from '../manifest';
import { patternResult, patternServer, type PatternData } from '../server';
import PatternHuntApp, { tokenName } from './App';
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
const text = (testId: string) => $(`[data-testid="${testId}"]`)?.textContent ?? null;
const pick = (value: number) =>
  act(() => (container.querySelector(`.ph-option[data-value="${value}"]`) as HTMLElement).click());
const wrongOf = (q: Question) => q.options.find((o) => o !== nextOf(q))!;

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
}

/** ENH-0053: what the game last told the host about a round in progress. */
let roundInProgress = vi.fn<(active: boolean) => void>();
const lastRound = () => roundInProgress.mock.calls.at(-1)?.[0];

function render(locale: 'en' | 'nb' | 'fr', level = 1) {
  roundInProgress = vi.fn<(active: boolean) => void>();
  const start: AppProgress<PatternData> = { ...patternServer.initialProgress(), level };
  const submit = vi.fn(async (body: unknown): Promise<SubmitResultResponse<PatternData>> => {
    const { next, xpAwarded } = patternServer.applyResult(
      start,
      patternResult.parse(body),
      new Date(),
    );
    return { progress: next, xpAwarded };
  });
  const i18n = createI18n({ lng: locale, apps: [patternHunt] });
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <PatternHuntApp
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

/** Answers every question from `from`: right, except the indexes in `wrong`. */
async function play(questions: Question[], wrong: number[], from = 0) {
  for (const [i, q] of questions.entries()) {
    if (i < from) continue;
    now += 2000;
    pick(wrong.includes(i) ? wrongOf(q) : nextOf(q));
    act(() => ($('.ph-next') as HTMLButtonElement).click());
    if (i === questions.length - 1) await settle();
  }
}

describe('PatternHuntApp (ENH-0046)', () => {
  it('shows 5 terms, a "?" read as "what comes next", 4 buttons; plays a round in en', async () => {
    const { submit, questions } = render('en', 3);
    const q = questions[0]!;
    const items = [...container.querySelectorAll('[data-testid="ph-seq"] li')];
    expect(items.map((li) => li.textContent)).toEqual([
      ...termsOf(q).map(String),
      'what comes next?',
    ]);
    expect($('[data-testid="ph-seq"]')!.getAttribute('aria-label')).toBe('The pattern');
    expect(container.querySelectorAll('.ph-option')).toHaveLength(4);
    expect(text('ph-progress')).toBe('Question 1 of 10');
    await play(questions, [3]);
    expect(submit).toHaveBeenCalledTimes(1);
    const sent = (submit.mock.calls[0]![0] as { answers: Record<string, unknown>[] }).answers;
    expect(sent).toHaveLength(10);
    expect(sent[0]).not.toHaveProperty('xp');
    expect(sent[0]).not.toHaveProperty('options');
    expect($('h2')!.textContent).toBe('You got 9 of 10');
    expect($('[data-testid="game-stars"]')).not.toBeNull();
  });

  it('a wrong number answer shows the answer, the jumps, the rule and the equation (nb)', () => {
    const { questions } = render('nb', 2);
    const i = questions.findIndex((q) => q.kind === 'add' || q.kind === 'sub');
    for (const q of questions.slice(0, i)) {
      pick(nextOf(q));
      act(() => ($('.ph-next') as HTMLButtonElement).click());
    }
    const q = questions[i]!;
    pick(wrongOf(q));
    expect(text('ph-feedback')).toBe(`Ikke helt. Riktig svar er ${nextOf(q)}.`);
    const sign = q.kind === 'add' ? '+' : '−';
    const jumps = [...container.querySelectorAll('[data-testid="ph-jump"]')];
    expect(jumps.map((j) => j.textContent)).toEqual(Array(5).fill(`${sign}${q.b}`));
    expect(jumps[4]!.className).toContain('ph-jumps__jump--missing');
    expect(text('ph-rule')).toBe(
      `Hvert tall er ${q.b} ${q.kind === 'add' ? 'mer' : 'mindre'} enn tallet før.`,
    );
    expect(text('ph-eq')).toBe(`${termsOf(q)[4]} ${sign} ${q.b} = ${nextOf(q)}`);
    expect(text('game-mascot')).toContain('Se på hoppene mellom tallene!');
    expect($('[data-testid="game-mascot"]')!.getAttribute('data-mood')).toBe('help');
    expect($('.ph-next')!.textContent).toBe('Skjønner!');
  });

  it('×2: picking "added instead of multiplied" names that mistake (en)', () => {
    const { questions } = render('en', 3);
    const i = questions.findIndex((q) => q.kind === 'mul');
    for (const q of questions.slice(0, i)) {
      pick(nextOf(q));
      act(() => ($('.ph-next') as HTMLButtonElement).click());
    }
    const q = questions[i]!;
    const t = termsOf(q);
    const added = t[4]! + (t[4]! - t[3]!);
    expect(q.options).toContain(added);
    pick(added);
    expect(text('ph-mistake')).toBe(`You added ${t[4]! - t[3]!}. Here each number is multiplied.`);
    expect(text('ph-eq')).toBe(`${t[4]} × ${q.b} = ${nextOf(q)}`);
  });

  it('shapes: each shape and button has a name, a miss boxes the block (fr)', () => {
    const { questions } = render('fr', 1);
    const i = questions.findIndex((q) => q.kind === 'shape');
    for (const q of questions.slice(0, i)) {
      pick(nextOf(q));
      act(() => ($('.ph-next') as HTMLButtonElement).click());
    }
    const q = questions[i]!;
    const names = ['cercle', 'carré', 'triangle', 'étoile'];
    const shown = [...container.querySelectorAll('[data-testid="ph-seq"] [role="img"]')];
    expect(shown.map((s) => s.getAttribute('aria-label'))).toEqual(termsOf(q).map((s) => names[s]));
    expect(text('ph-blank')).toBe('ce qui vient ensuite?');
    const buttons = [...container.querySelectorAll('.ph-option')].map((b) => b.textContent);
    expect(buttons).toEqual(names);
    pick(wrongOf(q));
    expect(text('ph-feedback')).toBe(`Pas tout à fait. La bonne réponse est ${names[nextOf(q)]}.`);
    expect(container.querySelectorAll('[data-testid="ph-block"]')).toHaveLength(Math.ceil(6 / q.a)); // ▲●● | ▲●●, or ●▲ | ●▲ | ●▲
    expect(text('ph-rule')).toBe(`Le motif se répète toutes les ${q.a} formes.`);
    expect(text('game-mascot')).toContain('Cherche la partie qui se répète\u202f!');
  });

  it('3-digit answers get the one-column-if-needed grid; small numbers and shapes do not (BUG-0028)', async () => {
    const { questions } = render('en', 5);
    let long = 0;
    let short = 0;
    for (const [i, q] of questions.entries()) {
      const grid = $('.ph-options')!;
      const want = q.kind !== 'shape' && Math.max(...q.options) >= 100;
      expect(grid.classList.contains('ph-options--long'), `question ${i}`).toBe(want);
      if (want) long++;
      else short++;
      now += 2000;
      pick(nextOf(q));
      act(() => ($('.ph-next') as HTMLButtonElement).click());
    }
    await settle();
    expect(long).toBeGreaterThan(0);
    expect(short).toBeGreaterThan(0);
  });

  it('a right answer: Otto cheers, no explanation, buttons locked', () => {
    const { questions } = render('en', 4);
    pick(nextOf(questions[0]!));
    expect($('[data-testid="game-mascot"]')!.getAttribute('data-mood')).toBe('cheer');
    expect($('[data-testid="ph-why"]')).toBeNull();
    expect(text('ph-feedback')).toBe('Right!');
    expect(
      [...container.querySelectorAll<HTMLButtonElement>('.ph-option')].every((b) => b.disabled),
    ).toBe(true);
  });
});

describe('PatternHuntApp: "too fast to count" line (ENH-0037)', () => {
  /** Answers every question right; the first `fast` in 100 ms, the rest in 2 s. */
  async function playFast(questions: Question[], fast: number) {
    for (const [i, q] of questions.entries()) {
      now += i < fast ? 100 : 2000;
      pick(nextOf(q));
      act(() => ($('.ph-next') as HTMLButtonElement).click());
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
    expect(line.nextElementSibling?.getAttribute('data-testid')).toBe('game-stars');
  });

  it('is not shown when every right answer counted', async () => {
    const { questions } = render('fr');
    await playFast(questions, 0);
    expect($('[data-testid="game-too-fast"]')).toBeNull();
  });
});

describe('PatternHuntApp: level 6 detective (ENH-0047)', () => {
  /** Answers right up to question `i` (exclusive). */
  function goTo(questions: Question[], i: number) {
    for (const q of questions.slice(0, i)) {
      pick(nextOf(q));
      act(() => ($('.ph-next') as HTMLButtonElement).click());
    }
  }
  /** "red striped circle", as en names a token of `q`. */
  const enName = (q: Question, token: number) =>
    `${COLOURS[colourOfToken(token)]} ${FILLS[fillsOf(q)[colourOfToken(token)]!]} ${
      SHAPES[shapeOfToken(token)]
    }`;

  it('shape and colour: every token is named by colour, fill and shape; a miss shows two rows (en)', () => {
    const { questions } = render('en', 6);
    const i = questions.findIndex((q) => q.kind === 'shape2');
    goTo(questions, i);
    const q = questions[i]!;
    const shown = [...container.querySelectorAll('[data-testid="ph-seq"] [role="img"]')];
    expect(shown.map((s) => s.getAttribute('aria-label'))).toEqual(
      termsOf(q).map((t) => enName(q, t)),
    );
    // Colour never alone: every drawn token carries its fill style.
    for (const svg of container.querySelectorAll('[data-testid="ph-seq"] svg'))
      expect(FILLS).toContain(svg.getAttribute('data-fill'));
    expect(text('ph-blank')).toBe('what comes next?');
    const buttons = [...container.querySelectorAll('.ph-option')].map((b) => b.textContent);
    expect(buttons).toEqual(q.options.map((t) => enName(q, t)));
    pick(wrongOf(q));
    expect(text('ph-feedback')).toBe(`Not quite. The right answer is ${enName(q, nextOf(q))}.`);
    expect(text('ph-shape-row-label')).toBe(`The shape repeats every ${q.a}`);
    expect(text('ph-colour-row-label')).toBe(`The colour repeats every ${q.b}`);
    const shapeRow = $('[data-testid="ph-shape-row"]')!;
    const colourRow = $('[data-testid="ph-colour-row"]')!;
    expect(shapeRow.querySelectorAll('[data-testid="ph-block"]')).toHaveLength(Math.ceil(6 / q.a));
    expect(colourRow.querySelectorAll('[data-testid="ph-block"]')).toHaveLength(Math.ceil(6 / q.b));
    const swatches = [...colourRow.querySelectorAll('[role="img"]')];
    expect(swatches).toHaveLength(6);
    expect(swatches[0]!.getAttribute('aria-label')).toMatch(/^(red|blue|green|yellow) solid$/);
    expect(text('ph-rule')).toBe('Shape and colour each repeat on their own.');
    expect(text('game-mascot')).toContain('Look for the part that repeats!');
  });

  it('names agree with the shape in fr ("étoile bleue rayée", "cercle bleu rayé")', () => {
    const fr = createI18n({ lng: 'fr', apps: [patternHunt] });
    const nb = createI18n({ lng: 'nb', apps: [patternHunt] });
    const t = fr.getFixedT('fr', 'app.pattern-hunt' as never) as never;
    const tn = nb.getFixedT('nb', 'app.pattern-hunt' as never) as never;
    const fills = [2, 1, 0, -1]; // red outline, blue striped, green solid
    const star = SHAPES.indexOf('star');
    const circle = SHAPES.indexOf('circle');
    expect(tokenName(t, tokenOf(star, 1), fills)).toBe('étoile bleue rayée');
    expect(tokenName(t, tokenOf(circle, 1), fills)).toBe('cercle bleu rayé');
    expect(tokenName(t, tokenOf(star, 2), fills)).toBe('étoile verte pleine');
    expect(tokenName(t, tokenOf(circle, 0), fills)).toBe('cercle rouge en contour');
    expect(tokenName(tn, tokenOf(circle, 1), fills)).toBe('blå stripete sirkel');
  });

  it('a missing term: "What is missing?", the "?" in the middle, both jumps next to the gap (nb)', async () => {
    const { questions, submit } = render('nb', 6);
    const i = questions.findIndex((q) => q.gap !== undefined);
    goTo(questions, i);
    const q = questions[i]!;
    expect(container.textContent).toContain('Hva mangler?');
    const items = [...container.querySelectorAll('[data-testid="ph-seq"] li')];
    expect(items).toHaveLength(6);
    expect(items.findIndex((li) => li.getAttribute('data-testid') === 'ph-blank')).toBe(q.gap);
    expect(text('ph-blank')).toBe('hva som mangler?');
    pick(wrongOf(q));
    expect(text('ph-blank')).toBe(String(nextOf(q)));
    const missing = [...container.querySelectorAll('[data-testid="ph-jump"]')].map(
      (j) => j.getAttribute('data-missing') === 'true',
    );
    expect(missing.flatMap((m, k) => (m ? [k] : []))).toEqual([q.gap! - 1, q.gap!]);
    expect(text('ph-eq')).toMatch(new RegExp(`= ${nextOf(q)}$`));
    expect(text('ph-gap-rule')).toBe('Hoppet på begge sider av hullet må passe med regelen.');
    act(() => ($('.ph-next') as HTMLButtonElement).click());
    // The round sends the gap, so the server checks the missing term.
    await play(questions, [], i + 1);
    const sent = (submit.mock.calls[0]![0] as { answers: { gap?: number }[] }).answers;
    expect(sent[i]!.gap).toBe(q.gap);
  });
});

describe('PatternHuntApp: round in progress for "Back to menu" (ENH-0053)', () => {
  it('false before the first answer, true after it, false on the result screen', async () => {
    const { questions } = render('en');
    expect(lastRound()).toBe(false);
    now += 2000;
    pick(nextOf(questions[0]!));
    expect(lastRound()).toBe(true);
    act(() => ($('.ph-next') as HTMLButtonElement).click());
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

describe('PatternHuntApp: "Got it" in the page flow (BUG-0022, BUG-0030)', () => {
  it('wrong: focus on the explanation, "Got it" right after it and the next Tab stop', () => {
    const { questions } = render('en');
    now += 2000;
    pick(wrongOf(questions[0]!));
    const gotIt = $('.ph-next') as HTMLButtonElement;
    expect(gotIt.textContent).toBe('Got it');
    expectWhyFocus(container, gotIt, 'How to think');
    // Feedback and Otto stay in the live region, above the explanation.
    const status = $('[role="status"]')!;
    expect(status.querySelector('[data-testid="ph-feedback"]')).not.toBeNull();
    expect(status.querySelector('[data-testid="game-mascot"]')).not.toBeNull();
    // "Got it" comes before the (locked) answers.
    const answers = $('[role="group"]')!;
    expect(gotIt.compareDocumentPosition(answers) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });

  it('right: "Next" as before (focused, below the answers, no explanation)', () => {
    const { questions } = render('en');
    now += 2000;
    pick(nextOf(questions[0]!));
    const next = $('.ph-next') as HTMLButtonElement;
    expect(next.textContent).toBe('Next');
    expectNextAfterAnswers(container, next);
  });
});

describe('PatternHuntApp: focus on "Try again" when saving fails (ENH-0056)', () => {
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
