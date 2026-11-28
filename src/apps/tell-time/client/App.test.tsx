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
import { AnalogClock } from './AnalogClock';
import TellTimeApp from './App';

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

      // Right on all but the last question.
      const target = i < 9 ? q.time : q.options.find((o) => !sameTime(o, q.time))!;
      act(() => buttonByText(timeInWords(target, 'nb')).click());
      expect(options().every((b) => b.disabled)).toBe(true);
      const feedback = $('[data-testid="tt-feedback"]')!;
      if (i < 9) {
        expect(feedback.textContent).toBe('Riktig!');
      } else {
        expect(feedback.textContent).toBe(
          `Ikke helt. Riktig svar er: ${timeInWords(q.time, 'nb')}`,
        );
        expect(container.querySelector('.tt-option--wrong')!.textContent).toBe(
          timeInWords(target, 'nb'),
        );
      }
      expect(feedback.querySelector('svg.tt-icon')).not.toBeNull();
      expect(container.querySelector('.tt-option--right')!.textContent).toBe(
        timeInWords(q.time, 'nb'),
      );
      const next = buttonByText(i < 9 ? 'Neste' : 'Se resultatet');
      expect(document.activeElement).toBe(next);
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
});
