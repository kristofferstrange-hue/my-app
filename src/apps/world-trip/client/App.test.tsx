import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../../client/i18n';
import type { AppProgress, SubmitResultResponse } from '../../types';
import en from '../i18n/en.json';
import nb from '../i18n/nb.json';
import { makeRound, seededRng, type Question } from '../logic/questions';
import { worldTrip } from '../manifest';
import { worldTripResult, worldTripServer, type WorldTripData } from '../server';
import WorldTripApp from './App';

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
const options = () => [...container.querySelectorAll<HTMLButtonElement>('.wt-option')];

const CATALOGS = { en, nb } as const;
type Lang = keyof typeof CATALOGS;
const label = (lang: Lang, q: Question, code: string) => {
  const cat = CATALOGS[lang];
  return q.kind === 'capitalOf'
    ? cat.capital[code as keyof typeof cat.capital]
    : cat.country[code as keyof typeof cat.country];
};

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
}

/** ENH-0053: what the game last told the host about a round in progress. */
let roundInProgress = vi.fn<(active: boolean) => void>();
const lastRound = () => roundInProgress.mock.calls.at(-1)?.[0];

function render(locale: Lang, level = 1) {
  roundInProgress = vi.fn<(active: boolean) => void>();
  const start: AppProgress<WorldTripData> = { ...worldTripServer.initialProgress(), level };
  const submit = vi.fn(async (body: unknown): Promise<SubmitResultResponse<WorldTripData>> => {
    const { next, xpAwarded } = worldTripServer.applyResult(
      start,
      worldTripResult.parse(body),
      new Date(),
    );
    return { progress: next, xpAwarded };
  });
  const i18n = createI18n({ lng: locale, apps: [worldTrip] });
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <WorldTripApp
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

function pick(lang: Lang, q: Question, code: string) {
  act(() =>
    options()
      .find((b) => b.textContent === label(lang, q, code))!
      .click(),
  );
}

describe('WorldTripApp (ENH-0045)', () => {
  it('plays a round in en: names on buttons, a wrong pick explained, codes sent', async () => {
    const { submit, questions } = render('en');
    for (const [i, q] of questions.entries()) {
      const prompt = $('[data-testid="wt-prompt"]')!.textContent;
      if (q.kind === 'capitalOf') {
        expect(prompt).toBe(`What is the capital of ${en.country[q.country as 'NO']}?`);
      } else {
        expect(prompt).toBe(`${en.capital[q.country as 'NO']} is the capital of ...?`);
      }
      expect(options().map((b) => b.textContent)).toEqual(q.options.map((o) => label('en', q, o)));
      now += 2000;
      const wrong = q.options.find((o) => o !== q.country)!;
      pick('en', q, i === 0 ? wrong : q.country);
      if (i === 0) {
        expect($('[data-testid="wt-feedback"]')!.textContent).toBe(
          `Not quite. The right answer is ${label('en', q, q.country)}.`,
        );
        const why = $('[data-testid="wt-why"]')!.textContent!;
        expect(why).toContain(
          `${en.capital[q.country as 'NO']} is the capital of ${en.country[q.country as 'NO']}`,
        );
        expect(why).toContain(`You picked ${label('en', q, wrong)}`);
        expect($('[data-testid="wt-card"]')!.querySelectorAll('li')).toHaveLength(2);
        act(() => ($('.wt-next') as HTMLButtonElement).click());
      } else {
        expect($('[data-testid="wt-why"]')).toBeNull();
        act(() => ($('.wt-next') as HTMLButtonElement).click());
      }
    }
    await settle();
    expect(submit).toHaveBeenCalledTimes(1);
    const body = submit.mock.calls[0]![0] as { answers: { country: string; chosen: string }[] };
    expect(body.answers.map((a) => a.country)).toEqual(questions.map((q) => q.country));
    expect($('h2')!.textContent).toBe('You got 9 of 10');
    expect($('[data-testid="wt-xp"]')!.textContent).toContain('+104 XP');
  });

  it('shows "too fast to count" when right answers came too fast (ENH-0037)', async () => {
    const { questions } = render('en');
    for (const [i, q] of questions.entries()) {
      now += i < 3 ? 100 : 2000;
      pick('en', q, q.country);
      act(() => ($('.wt-next') as HTMLButtonElement).click());
    }
    await settle();
    expect($('[data-testid="game-too-fast"]')!.textContent).toContain('3 answers were too fast');
  });

  it('shows nb names (our own, e.g. Helsingfors)', () => {
    const { questions } = render('nb');
    const q = questions[0]!;
    expect(options().map((b) => b.textContent)).toEqual(q.options.map((o) => label('nb', q, o)));
    expect($('.wt-badge')!.textContent).toBe('Nivå 1');
  });
});

describe('WorldTripApp: round in progress for "Back to menu" (ENH-0053)', () => {
  it('false before the first answer, true after it, false on the result screen', async () => {
    const { questions } = render('en');
    expect(lastRound()).toBe(false);
    for (const [i, q] of questions.entries()) {
      now += 2000;
      pick('en', q, q.country);
      if (i === 0) expect(lastRound()).toBe(true);
      act(() => ($('.wt-next') as HTMLButtonElement).click());
    }
    await settle();
    expect($('h2')!.textContent).toBe('You got 10 of 10');
    expect(lastRound()).toBe(false);
  });

  it('true on the "could not save" screen', async () => {
    const { submit, questions } = render('en');
    submit.mockRejectedValueOnce(new Error('offline'));
    for (const q of questions) {
      now += 2000;
      pick('en', q, q.country);
      act(() => ($('.wt-next') as HTMLButtonElement).click());
    }
    await settle();
    expect($('[role="alert"]')).not.toBeNull();
    expect(lastRound()).toBe(true);
  });
});
