import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../../client/i18n';
import type { AppProgress, SubmitResultResponse } from '../../types';
import { handAngles, sameTime } from '../logic/clock';
import { digitalTime, faceTime, is24Hour } from '../logic/digital';
import { makeMatchRound } from '../logic/match';
import { makeRound, seededRng, type Question } from '../logic/questions';
import { makeSetRound, startTime } from '../logic/set';
import { timeInWords } from '../logic/wording';
import { tellTime } from '../manifest';
import type { TrickyTime } from '../logic/tricky';
import {
  initialData,
  tellTimeResult,
  tellTimeServer,
  type TellTimeData,
  type TellTimeMode,
  type TellTimeResult,
} from '../server';
import { AnalogClock, hourLabelSide } from './AnalogClock';
import TellTimeApp from './App';
import { Explanation, explanationSentences } from './Explanation';
import { expectWhyFocus } from '../../../client/components/game/test-helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SEED = 1_700_000_000_000;
const START: AppProgress<TellTimeData> = {
  xp: 0,
  level: 2,
  data: initialData(),
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(SEED);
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
const options = () => [...container.querySelectorAll<HTMLButtonElement>('.tt-option')];
const clock = () => $('svg.tt-clock')!;

function buttonByText(text: string): HTMLButtonElement {
  const found = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (b) => b.textContent === text,
  );
  if (!found) throw new Error(`no button "${text}"`);
  return found;
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
}

/** ENH-0053: what the game last told the host about a round in progress. */
let roundInProgress = vi.fn<(active: boolean) => void>();
const lastRound = () => roundInProgress.mock.calls.at(-1)?.[0];

function render(
  locale: 'en' | 'nb' | 'fr',
  submitResult: (r: unknown) => Promise<SubmitResultResponse<TellTimeData>>,
  exit = vi.fn(),
  progress: AppProgress<TellTimeData> = START,
  /** ENH-0011: the mode to pick on the start screen; `null` stays on the picker. */
  mode: TellTimeMode | null = 'read-clock',
) {
  roundInProgress = vi.fn<(active: boolean) => void>();
  const i18n = createI18n({ lng: locale, apps: [tellTime] });
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <TellTimeApp
          locale={locale}
          progress={progress}
          submitResult={submitResult as never}
          exit={exit}
          setRoundInProgress={roundInProgress}
        />
      </I18nextProvider>,
    ),
  );
  if (mode)
    act(() =>
      $(`[data-testid="tt-mode-${mode}"]`)!.dispatchEvent(
        new MouseEvent('click', { bubbles: true }),
      ),
    );
  return { exit };
}

/**
 * A fake host that runs the real server reducer (ENH-0032: the server decides level and tricky
 * times), keeping the progress between rounds like AppHost does.
 */
function realServer(start: AppProgress<TellTimeData>) {
  let progress = start;
  return vi.fn(async (body: unknown) => {
    const out = tellTimeServer.applyResult(progress, tellTimeResult.parse(body), new Date(SEED));
    progress = out.next;
    return { progress: out.next, xpAwarded: out.xpAwarded };
  });
}

/** Controls `Date.now`, so each answer takes exactly `ms` (the clock only moves when told). */
function fakeClock() {
  let now = SEED;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  return { tick: (ms: number) => (now += ms) };
}

/** The question on screen, read from the clock's minute/hour angles and the options. */
function currentTime(): { h: number; m: number } {
  const hour = Number(clock().getAttribute('data-hour-angle'));
  const minute = Number(clock().getAttribute('data-minute-angle'));
  return { h: Math.floor(hour / 30) || 12, m: minute / 6 };
}

/**
 * Plays the round on screen: `rightCount` right answers first, then wrong ones, each taking
 * `ms`. Returns the times asked and whether each showed the try-again tag.
 */
async function playRound(
  locale: 'en' | 'nb' | 'fr',
  rightCount: number,
  ms: number,
  tick: (ms: number) => void,
) {
  const asked: { time: { h: number; m: number }; retry: boolean; nudge: boolean }[] = [];
  for (let i = 0; i < 10; i++) {
    const time = currentTime();
    const words = timeInWords(time, locale);
    const retry = $('[data-testid="tt-retry"]') !== null;
    tick(ms);
    const target = options().find((b) =>
      i < rightCount ? b.textContent === words : b.textContent !== words,
    )!;
    act(() => target.click());
    asked.push({ time, retry, nudge: $('[data-testid="tt-nudge"]') !== null });
    act(() => (container.querySelector('.tt-next') as HTMLButtonElement).click());
  }
  await settle();
  return asked;
}

describe('AnalogClock', () => {
  it('renders 12 numbers and the hands at the given angles, named without the time', () => {
    act(() => root.render(<AnalogClock time={{ h: 3, m: 30 }} label="Analog clock" />));
    const svg = clock();
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Analog clock');
    expect([...svg.querySelectorAll('text')].map((t) => t.textContent)).toEqual(
      Array.from({ length: 12 }, (_, i) => String(i + 1)),
    );
    const { hour, minute } = handAngles({ h: 3, m: 30 });
    expect(svg.getAttribute('data-hour-angle')).toBe(String(hour));
    expect(svg.querySelector('.tt-clock__hour')!.getAttribute('transform')).toBe(
      `rotate(105 100 100)`,
    );
    expect(svg.querySelector('.tt-clock__minute')!.getAttribute('transform')).toBe(
      `rotate(${minute} 100 100)`,
    );
    // Hour hand is shorter than the minute hand.
    const len = (sel: string) => {
      const l = svg.querySelector(sel)!;
      return Number(l.getAttribute('y1')) - Number(l.getAttribute('y2'));
    };
    expect(len('.tt-clock__hour')).toBeLessThan(len('.tt-clock__minute'));
    expect(svg.textContent).not.toMatch(/half|halv|3:30/);
    expect(svg.querySelector('.tt-clock__label')).toBeNull();
    expect(svg.querySelector('.tt-clock__glow')).toBeNull();
  });

  it('highlights both hands with a glow and a word on each when asked (ENH-0013)', () => {
    act(() =>
      root.render(
        <AnalogClock
          time={{ h: 3, m: 30 }}
          label="Analog clock"
          highlight={{ hour: 'hour', minute: 'minutes' }}
        />,
      ),
    );
    const svg = clock();
    expect(svg.getAttribute('aria-label')).toBe('Analog clock');
    expect(svg.getAttribute('data-highlight')).toBe('true');
    expect(svg.querySelectorAll('.tt-clock__glow')).toHaveLength(2);
    const hourLabel = svg.querySelector('.tt-clock__label--hour')!;
    const minuteLabel = svg.querySelector('.tt-clock__label--minute')!;
    expect(hourLabel.textContent).toBe('hour');
    expect(minuteLabel.textContent).toBe('minutes');
    // Each word sits on its own hand: the group turns with the hand.
    expect(hourLabel.parentElement!.getAttribute('transform')).toBe('rotate(105 100 100)');
    expect(minuteLabel.parentElement!.getAttribute('transform')).toBe('rotate(180 100 100)');
  });

  it('moves the hour word beside its hand when the hands are close', () => {
    expect(hourLabelSide(0, 0)).toBe(-14);
    expect(hourLabelSide(90, 100)).toBe(-14);
    expect(hourLabelSide(100, 90)).toBe(14);
    expect(hourLabelSide(355, 0)).toBe(-14);
    expect(hourLabelSide(105, 180)).toBe(0);
  });
});

describe('Explanation', () => {
  it('shows the mascot slot only when a mascot is given', () => {
    const i18n = createI18n({ lng: 'en', apps: [tellTime] });
    const t = i18n.getFixedT('en', 'app.tell-time' as never) as unknown as (k: string) => string;
    act(() => root.render(<Explanation time={{ h: 3, m: 25 }} locale="en" t={t} />));
    expect($('[data-slot="mascot"]')).toBeNull();
    act(() =>
      root.render(
        <Explanation
          time={{ h: 3, m: 25 }}
          locale="en"
          t={t}
          mascot={<span data-testid="otto">Otto</span>}
        />,
      ),
    );
    expect($('[data-slot="mascot"] [data-testid="otto"]')).not.toBeNull();
    expect($('[data-testid="tt-why-rule"]')!.textContent).toBe(
      'The long hand has gone 25 minutes past the 12. We say twenty-five past three.',
    );
  });
});

describe('Explanation in French (ENH-0041)', () => {
  const frT = () =>
    createI18n({ lng: 'fr', apps: [tellTime] }).getFixedT(
      'fr',
      'app.tell-time' as never,
    ) as unknown as (k: string, o?: Record<string, unknown>) => string;

  it.each([
    [
      { h: 3, m: 15 },
      'La petite aiguille montre l’heure. Elle est entre le 3 et le 4, plus près du 3.',
      'La grande aiguille montre les minutes. Elle pointe sur le 3.',
      'La grande aiguille sur le 3 veut dire qu’un quart d’heure est passé. On dit trois heures et quart.',
    ],
    [
      { h: 3, m: 45 },
      'La petite aiguille montre l’heure. Elle est entre le 3 et le 4, plus près du 4.',
      'La grande aiguille montre les minutes. Elle pointe sur le 9.',
      'La grande aiguille sur le 9 veut dire qu’il reste un quart d’heure avant l’heure suivante. On dit quatre heures moins le quart.',
    ],
    [
      { h: 3, m: 59 },
      'La petite aiguille montre l’heure. Elle est entre le 3 et le 4, plus près du 4.',
      'La grande aiguille montre les minutes. Elle est entre le 11 et le 12.',
      'Il manque encore 1 minute à la grande aiguille pour arriver au 12. On dit quatre heures moins une.',
    ],
    [
      { h: 12, m: 0 },
      'La petite aiguille montre l’heure. Elle pointe sur le 12.',
      'La grande aiguille montre les minutes. Elle pointe tout en haut, sur le 12.',
      'Quand la grande aiguille est sur le 12, c’est l’heure pile. On dit douze heures.',
    ],
    [
      { h: 3, m: 7 },
      'La petite aiguille montre l’heure. Elle est entre le 3 et le 4, plus près du 3.',
      'La grande aiguille montre les minutes. Elle est entre le 1 et le 2.',
      'La grande aiguille a avancé de 7 minutes après le 12. On dit trois heures sept.',
    ],
  ])('%o names the hands and the French rule', (time, hour, minute, rule) => {
    const text = explanationSentences(time, 'fr', frT() as never);
    expect([text.hour, text.minute, text.rule]).toEqual([hour, minute, rule]);
  });
});

describe('TellTimeApp', () => {
  const round: Question[] = makeRound(2, seededRng(SEED));

  it('plays a round of 10 in nb and sends what happened; the server decides the score', async () => {
    const submit = vi.fn(async (r: unknown) => {
      const right = (r as TellTimeResult).answers.filter((a) => sameTime(a, a.chosen)).length;
      return {
        xpAwarded: right * 10,
        progress: { ...START, xp: right * 10, level: right >= 8 ? 3 : 2 },
      };
    });
    const { exit } = render('nb', submit);

    for (let i = 0; i < 10; i++) {
      const q = round[i]!;
      expect($('[data-testid="tt-progress"]')!.textContent).toBe(`Spørsmål ${i + 1} av 10`);
      expect(clock().getAttribute('aria-label')).toBe('Analog klokke');
      expect(clock().getAttribute('data-minute-angle')).toBe(String(handAngles(q.time).minute));
      const buttons = options();
      expect(buttons).toHaveLength(4);
      expect(new Set(buttons.map((b) => b.textContent)).size).toBe(4);
      expect(buttons.map((b) => b.textContent)).toContain(timeInWords(q.time, 'nb'));

      // Before an answer nothing hints at it: no explanation, no labels on the hands.
      expect($('[data-testid="tt-why"]')).toBeNull();
      expect(clock().getAttribute('data-highlight')).toBeNull();

      // Right on all but the last question.
      const target = i < 9 ? q.time : q.options.find((o) => !sameTime(o, q.time))!;
      act(() => buttonByText(timeInWords(target, 'nb')).click());
      expect(options().every((b) => b.disabled)).toBe(true);
      const feedback = $('[data-testid="tt-feedback"]')!;
      const status = $('[role="status"]')!;
      expect(status.getAttribute('aria-live')).toBe('polite');
      if (i < 9) {
        expect(feedback.textContent).toBe('Riktig!');
        // A right answer gets no explanation.
        expect($('[data-testid="tt-why"]')).toBeNull();
        expect(clock().getAttribute('data-highlight')).toBeNull();
      } else {
        expect(feedback.textContent).toBe(
          `Ikke helt. Riktig svar er: ${timeInWords(q.time, 'nb')}`,
        );
        expect(container.querySelector('.tt-option--wrong')!.textContent).toBe(
          timeInWords(target, 'nb'),
        );
        // ENH-0013: the explanation is inside the polite live region, the hands are labelled.
        const why = status.querySelector('[data-testid="tt-why"]')!;
        const nbT = createI18n({ lng: 'nb', apps: [tellTime] }).getFixedT(
          'nb',
          'app.tell-time' as never,
        );
        const text = explanationSentences(q.time, 'nb', nbT as never);
        expect(why.textContent).toBe(`Slik leser du klokka${text.hour}${text.minute}${text.rule}`);
        expect(clock().getAttribute('data-highlight')).toBe('true');
        expect(clock().querySelector('.tt-clock__label--hour')!.textContent).toBe('time');
        expect(clock().querySelector('.tt-clock__label--minute')!.textContent).toBe('minutter');
        expect(clock().getAttribute('aria-label')).toBe('Analog klokke');
      }
      expect(feedback.querySelector('svg.tt-icon')).not.toBeNull();
      expect(container.querySelector('.tt-option--right')!.textContent).toBe(
        timeInWords(q.time, 'nb'),
      );
      // After a wrong answer the kid moves on with "Got it" (it does not move on by itself).
      // Focus: "Next" after a right answer; the explanation after a wrong one (BUG-0022).
      const next = buttonByText(i < 9 ? 'Neste' : 'Skjønner!');
      if (i < 9) expect(document.activeElement).toBe(next);
      else expectWhyFocus(container, next, 'Slik leser du klokka');
      if (i === 9) {
        await settle();
        expect(submit).not.toHaveBeenCalled();
        expect($('[data-testid="tt-why"]')).not.toBeNull();
      }
      act(() => next.click());
    }
    await settle();

    expect(submit).toHaveBeenCalledTimes(1);
    const sent = submit.mock.calls[0]![0] as TellTimeResult;
    expect(sent.answers).toHaveLength(10);
    expect(sent.answers[0]).toEqual({
      h: round[0]!.time.h,
      m: round[0]!.time.m,
      chosen: round[0]!.time,
      ms: 0,
    });
    // What happened only, never a score. ENH-0011: plus the mode, so the server knows the range.
    expect(Object.keys(sent)).toEqual(['mode', 'answers']);
    expect(sent.mode).toBe('read-clock');

    expect($('h2')!.textContent).toBe('Du fikk 9 av 10');
    expect(container.textContent).toContain('+90 XP');
    expect(container.textContent).toContain('Nytt nivå! Du er nå på nivå 3.');
    act(() => buttonByText('Tilbake til startsiden').click());
    expect(exit).toHaveBeenCalled();
  });

  it('shows an error with "Try again" when saving fails, and retries the same round', async () => {
    const submit = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ xpAwarded: 100, progress: { ...START, xp: 100 } });
    render('en', submit);
    for (let i = 0; i < 10; i++) {
      act(() => buttonByText(timeInWords(round[i]!.time, 'en')).click());
      act(() => buttonByText(i < 9 ? 'Next' : 'See my result').click());
    }
    await settle();
    expect($('[role="alert"]')!.textContent).toBe("We couldn't save your result.");
    // ENH-0054: "Try again" is the game's only button here; the host's "Back to menu" leaves.
    expect(Array.from(container.querySelectorAll('button'), (b) => b.textContent)).toEqual([
      'Try again',
    ]);
    act(() => buttonByText('Try again').click());
    await settle();
    expect(submit).toHaveBeenCalledTimes(2);
    expect(submit.mock.calls[1]![0]).toEqual(submit.mock.calls[0]![0]);
    expect($('h2')!.textContent).toBe('You got 10 of 10');

    act(() => buttonByText('Play again').click());
    expect($('[data-testid="tt-progress"]')!.textContent).toBe('Question 1 of 10');
  });

  it('ENH-0053: tells the host when a round is in progress (also on the error screen)', async () => {
    const submit = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ xpAwarded: 100, progress: { ...START, xp: 100 } });
    render('en', submit);
    expect(lastRound()).toBe(false);
    for (let i = 0; i < 10; i++) {
      act(() => buttonByText(timeInWords(round[i]!.time, 'en')).click());
      if (i === 0) expect(lastRound()).toBe(true);
      act(() => buttonByText(i < 9 ? 'Next' : 'See my result').click());
    }
    await settle();
    expect($('[role="alert"]')).not.toBeNull();
    expect(lastRound()).toBe(true);
    act(() => buttonByText('Try again').click());
    await settle();
    expect($('h2')!.textContent).toBe('You got 10 of 10');
    expect(lastRound()).toBe(false);
    act(() => buttonByText('Play again').click());
    expect(lastRound()).toBe(false);
  });

  it('wrong answer in en: explanation, "Got it" by keyboard focus, then the next question', () => {
    render('en', vi.fn());
    const q = round[0]!;
    const wrong = q.options.find((o) => !sameTime(o, q.time))!;
    act(() => buttonByText(timeInWords(wrong, 'en')).click());

    const why = $('[data-testid="tt-why"]')!;
    expect(why.querySelector('.tt-why__title')!.textContent).toBe('How to read it');
    const items = [...why.querySelectorAll('li')].map((li) => li.textContent);
    expect(items[0]).toMatch(/^The short hand shows the hour\. It /);
    expect(items[1]).toMatch(/^The long hand shows the minutes\. It /);
    expect($('[data-testid="tt-why-rule"]')!.textContent).toContain(timeInWords(q.time, 'en'));
    expect(clock().querySelector('.tt-clock__label--hour')!.textContent).toBe('hour');
    expect(clock().querySelector('.tt-clock__label--minute')!.textContent).toBe('minutes');

    const gotIt = buttonByText('Got it');
    expect(gotIt.className).toContain('tt-button');
    // BUG-0022: focus on "How to read it"; "Got it" is the next Tab stop, right after it.
    expectWhyFocus(container, gotIt, 'How to read it');
    expect(container.textContent).not.toContain('Next');
    act(() => gotIt.click());

    expect($('[data-testid="tt-progress"]')!.textContent).toBe('Question 2 of 10');
    expect($('[data-testid="tt-why"]')).toBeNull();
    expect(clock().getAttribute('data-highlight')).toBeNull();
    expect(document.activeElement).toBe($('.tt-question'));
  });
});

describe('TellTimeApp in French (ENH-0041)', () => {
  it('plays a round: French options, feedback, explanation, hand labels and result', async () => {
    const round = makeRound(2, seededRng(SEED));
    const submit = vi.fn(async () => ({ xpAwarded: 80, progress: { ...START, xp: 80 } }));
    render('fr', submit);
    expect(clock().getAttribute('aria-label')).toBe('Horloge à aiguilles');
    expect($('[data-testid="tt-progress"]')!.textContent).toBe('Question 1 sur 10');
    for (let i = 0; i < 10; i++) {
      const q = round[i]!;
      expect(options().map((b) => b.textContent)).toContain(timeInWords(q.time, 'fr'));
      const target = i < 9 ? q.time : q.options.find((o) => !sameTime(o, q.time))!;
      act(() => buttonByText(timeInWords(target, 'fr')).click());
      const feedback = $('[data-testid="tt-feedback"]')!.textContent;
      if (i < 9) {
        expect(feedback).toBe('C’est juste\u202f!');
        act(() => buttonByText('Suivant').click());
      } else {
        expect(feedback).toBe(
          `Pas tout à fait. La bonne réponse est\u00a0: ${timeInWords(q.time, 'fr')}`,
        );
        expect($('[data-testid="tt-why"]')!.textContent).toContain('Comment lire l’heure');
        expect(clock().querySelector('.tt-clock__label--hour')!.textContent).toBe('heures');
        expect(clock().querySelector('.tt-clock__label--minute')!.textContent).toBe('minutes');
        act(() => buttonByText('J’ai compris').click());
      }
    }
    await settle();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Tu as 9 sur 10');
    expect(container.textContent).not.toMatch(/You got|Not quite|Next/);
  });
});

describe('TellTimeApp adapts (ENH-0032)', () => {
  const at = (level: number, data: Partial<TellTimeData> = {}, xp = 500) => ({
    xp,
    level,
    data: { ...initialData(), ...data },
  });
  const levelLine = () => $('[data-testid="tt-level-line"]')?.textContent ?? null;
  const practise = () =>
    [...container.querySelectorAll('[data-testid="tt-practise"] li')].map((li) => li.textContent);

  it('9 right on level 2: "one more" line, the wrong time under "Let\'s practise these again"', async () => {
    const { tick } = fakeClock();
    const start = at(2);
    render('en', realServer(start), vi.fn(), start);
    const asked = await playRound('en', 9, 2500, tick);
    expect($('h2')!.textContent).toBe('You got 9 of 10');
    expect(levelLine()).toBe('Great round! One more like that and you reach level 3.');
    expect($('[data-testid="tt-practise"] h3')!.textContent).toBe("Let's practise these again");
    const t = asked[9]!.time;
    expect(practise()).toEqual([
      `${timeInWords(t, 'en')} (${t.h}:${String(t.m).padStart(2, '0')})`,
    ]);
    expect($('[data-testid="tt-learned"]')).toBeNull();
  });

  it('a second good round moves up with the "Level up!" line; none wrong: no practise block', async () => {
    const { tick } = fakeClock();
    const start = at(2, { goodRounds: 1 });
    render('nb', realServer(start), vi.fn(), start);
    await playRound('nb', 10, 2500, tick);
    expect(levelLine()).toBe('Nytt nivå! Du er nå på nivå 3.');
    expect($('[data-testid="tt-practise"]')).toBeNull();
  });

  it('two hard rounds on level 3: kind drop-back line in en and nb, XP kept', async () => {
    for (const [locale, text] of [
      [
        'en',
        "Let's practise half hours a bit more. You're on level 2 now, and you keep all your XP.",
      ],
      [
        'nb',
        'La oss øve litt mer på halvtimer. Du er på nivå 2 nå, og du beholder alle poengene dine.',
      ],
    ] as const) {
      const { tick } = fakeClock();
      const start = at(3, { hardRounds: 1 });
      const submit = realServer(start);
      render(locale, submit, vi.fn(), start);
      await playRound(locale, 3, 2500, tick);
      expect(levelLine()).toBe(text);
      const saved = await submit.mock.results[0]!.value;
      expect(saved.progress.level).toBe(2);
      // 3 right in a row: 30 + 2 streak bonus (ENH-0012).
      expect(saved.progress.xp).toBe(start.xp + 32);
      expect(practise()).toHaveLength(7);
      act(() => root.unmount());
      root = createRoot(container);
    }
  });

  it('level 1, two hard rounds: the encouraging line', async () => {
    const { tick } = fakeClock();
    const start = at(1, { hardRounds: 1 });
    render('en', realServer(start), vi.fn(), start);
    await playRound('en', 0, 2500, tick);
    expect(levelLine()).toBe("Good practice! Let's keep going.");
  });

  it('answers under 300 ms do not count: 10 fast right answers are not a good round', async () => {
    const { tick } = fakeClock();
    const start = at(2);
    render('en', realServer(start), vi.fn(), start);
    await playRound('en', 10, 100, tick);
    expect($('h2')!.textContent).toBe('You got 10 of 10');
    expect(levelLine()).toBe('You stay on level 2. Keep practising!');
  });

  it('the second rushed wrong answer shows "Take your time" once, in the live region', async () => {
    const { tick } = fakeClock();
    const start = at(2);
    render('en', realServer(start), vi.fn(), start);
    const asked = await playRound('en', 0, 900, tick);
    expect(asked.map((a) => a.nudge)).toEqual([
      false,
      true,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it('nudge text and place: inside role=status, before "How to read it", Got it after it', () => {
    const { tick } = fakeClock();
    render('nb', vi.fn(), vi.fn(), at(2));
    for (let i = 0; i < 2; i++) {
      const words = timeInWords(currentTime(), 'nb');
      tick(500);
      act(() =>
        options()
          .find((b) => b.textContent !== words)!
          .click(),
      );
      if (i === 0) act(() => buttonByText('Skjønner!').click());
    }
    const status = $('[role="status"]')!;
    const nudge = status.querySelector('[data-testid="tt-nudge"]')!;
    expect(nudge.textContent).toBe('Ta den tiden du trenger. Se på den korte viseren først.');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(
      nudge.compareDocumentPosition(status.querySelector('[data-testid="tt-why"]')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expectWhyFocus(container, buttonByText('Skjønner!'));
  });

  it('slow wrong answers never nudge', async () => {
    const { tick } = fakeClock();
    render('en', realServer(at(2)), vi.fn(), at(2));
    const asked = await playRound('en', 0, 2000, tick);
    expect(asked.some((a) => a.nudge)).toBe(false);
  });

  it('tricky times come back tagged "Let\'s try this one again" and can be learned', async () => {
    const { tick } = fakeClock();
    const tricky: TrickyTime[] = [
      { h: 3, m: 30, need: 2, right: 1, due: 1 },
      { h: 8, m: 0, need: 2, right: 0, due: 1 },
    ];
    const start = at(2, { tricky, rounds: 0 });
    render('en', realServer(start), vi.fn(), start);
    const asked = await playRound('en', 10, 2500, tick);
    const tagged = asked.filter((a) => a.retry).map((a) => a.time);
    expect(tagged).toEqual(
      expect.arrayContaining([
        { h: 3, m: 30 },
        { h: 8, m: 0 },
      ]),
    );
    expect(tagged).toHaveLength(2);
    // 3:30 had one right already: learned now. 8:00 needs one more round.
    expect($('[data-testid="tt-learned"]')!.textContent).toBe('You learned 1 tricky time!');
  });

  it("tag text in nb, and the next round asks this round's wrong times again (play again)", async () => {
    const { tick } = fakeClock();
    const start = at(2);
    render('nb', realServer(start), vi.fn(), start);
    const first = await playRound('nb', 7, 2500, tick);
    const wrongTimes = first.slice(7).map((a) => a.time);
    act(() => buttonByText('Spill igjen').click());
    expect($('[data-testid="tt-progress"]')!.textContent).toBe('Spørsmål 1 av 10');
    const second = await playRound('nb', 10, 2500, tick);
    const tagged = second.filter((a) => a.retry).map((a) => a.time);
    expect(tagged).toHaveLength(3);
    expect(wrongTimes).toEqual(expect.arrayContaining(tagged));
  });

  it('shows the tag as visible text on the question', () => {
    fakeClock();
    const start = at(2, { tricky: [{ h: 3, m: 30, need: 2, right: 0, due: 1 }] });
    render('nb', vi.fn(), vi.fn(), start);
    // Find the tagged question by playing through right answers until it shows.
    for (let i = 0; i < 10; i++) {
      const tag = $('[data-testid="tt-retry"]');
      if (tag) {
        expect(tag.textContent).toBe('Den prøver vi igjen');
        expect(currentTime()).toEqual({ h: 3, m: 30 });
        return;
      }
      const words = timeInWords(currentTime(), 'nb');
      act(() => buttonByText(words).click());
      act(() => buttonByText('Neste').click());
    }
    throw new Error('the tricky time was not asked');
  });
});

describe('TellTimeApp points, streaks and stars (ENH-0012)', () => {
  const at = (level: number, data: Partial<TellTimeData> = {}, xp = 500) => ({
    xp,
    level,
    data: { ...initialData(), ...data },
  });
  const text = (testId: string) => $(`[data-testid="${testId}"]`)?.textContent ?? null;

  /** Answers one question right or wrong after `ms`; returns the streak text (or null). */
  function answer(right: boolean, ms: number, tick: (ms: number) => void, locale: 'en' | 'nb') {
    const words = timeInWords(currentTime(), locale);
    tick(ms);
    act(() =>
      options()
        .find((b) => (right ? b.textContent === words : b.textContent !== words))!
        .click(),
    );
    const streak = $('[role="status"] [data-testid="game-streak"]');
    const shown = streak?.textContent ?? null;
    act(() => (container.querySelector('.tt-next') as HTMLButtonElement).click());
    return shown;
  }

  it('"3 in a row!" from the 3rd right answer, in the live region; a wrong answer hides it', () => {
    const { tick } = fakeClock();
    render('en', vi.fn(), vi.fn(), at(2));
    const seen = [true, true, true, true, false, true, true, true].map((r) =>
      answer(r, 2500, tick, 'en'),
    );
    expect(seen).toEqual([
      null,
      null,
      '3 in a row!',
      '4 in a row!',
      null,
      null,
      null,
      '3 in a row!',
    ]);
  });

  it('nb text, and it sits on the feedback line next to "Riktig!"', () => {
    const { tick } = fakeClock();
    render('nb', vi.fn(), vi.fn(), at(2));
    for (let i = 0; i < 2; i++) answer(true, 2500, tick, 'nb');
    const words = timeInWords(currentTime(), 'nb');
    tick(2500);
    act(() => buttonByText(words).click());
    const feedback = $('[data-testid="tt-feedback"]')!;
    expect(feedback.querySelector('[data-testid="game-streak"]')!.textContent).toBe('3 på rad!');
    expect(feedback.textContent).toBe('Riktig!3 på rad!');
  });

  it('answers under 300 ms do not grow the streak', () => {
    const { tick } = fakeClock();
    render('en', vi.fn(), vi.fn(), at(2));
    const seen = [0, 1, 2, 3].map(() => answer(true, 100, tick, 'en'));
    expect(seen).toEqual([null, null, null, null]);
  });

  it('a perfect round: 3 stars, "+116 XP, including +16 streak bonus", badge, one next-step line', async () => {
    const { tick } = fakeClock();
    const start = at(2);
    render('en', realServer(start), vi.fn(), start);
    await playRound('en', 10, 2500, tick);
    expect($('h2')!.textContent).toBe('You got 10 of 10');
    const stars = $('[data-testid="game-stars"]')!;
    expect(stars.getAttribute('aria-label')).toBe('3 of 3 stars');
    expect(stars.getAttribute('data-stars')).toBe('3');
    expect(text('tt-xp')).toBe('+116 XP, including +16 streak bonus');
    expect(text('game-level-badge')).toBe('Level 2, 616 XP');
    expect(text('tt-level-line')).toBe('Great round! One more like that and you reach level 3.');
    // The level line already says what's next, so the goal line is left out (no double message).
    expect($('[data-testid="tt-goal"]')).toBeNull();
    expect($('[data-testid="tt-encourage"]')).toBeNull();
    // ENH-0027: Otto cheers in the result head's mascot spot.
    expect($('.tt-result__head [data-slot="mascot"] svg.mascot')!.getAttribute('data-mood')).toBe(
      'cheer',
    );
    expect($('.tt-result__head h2')).not.toBeNull();
    // Buttons
    expect(buttonByText('Play again')).toBeTruthy();
    expect(buttonByText('Back to the start page')).toBeTruthy();
  });

  it('a second perfect round: the "Level up!" moment, the badge pops, new goal (nb)', async () => {
    const { tick } = fakeClock();
    const start = at(2, { goodRounds: 1 });
    render('nb', realServer(start), vi.fn(), start);
    await playRound('nb', 10, 2500, tick);
    expect(text('tt-level-line')).toBe('Nytt nivå! Du er nå på nivå 3.');
    expect(text('tt-xp')).toBe('+116 XP, inkludert +16 i rekkebonus');
    expect(text('game-level-badge')).toBe('Nivå 3, 616 XP');
    expect($('.game-level-badge--animate')).not.toBeNull();
    expect(text('tt-goal')).toBe('Få 9 av 10 to runder på rad for å nå nivå 4');
    expect($('[data-testid="game-stars"]')!.getAttribute('aria-label')).toBe('3 av 3 stjerner');
  });

  it('level 5: "Top level!"', async () => {
    const { tick } = fakeClock();
    const start = at(5);
    render('en', realServer(start), vi.fn(), start);
    await playRound('en', 8, 2500, tick);
    expect(text('tt-goal')).toBe('Top level!');
    expect($('[data-testid="game-stars"]')!.getAttribute('aria-label')).toBe('2 of 3 stars');
    // 8 in a row: 80 + 12.
    expect(text('tt-xp')).toBe('+92 XP, including +12 streak bonus');
    expect($('.game-level-badge--animate')).toBeNull();
  });

  it('a great round on level 5: only the "top level" line, no extra "Top level!"', async () => {
    const { tick } = fakeClock();
    const start = at(5);
    render('nb', realServer(start), vi.fn(), start);
    await playRound('nb', 10, 2500, tick);
    expect(text('tt-level-line')).toBe('Bra runde! Du er på det høyeste nivået.');
    expect($('[data-testid="tt-goal"]')).toBeNull();
  });

  it('0-4 right: 0 stars with an encouraging line; no bonus called out', async () => {
    const { tick } = fakeClock();
    const start = at(2);
    render('en', realServer(start), vi.fn(), start);
    await playRound('en', 2, 2500, tick);
    expect($('[data-testid="game-stars"]')!.getAttribute('aria-label')).toBe('0 of 3 stars');
    expect(text('tt-encourage')).toBe('Good practice! Try again?');
    expect(text('tt-xp')).toBe('+20 XP');
    expect(text('tt-goal')).toBe('Get 9 of 10 two rounds in a row to reach level 3');
  });

  it("stars are the server's: 10 fast right answers show 0 stars and +0 XP", async () => {
    const { tick } = fakeClock();
    const start = at(2);
    render('en', realServer(start), vi.fn(), start);
    await playRound('en', 10, 100, tick);
    expect($('h2')!.textContent).toBe('You got 10 of 10');
    expect($('[data-testid="game-stars"]')!.getAttribute('aria-label')).toBe('0 of 3 stars');
    expect(text('tt-xp')).toBe('+0 XP');
  });

  it('ENH-0037: says how many answers were too fast, after the title and before the stars', async () => {
    const { tick } = fakeClock();
    const start = at(2);
    render('nb', realServer(start), vi.fn(), start);
    await playRound('nb', 10, 100, tick);
    const line = $('[data-testid="game-too-fast"]')!;
    expect(line.tagName).toBe('P');
    expect(line.textContent).toBe('10 svar gikk for fort og telte ikke. Se nøye før du trykker!');
    const order = [
      ...container.querySelectorAll(
        'h2, [data-testid="game-too-fast"], [data-testid="game-stars"]',
      ),
    ];
    expect(order.map((e) => e.getAttribute('data-testid') ?? e.tagName)).toEqual([
      'H2',
      'game-too-fast',
      'game-stars',
    ]);
  });

  it('ENH-0037: no "too fast" line when every right answer counted', async () => {
    const { tick } = fakeClock();
    const start = at(2);
    render('en', realServer(start), vi.fn(), start);
    await playRound('en', 8, 2500, tick);
    expect($('[data-testid="game-too-fast"]')).toBeNull();
  });

  it('an older server without stars: no stars shown, no error', async () => {
    const submit = vi.fn(async () => ({
      xpAwarded: 100,
      progress: { xp: 100, level: 2, data: {} },
    }));
    render('en', submit as never);
    const round: Question[] = makeRound(2, seededRng(SEED));
    for (let i = 0; i < 10; i++) {
      act(() => buttonByText(timeInWords(round[i]!.time, 'en')).click());
      act(() => buttonByText(i < 9 ? 'Next' : 'See my result').click());
    }
    await settle();
    expect($('h2')!.textContent).toBe('You got 10 of 10');
    expect($('[data-testid="game-stars"]')).toBeNull();
    expect(text('tt-xp')).toBe('+100 XP');
  });
});

describe('Otto reacts in the game (ENH-0027)', () => {
  const at = (level: number) => ({ xp: 0, level, data: initialData() });
  const status = () => $('[role="status"]')!;
  const otto = () => status().querySelector('[data-testid="game-mascot"]');
  const ottoPicture = () => otto()!.querySelector('svg.mascot')!;
  const ottoLine = () => otto()!.querySelector('.game-mascot__line')!.textContent;

  /** Picks the right or a wrong option for the question on screen. */
  function pick(right: boolean, locale: 'en' | 'nb') {
    const words = timeInWords(currentTime(), locale);
    act(() =>
      options()
        .find((b) => (right ? b.textContent === words : b.textContent !== words))!
        .click(),
    );
  }
  const next = () => act(() => (container.querySelector('.tt-next') as HTMLButtonElement).click());

  /** `matchMedia` answering `(prefers-reduced-motion: reduce)` with `reduce`. */
  function stubReducedMotion(reduce: boolean) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: reduce && query.includes('reduce'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  }

  function remount() {
    act(() => root.unmount());
    root = createRoot(container);
  }

  afterEach(() => vi.unstubAllGlobals());

  it('not there before an answer; right -> cheer + a line in the live region, after the feedback', () => {
    render('en', vi.fn(), vi.fn(), at(2));
    expect(otto()).toBeNull();
    pick(true, 'en');
    expect(otto()!.getAttribute('data-mood')).toBe('cheer');
    expect(ottoPicture().getAttribute('data-mood')).toBe('cheer');
    expect(['Great job!', 'Well done!', "You've got it!"]).toContain(ottoLine());
    // Read once, as part of the feedback: the picture is decorative and has no name of its own.
    expect(ottoPicture().getAttribute('aria-hidden')).toBe('true');
    expect(ottoPicture().getAttribute('aria-label')).toBeNull();
    expect(status().getAttribute('aria-live')).toBe('polite');
    expect(status().textContent).toBe(`Right!${ottoLine()}`);
    expect(container.querySelectorAll('[aria-live]')).toHaveLength(1);
    const feedback = $('[data-testid="tt-feedback"]')!;
    expect(
      feedback.compareDocumentPosition(otto()!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // The feedback line itself is unchanged.
    expect(feedback.textContent).toBe('Right!');
    next();
    expect(otto()).toBeNull();
  });

  it('wrong -> help + a gentle line above "How to read it", which stays whole; focus on the explanation, Got it next (BUG-0022)', () => {
    render('nb', vi.fn(), vi.fn(), at(2));
    pick(false, 'nb');
    expect(otto()!.getAttribute('data-mood')).toBe('help');
    expect(ottoPicture().getAttribute('data-mood')).toBe('help');
    expect([
      'Nesten! Vi ser på det sammen.',
      'Godt forsøk! La oss se på viserne.',
      'Nesten der! Vi finner ut av det sammen.',
    ]).toContain(ottoLine());
    const why = status().querySelector('[data-testid="tt-why"]')!;
    // Beside (above) the explanation, never inside or over it.
    expect(otto()!.compareDocumentPosition(why) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(why.contains(otto())).toBe(false);
    expectWhyFocus(container, buttonByText('Skjønner!'));
  });

  it('the lines vary from question to question (en right, nb wrong)', () => {
    for (const [locale, right, label] of [
      ['en', true, 'Next'],
      ['nb', false, 'Skjønner!'],
    ] as const) {
      remount();
      render(locale, vi.fn(), vi.fn(), at(2));
      const lines = new Set<string | null>();
      for (let i = 0; i < 3; i++) {
        pick(right, locale);
        lines.add(ottoLine());
        act(() => buttonByText(label).click());
      }
      expect(lines.size).toBe(3);
    }
  });

  it('animates the mood change, but not with prefers-reduced-motion: reduce', () => {
    stubReducedMotion(false);
    render('en', vi.fn(), vi.fn(), at(2));
    pick(true, 'en');
    expect(ottoPicture().classList.contains('mascot--animate')).toBe(true);
    remount();
    stubReducedMotion(true);
    render('en', vi.fn(), vi.fn(), at(2));
    pick(false, 'en');
    expect(ottoPicture().getAttribute('data-mood')).toBe('help');
    expect(ottoPicture().classList.contains('mascot--animate')).toBe(false);
  });

  it('result: 8 right -> cheer with his line next to the title', async () => {
    const { tick } = fakeClock();
    const start = at(2);
    render('en', realServer(start), vi.fn(), start);
    await playRound('en', 8, 2500, tick);
    const head = $('.tt-result__head')!;
    expect(head.querySelector('svg.mascot')!.getAttribute('data-mood')).toBe('cheer');
    expect(head.querySelector('svg.mascot')!.getAttribute('aria-hidden')).toBe('true');
    expect(head.querySelector('[data-testid="tt-otto-line"]')!.textContent).toBe(
      "What a round! I'm proud of you!",
    );
    expect($('[data-testid="tt-encourage"]')).toBeNull();
    // The title still gets focus (screen readers start there, then read Otto's line).
    expect(document.activeElement).toBe(head.querySelector('h2'));
  });

  it('result: 7 right -> help with an encouraging line (nb)', async () => {
    const { tick } = fakeClock();
    const start = at(2);
    render('nb', realServer(start), vi.fn(), start);
    await playRound('nb', 7, 2500, tick);
    const head = $('.tt-result__head')!;
    expect(head.querySelector('svg.mascot')!.getAttribute('data-mood')).toBe('help');
    expect(head.querySelector('[data-testid="tt-otto-line"]')!.textContent).toBe(
      'Hver runde gjør deg flinkere. La oss øve videre!',
    );
  });

  it('result: 0 stars -> help, and Otto says the one "Try again?" line (not two lines)', async () => {
    const { tick } = fakeClock();
    const start = at(2);
    render('en', realServer(start), vi.fn(), start);
    // 10 right but all too fast: 0 stars, so no cheer either.
    await playRound('en', 10, 100, tick);
    const head = $('.tt-result__head')!;
    expect(head.querySelector('svg.mascot')!.getAttribute('data-mood')).toBe('help');
    expect(head.querySelector('[data-testid="tt-encourage"]')!.textContent).toBe(
      'Good practice! Try again?',
    );
    expect(container.textContent).not.toContain('Every round makes you better');
    expect(container.querySelectorAll('[data-testid="tt-encourage"]')).toHaveLength(1);
  });
});

describe('Mode picker and "Match the clock" (ENH-0011)', () => {
  const LEVEL4: AppProgress<TellTimeData> = { xp: 300, level: 4, data: initialData() };
  const round = makeMatchRound(4, seededRng(SEED));
  const late = round.findIndex((q) => is24Hour(q.time));
  const early = round.findIndex((q) => !is24Hour(q.time));
  const clocks = () => [...container.querySelectorAll<HTMLButtonElement>('.tt-clock-option')];
  const rightClock = (q: Question) =>
    clocks().find((b) => {
      const svg = b.querySelector('svg.tt-clock')!;
      return (
        Number(svg.getAttribute('data-minute-angle')) === q.time.m * 6 &&
        Number(svg.getAttribute('data-hour-angle')) ===
          (faceTime(q.time).h % 12) * 30 + q.time.m * 0.5
      );
    })!;
  const wrongClock = (q: Question) => clocks().find((b) => b !== rightClock(q))!;
  const next = () => container.querySelector<HTMLButtonElement>('.tt-next')!;

  /** Answers question `i` right or wrong (and moves on unless `stay`). */
  function answer(i: number, right: boolean, stay = false) {
    const q = round[i]!;
    act(() => (right ? rightClock(q) : wrongClock(q)).click());
    if (!stay) act(() => next().click());
  }

  it('starts on the picker: three big mode buttons and my level; no round in progress', () => {
    render('en', vi.fn(), vi.fn(), LEVEL4, null);
    const modes = [...container.querySelectorAll<HTMLButtonElement>('.tt-mode')];
    // The text is the name; the small picture next to it is aria-hidden.
    expect(modes.map((b) => b.querySelector('span')!.textContent)).toEqual([
      'Read the clock',
      'Match the clock',
      'Set the clock',
    ]);
    expect(modes.every((b) => b.querySelector('svg')!.getAttribute('aria-hidden') === 'true')).toBe(
      true,
    );
    expect(modes.every((b) => b.type === 'button')).toBe(true);
    expect($('[data-testid="tt-level"]')!.textContent).toBe('Level 4');
    expect($('h2')!.textContent).toBe('How do you want to play?');
    expect($('svg.tt-clock')).toBeNull();
    expect(lastRound()).toBe(false);
  });

  it.each([
    ['nb', 'Hvordan vil du spille?', ['Les klokka', 'Finn riktig klokke', 'Still klokka']],
    [
      'fr',
      'Comment veux-tu jouer\u202f?',
      ['Lire l’horloge', 'Trouver la bonne horloge', 'Règle l’horloge'],
    ],
  ] as const)('picker in %s', (locale, title, names) => {
    render(locale, vi.fn(), vi.fn(), LEVEL4, null);
    expect($('h2')!.textContent).toBe(title);
    expect([...container.querySelectorAll('.tt-mode > span')].map((b) => b.textContent)).toEqual(
      names,
    );
  });

  it('a 24-hour time at level 4 exists in the seeded round (test precondition)', () => {
    expect(late).toBeGreaterThanOrEqual(0);
    expect(early).toBeGreaterThanOrEqual(0);
  });

  it('shows the digital time and 4 clock buttons named Clock 1-4, the time never in a name', () => {
    render('en', vi.fn(), vi.fn(), LEVEL4, 'match-clock');
    expect(document.activeElement).toBe($('.tt-question'));
    expect($('.tt-question')!.textContent).toBe('Which clock shows this time?');
    expect($('[data-testid="tt-digital"]')!.textContent).toBe(digitalTime(round[0]!.time));
    const group = $('.tt-clocks')!;
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-label')).toBe('Choose the clock');
    expect(clocks()).toHaveLength(4);
    clocks().forEach((b, n) => {
      expect(b.querySelector('.tt-clock-option__name')!.textContent).toBe(`Clock ${n + 1}`);
      // The picture is hidden from assistive tech: the button's only name is "Clock N".
      const svg = b.querySelector('svg')!;
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.getAttribute('role')).toBeNull();
      expect(svg.getAttribute('aria-label')).toBeNull();
      expect(b.getAttribute('aria-label')).toBeNull();
    });
    expect(container.querySelectorAll('[role="img"]')).toHaveLength(0);
    expect(lastRound()).toBe(false);
  });

  it('wrong on a 24-hour time: icon + text tags, the time in words with the part of day, the explanation and the 15 - 12 line', () => {
    render('en', vi.fn(), vi.fn(), LEVEL4, 'match-clock');
    for (let i = 0; i < late; i++) answer(i, true);
    const q = round[late]!;
    const face = faceTime(q.time);
    const wrong = wrongClock(q);
    act(() => wrong.click());
    expect(lastRound()).toBe(true);
    const words = `${timeInWords(face, 'en')} ${q.time.h <= 17 ? 'in the afternoon' : q.time.h <= 21 ? 'in the evening' : 'at night'}`;
    expect($('[data-testid="tt-feedback"]')!.textContent).toBe(
      `Not quite. ${digitalTime(q.time)} is ${words}.`,
    );
    // Not colour alone: a cross + "Not this one" on the pick, a check + "Right answer" on the
    // right clock, whose hands are labelled for the explanation.
    expect(wrong.dataset.state).toBe('wrong');
    expect(wrong.querySelector('[data-testid="tt-clock-tag"]')!.textContent).toBe('Not this one');
    expect(wrong.querySelector('.tt-icon')).not.toBeNull();
    const right = rightClock(q);
    expect(right.dataset.state).toBe('right');
    expect(right.querySelector('[data-testid="tt-clock-tag"]')!.textContent).toBe('Right answer');
    expect(right.querySelector('svg.tt-clock')!.getAttribute('data-highlight')).toBe('true');
    expect(wrong.querySelector('svg.tt-clock')!.getAttribute('data-highlight')).toBeNull();
    expect(clocks().every((b) => b.disabled)).toBe(true);
    // ENH-0013 explanation for the clock face, then the 24-hour line, in the live region.
    const status = $('[role="status"]')!;
    expect(status.querySelector('[data-testid="tt-why-rule"]')!.textContent).toMatch(
      new RegExp(` ${timeInWords(face, 'en')}\\.$`),
    );
    const part =
      q.time.h <= 17 ? 'in the afternoon' : q.time.h <= 21 ? 'in the evening' : 'at night';
    expect(status.querySelector('[data-testid="tt-hour24"]')!.textContent).toBe(
      `${q.time.h} is ${face.h} ${part} (${q.time.h} - 12 = ${face.h})`,
    );
    // Otto helps, in the same live region (shared feedback path: his sound plays from there).
    expect(status.querySelector('[data-testid="game-mascot"]')!.getAttribute('data-mood')).toBe(
      'help',
    );
    expect(next().textContent).toBe('Got it');
    expectWhyFocus(container, next(), 'How to read it');
    expect(
      $('[data-testid="game-why"]')!.contains(status.querySelector('[data-testid="tt-hour24"]')),
    ).toBe(true);
  });

  it('right on a 12-hour time: the words without the part of day, no explanation', () => {
    render('en', vi.fn(), vi.fn(), LEVEL4, 'match-clock');
    for (let i = 0; i < early; i++) answer(i, true);
    const q = round[early]!;
    answer(early, true, true);
    expect($('[data-testid="tt-feedback"]')!.textContent).toBe(
      `Right! ${digitalTime(q.time)} is ${timeInWords(q.time, 'en')}.`,
    );
    expect(rightClock(q).querySelector('[data-testid="tt-clock-tag"]')!.textContent).toBe(
      'Right answer',
    );
    expect($('[data-testid="tt-why"]')).toBeNull();
    expect($('[data-testid="tt-hour24"]')).toBeNull();
    expect($('[role="status"] [data-testid="game-mascot"]')!.getAttribute('data-mood')).toBe(
      'cheer',
    );
  });

  it.each([
    ['nb', 'Ikke helt.', ' er', 'Riktig svar', 'Ikke denne'],
    ['fr', 'Pas tout à fait.', ', c’est', 'Bonne réponse', 'Pas celle-ci'],
  ] as const)(
    '%s: feedback, tags and the 24-hour line',
    (locale, wrongText, is, rightTag, wrongTag) => {
      render(locale, vi.fn(), vi.fn(), LEVEL4, 'match-clock');
      for (let i = 0; i < late; i++) answer(i, true);
      const q = round[late]!;
      const face = faceTime(q.time);
      act(() => wrongClock(q).click());
      const feedback = $('[data-testid="tt-feedback"]')!.textContent!;
      expect(
        feedback.startsWith(
          `${wrongText} ${digitalTime(q.time)}${is} ${timeInWords(face, locale)} `,
        ),
      ).toBe(true);
      expect(rightClock(q).textContent).toContain(rightTag);
      expect(wrongClock(q).textContent).toContain(wrongTag);
      const line = $('[data-testid="tt-hour24"]')!.textContent!;
      if (locale === 'nb')
        expect(line).toMatch(
          new RegExp(`^${q.time.h} er ${face.h} om \\S+ \\(${q.time.h} - 12 = ${face.h}\\)$`),
        );
      else
        expect(line).toMatch(
          new RegExp(
            `^${q.time.h}\u00a0h, c’est ${face.h}\u00a0h (de l’après-midi|du soir) \\(${q.time.h} - 12 = ${face.h}\\)$`,
          ),
        );
    },
  );

  it('sends mode "match-clock" with the digital hours; the server scores it; Play again keeps the mode', async () => {
    const submit = realServer(LEVEL4);
    render('en', submit, vi.fn(), LEVEL4, 'match-clock');
    for (let i = 0; i < 10; i++) answer(i, i !== late);
    await settle();
    expect(submit).toHaveBeenCalledTimes(1);
    const sent = submit.mock.calls[0]![0] as TellTimeResult;
    expect(sent.mode).toBe('match-clock');
    expect(sent.answers.map((a) => a.h)).toEqual(round.map((q) => q.time.h));
    expect(sent.answers.some((a) => a.h >= 13)).toBe(true);
    expect(tellTimeResult.safeParse(sent).success).toBe(true);
    expect($('h2')!.textContent).toBe('You got 9 of 10');
    // The wrong 24-hour time comes back as its clock face under "Let's practise these again".
    const face = faceTime(round[late]!.time);
    expect($('[data-testid="tt-practise"]')!.textContent).toContain(
      `${face.h}:${String(face.m).padStart(2, '0')}`,
    );
    expect(lastRound()).toBe(false);
    act(() => buttonByText('Play again').click());
    expect($('[data-testid="tt-digital"]')).not.toBeNull();
    expect(clocks()).toHaveLength(4);
    expect($('[data-testid="tt-progress"]')!.textContent).toBe('Question 1 of 10');
  });

  it('Read the clock from the picker plays the existing game and sends mode "read-clock"', async () => {
    const submit = realServer(START);
    render('en', submit, vi.fn(), START, 'read-clock');
    expect($('[data-testid="tt-digital"]')).toBeNull();
    expect(clock().getAttribute('aria-label')).toBe('Analog clock');
    for (const q of makeRound(2, seededRng(SEED))) {
      act(() => buttonByText(timeInWords(q.time, 'en')).click());
      act(() => next().click());
    }
    await settle();
    expect((submit.mock.calls[0]![0] as TellTimeResult).mode).toBe('read-clock');
    expect($('h2')!.textContent).toBe('You got 10 of 10');
  });
});

describe('TellTimeApp: focus on "Try again" when saving fails (ENH-0056)', () => {
  const round: Question[] = makeRound(2, seededRng(SEED));
  const tryAgain = () =>
    [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent === 'Try again',
    );

  it('first failure: focus is on "Try again"; a second failure puts it there again', async () => {
    const submit = vi.fn().mockResolvedValue({ xpAwarded: 100, progress: { ...START, xp: 100 } });
    render('en', submit);
    // Offline first, then a server error, then the save works.
    submit.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('INTERNAL'));
    for (let i = 0; i < 10; i++) {
      act(() => buttonByText(timeInWords(round[i]!.time, 'en')).click());
      act(() => buttonByText(i < 9 ? 'Next' : 'See my result').click());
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

describe('"Set the clock" (ENH-0019)', () => {
  const at = (level: number): AppProgress<TellTimeData> => ({ xp: 0, level, data: initialData() });
  const press = (name: string) => act(() => $button(name).click());
  const $button = (name: string) =>
    container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  const check = () => act(() => $<HTMLButtonElement>('.tt-check').click());
  const next = () => act(() => $<HTMLButtonElement>('.tt-next').click());
  const hands = () => container.querySelector('[data-testid="tt-hands"]')!;
  const angles = (svg: Element) => ({
    hour: Number(svg.getAttribute('data-hour-angle')),
    minute: Number(svg.getAttribute('data-minute-angle')),
  });
  function $<T extends Element>(sel: string): T {
    const el = container.querySelector<T>(sel);
    if (!el) throw new Error(`no ${sel}`);
    return el;
  }

  /** Sets the hands to the time of `q` with the buttons only (en). */
  function setTo(q: Question, step: 1 | 5) {
    const from = startTime(q.time);
    const to = faceTime(q.time);
    for (let i = 0; i < (to.h - from.h + 12) % 12; i++) press('Hour, one forward');
    for (let i = 0; i < to.m / step; i++) press(`Minutes, ${step} forward`);
  }

  it('shows words, then digital; 4 named buttons; says where the hands point, not the time', () => {
    const round = makeSetRound(4, seededRng(SEED));
    render('en', vi.fn(), vi.fn(), at(4), 'set-clock');
    expect($('.tt-question').textContent).toBe('Set the clock to this time.');
    expect($('[data-testid="tt-words"]').textContent).toBe(timeInWords(round[0]!.time, 'en'));
    expect([...container.querySelectorAll('.tt-step')].map((b) => b.ariaLabel)).toEqual([
      'Hour, one back',
      'Hour, one forward',
      'Minutes, 5 back',
      'Minutes, 5 forward',
    ]);
    expect(hands().getAttribute('aria-live')).toBe('polite');
    expect(clock().getAttribute('aria-label')).toBe('Analog clock');

    const start = startTime(round[0]!.time);
    expect(angles(clock())).toEqual(handAngles(start));
    for (let i = 0; i < (3 - start.h + 12) % 12; i++) press('Hour, one forward');
    for (let i = 0; i < 9; i++) press('Minutes, 5 forward');
    expect(hands().textContent).toBe('Short hand: 3. Long hand: 9.');
    expect(angles(clock())).toEqual({ hour: 112.5, minute: 270 });
    // Past 12: the hour the kid chose stays.
    for (let i = 0; i < 3; i++) press('Minutes, 5 forward');
    expect(hands().textContent).toBe('Short hand: 3. Long hand: 12.');
    press('Minutes, 5 back');
    press('Hour, one back');
    expect(hands().textContent).toBe('Short hand: 2. Long hand: 11.');
  });

  it('level 5 moves minute by minute and names the small marks (en, nb, fr)', () => {
    const lines = {
      en: ['Minutes, 1 forward', 'Long hand: 1 small mark past 12.', '2 small marks past 12.'],
      nb: ['Minutter, 1 fram', 'Lang viser: 1 liten strek etter 12.', '2 små streker etter 12.'],
      fr: ['Minutes, 1 en avant', '1 petit trait après le 12.', '2 petits traits après le 12.'],
    } as const;
    for (const lang of ['en', 'nb', 'fr'] as const) {
      const [name, one, two] = lines[lang];
      render(lang, vi.fn(), vi.fn(), at(5), 'set-clock');
      press(name);
      expect(hands().textContent).toContain(one);
      press(name);
      expect(hands().textContent).toContain(two);
      act(() => root.unmount());
      root = createRoot(container);
    }
  });

  it('wrong on a 24-hour time: my clock and the right clock, labelled, and the explanation', () => {
    const round = makeSetRound(4, seededRng(SEED));
    const i = round.findIndex((q) => is24Hour(q.time));
    render('en', vi.fn(), vi.fn(), at(4), 'set-clock');
    for (let n = 0; n < i; n++) {
      setTo(round[n]!, 5);
      check();
      expect($('[data-testid="tt-feedback"]').textContent).toContain('Right!');
      expect(container.querySelector('.tt-step')).toBeNull();
      next();
    }
    const { time } = round[i]!;
    expect($('[data-testid="tt-digital"]').textContent).toBe(digitalTime(time));
    check(); // the start position is never right
    const cards = [...container.querySelectorAll('[data-testid="tt-set-card"]')];
    expect(
      cards.map((c) => [
        c.textContent!.replace(/hour|minutes|\d/g, ''),
        c.getAttribute('data-state'),
      ]),
    ).toEqual([
      ['Your clock', 'wrong'],
      ['The right clock', 'right'],
    ]);
    const [mine, right] = cards.map((c) => c.querySelector('svg.tt-clock')!);
    expect(angles(mine!)).toEqual(handAngles(startTime(time)));
    expect(angles(right!)).toEqual(handAngles(faceTime(time)));
    expect(mine!.hasAttribute('data-highlight')).toBe(false);
    expect(right!.getAttribute('data-highlight')).toBe('true');
    expect($('[role="status"] [data-testid="tt-why"]')).toBeTruthy();
    expect($('[data-testid="tt-hour24"]').textContent).toContain(`${time.h} is ${time.h - 12} `);
    expectWhyFocus(container, $<HTMLButtonElement>('.tt-next'), 'How to read it');
  });

  it('a full round with the buttons is sent as set-clock, scored, and Play again keeps the mode', async () => {
    const { tick } = fakeClock();
    const submit = realServer(at(5));
    render('en', submit, vi.fn(), at(5), 'set-clock');
    const round = makeSetRound(5, seededRng(SEED));
    for (const q of round) {
      setTo(q, 1);
      tick(2500);
      check();
      next();
    }
    await settle();
    const sent = submit.mock.calls[0]![0] as TellTimeResult;
    expect(sent.mode).toBe('set-clock');
    expect(sent.answers.map((a) => ({ h: a.h, m: a.m }))).toEqual(round.map((q) => q.time));
    expect($('h2').textContent).toBe('You got 10 of 10');
    act(() => buttonByText('Play again').click());
    expect($('[data-mode="set-clock"] .tt-check')).toBeTruthy();
  });
});
