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

function render(locale: 'en' | 'nb' | 'fr', level = 3) {
  const start: AppProgress<MathData> = { ...mathServer.initialProgress(), level };
  const submit = vi.fn(async (body: unknown): Promise<SubmitResultResponse<MathData>> => {
    const { next, xpAwarded } = mathServer.applyResult(start, mathResult.parse(body), new Date());
    return { progress: next, xpAwarded };
  });
  const i18n = createI18n({ lng: locale, apps: [math] });
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <MathApp locale={locale} progress={start} submitResult={submit} exit={vi.fn()} />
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
