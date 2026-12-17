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
const options = () => [...container.querySelectorAll<HTMLButtonElement>('.wt-option')];

const CATALOGS = { en, nb } as const;
type Lang = keyof typeof CATALOGS;
/** An option's accessible name: a capital, a country, or "Flag 2" for a flag (never the country). */
const label = (lang: Lang, q: Question, code: string) => {
  const cat = CATALOGS[lang];
  if (q.kind === 'countryToFlag') {
    return cat.flag.option.replace('{{n}}', String(q.options.indexOf(code) + 1));
  }
  return q.kind === 'capitalOf'
    ? cat.capital[code as keyof typeof cat.capital]
    : cat.country[code as keyof typeof cat.country];
};
const nameOf = (b: HTMLButtonElement) => b.getAttribute('aria-label') ?? b.textContent;
const country = (code: string) => en.country[code as 'NO'];
const capital = (code: string) => en.capital[code as 'NO'];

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
      .find((b) => nameOf(b) === label(lang, q, code))!
      .click(),
  );
}

describe('WorldTripApp (ENH-0045)', () => {
  it('plays a round in en: names on buttons, a wrong pick explained, codes sent', async () => {
    const { submit, questions } = render('en');
    for (const [i, q] of questions.entries()) {
      const prompt = $('[data-testid="wt-prompt"]')!.textContent;
      expect(prompt).toBe(
        {
          capitalOf: `What is the capital of ${country(q.country)}?`,
          countryOf: `${capital(q.country)} is the capital of ...?`,
          flagToCountry: 'Which country has this flag?',
          countryToFlag: `Which is the flag of ${country(q.country)}?`,
        }[q.kind],
      );
      expect(options().map(nameOf)).toEqual(q.options.map((o) => label('en', q, o)));
      now += 2000;
      const wrong = q.options.find((o) => o !== q.country)!;
      pick('en', q, i === 0 ? wrong : q.country);
      if (i === 0) {
        expect(['capitalOf', 'countryOf']).toContain(q.kind); // this seed; flags: see below
        expect($('[data-testid="wt-feedback"]')!.textContent).toBe(
          `Not quite. The right answer is ${label('en', q, q.country)}.`,
        );
        const why = $('[data-testid="wt-why"]')!.textContent!;
        expect(why).toContain(`${capital(q.country)} is the capital of ${country(q.country)}`);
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
    expect(options().map(nameOf)).toEqual(q.options.map((o) => label('nb', q, o)));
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
    // ENH-0054: "Try again" is the game's only button here; the host's "Back to menu" leaves.
    expect(Array.from(container.querySelectorAll('button'), (b) => b.textContent)).toEqual([
      'Try again',
    ]);
  });
});

describe('WorldTripApp: flags (ENH-0050)', () => {
  /** Plays right answers up to the first question of `kind`, then returns it. */
  function upTo(questions: Question[], kind: Question['kind']): Question {
    for (const q of questions) {
      if (q.kind === kind) return q;
      now += 2000;
      pick('en', q, q.country);
      act(() => ($('.wt-next') as HTMLButtonElement).click());
    }
    throw new Error(`no ${kind} question`);
  }

  it('half of every round are flag questions, both directions, on every level', () => {
    for (const level of [1, 2, 3, 4]) {
      const kinds = makeRound(level, seededRng(SEED)).map((q) => q.kind);
      expect(kinds.filter((k) => k === 'flagToCountry' || k === 'countryToFlag')).toHaveLength(5);
      expect(kinds).toContain('flagToCountry');
      expect(kinds).toContain('countryToFlag');
    }
  });

  it('countryToFlag: 4 flag buttons named "Flag n" only; a wrong pick shows both flags', () => {
    const { questions } = render('en');
    const q = upTo(questions, 'countryToFlag');
    const buttons = options();
    expect(buttons.map(nameOf)).toEqual(['Flag 1', 'Flag 2', 'Flag 3', 'Flag 4']);
    for (const b of buttons) {
      expect(b.textContent).toBe('');
      expect(b.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
      // Nothing in the button may say which country it is.
      for (const code of q.options) expect(b.outerHTML).not.toContain(country(code));
    }
    expect($('.wt-options')!.classList).toContain('wt-options--flags');
    const wrong = q.options.find((o) => o !== q.country)!;
    now += 2000;
    pick('en', q, wrong);
    expect($('[data-testid="wt-feedback"]')!.textContent).toBe(
      `Not quite. The right flag is number ${q.options.indexOf(q.country) + 1}.`,
    );
    const right = buttons[q.options.indexOf(q.country)]!;
    expect(right.dataset.state).toBe('right');
    expect(right.querySelectorAll('.wt-icon')).toHaveLength(1);
    const pair = $('[data-testid="wt-flag-pair"]')!;
    const imgs = [...pair.querySelectorAll('svg[role="img"]')].map((s) =>
      s.getAttribute('aria-label'),
    );
    expect(imgs).toEqual([`Right answer: ${country(q.country)}`, `You picked: ${country(wrong)}`]);
    const why = $('[data-testid="wt-why"]')!;
    expect(why.querySelector('[data-key="hint"]')!.textContent).toMatch(/^Look at /);
    expect(why.textContent).toContain(`${country(q.country)}: `);
    expect(why.textContent).toContain(`${country(wrong)}: `);
  });

  it('flagToCountry: the flag under the question does not name the country', () => {
    const { questions } = render('en');
    const q = upTo(questions, 'flagToCountry');
    const flag = $('.wt-question svg')!;
    expect(flag.getAttribute('role')).toBe('img');
    expect(flag.getAttribute('aria-label')).toBe('The flag to guess');
    expect($('.wt-question')!.textContent).not.toContain(country(q.country));
    expect(options().map(nameOf)).toEqual(q.options.map((o) => country(o)));
  });
});

describe('WorldTripApp: "Got it" in the page flow (BUG-0022, BUG-0030)', () => {
  it('wrong: focus on the explanation, "Got it" right after it and the next Tab stop', () => {
    const { questions } = render('en');
    const q = questions[0]!;
    now += 2000;
    pick(
      'en',
      q,
      q.options.find((o) => o !== q.country)!,
    );
    const gotIt = $('.wt-next') as HTMLButtonElement;
    expect(gotIt.textContent).toBe('Got it');
    expectWhyFocus(container, gotIt, 'Remember');
    // Feedback and Otto stay in the live region, above the explanation.
    const status = $('[role="status"]')!;
    expect(status.querySelector('[data-testid="wt-feedback"]')).not.toBeNull();
    expect(status.querySelector('[data-testid="game-mascot"]')).not.toBeNull();
    // "Got it" comes before the (locked) answers.
    const answers = $('[role="group"]')!;
    expect(gotIt.compareDocumentPosition(answers) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });

  it('right: "Next" as before (focused, below the answers, no explanation)', () => {
    const { questions } = render('en');
    const q = questions[0]!;
    now += 2000;
    pick('en', q, q.country);
    const next = $('.wt-next') as HTMLButtonElement;
    expect(next.textContent).toBe('Next');
    expectNextAfterAnswers(container, next);
  });
});

describe('WorldTripApp: focus on "Try again" when saving fails (ENH-0056)', () => {
  const tryAgain = () =>
    [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent === 'Try again',
    );

  it('first failure: focus is on "Try again"; a second failure puts it there again', async () => {
    const { submit, questions } = render('en');
    // Offline first, then a server error, then the save works.
    submit.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('INTERNAL'));
    for (const q of questions) {
      now += 2000;
      pick('en', q, q.country);
      act(() => ($('.wt-next') as HTMLButtonElement).click());
    }
    await settle();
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
