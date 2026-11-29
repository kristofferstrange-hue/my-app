import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../../client/i18n';
import type { AppProgress, SubmitResultResponse } from '../../types';
import { handAngles, sameTime } from '../logic/clock';
import { makeRound, seededRng, type Question } from '../logic/questions';
import { timeInWords } from '../logic/wording';
import { tellTime } from '../manifest';
import type { TellTimeData, TellTimeResult } from '../server';
import { AnalogClock, hourLabelSide } from './AnalogClock';
import TellTimeApp from './App';
import { Explanation, explanationSentences } from './Explanation';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SEED = 1_700_000_000_000;
const START: AppProgress<TellTimeData> = {
  xp: 0,
  level: 2,
  data: { rounds: 0, best: 0, last: 0, lastPlayedAt: null },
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

function render(
  locale: 'en' | 'nb',
  submitResult: (r: unknown) => Promise<SubmitResultResponse<TellTimeData>>,
  exit = vi.fn(),
) {
  const i18n = createI18n({ lng: locale, apps: [tellTime] });
  act(() =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <TellTimeApp
          locale={locale}
          progress={START}
          submitResult={submitResult as never}
          exit={exit}
        />
      </I18nextProvider>,
    ),
  );
  return { exit };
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
      const next = buttonByText(i < 9 ? 'Neste' : 'Skjønner!');
      expect(document.activeElement).toBe(next);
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
    expect(Object.keys(sent)).toEqual(['answers']);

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
    act(() => buttonByText('Try again').click());
    await settle();
    expect(submit).toHaveBeenCalledTimes(2);
    expect(submit.mock.calls[1]![0]).toEqual(submit.mock.calls[0]![0]);
    expect($('h2')!.textContent).toBe('You got 10 of 10');

    act(() => buttonByText('Play again').click());
    expect($('[data-testid="tt-progress"]')!.textContent).toBe('Question 1 of 10');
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
    expect(document.activeElement).toBe(gotIt);
    expect(container.textContent).not.toContain('Next');
    act(() => gotIt.click());

    expect($('[data-testid="tt-progress"]')!.textContent).toBe('Question 2 of 10');
    expect($('[data-testid="tt-why"]')).toBeNull();
    expect(clock().getAttribute('data-highlight')).toBeNull();
    expect(document.activeElement).toBe($('.tt-question'));
  });
});
