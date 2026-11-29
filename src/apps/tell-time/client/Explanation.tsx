import type { ReactNode } from 'react';
import type { Locale } from '../../types';
import type { ClockTime } from '../logic/clock';
import { explain } from '../logic/explain';
import { timeInWords } from '../logic/wording';

type Translate = (key: string, options?: Record<string, unknown>) => string;

export interface ExplanationProps {
  /** The right time (what the clock shows). */
  time: ClockTime;
  locale: Locale;
  t: Translate;
  /**
   * Mascot hook (ENH-0027): Otto, or any picture, shown next to the explanation. Rendered in
   * `[data-slot="mascot"]` only when given. It should be decorative (`aria-hidden`), because the
   * text already says everything.
   */
  mascot?: ReactNode;
}

/** The sentences of the explanation, in reading order (also used by the tests). */
export function explanationSentences(time: ClockTime, locale: Locale, t: Translate) {
  const why = explain(time, locale);
  const words = timeInWords(time, locale);
  return {
    hour: `${t('why.hourHand')} ${t(`why.hour.${why.hour.position}`, why.hour)}`,
    minute: `${t('why.minuteHand')} ${t(`why.minute.${why.minute.position}`, why.minute)}`,
    rule: t(`why.rule.${why.category}`, { count: why.count, time: words }),
    category: why.category,
  };
}

/**
 * "How to read it" after a wrong answer (ENH-0013): where the short and the long hand point and
 * the rule that names the time, in the kid's language. It renders inside the app's polite live
 * region, so screen readers read it once it appears. It is only ever shown after the kid has
 * picked, so it never gives the answer away.
 */
export function Explanation({ time, locale, t, mascot }: ExplanationProps) {
  const text = explanationSentences(time, locale, t);
  return (
    <div className="tt-why" data-testid="tt-why" data-category={text.category}>
      {mascot ? (
        <div className="tt-why__mascot" data-slot="mascot">
          {mascot}
        </div>
      ) : null}
      <div className="tt-why__body">
        <p className="tt-why__title">{t('why.title')}</p>
        <ul className="tt-why__hands">
          <li className="tt-why__hand tt-why__hand--hour">
            <HandSwatch kind="hour" />
            <span>{text.hour}</span>
          </li>
          <li className="tt-why__hand tt-why__hand--minute">
            <HandSwatch kind="minute" />
            <span>{text.minute}</span>
          </li>
        </ul>
        <p className="tt-why__rule" data-testid="tt-why-rule">
          {text.rule}
        </p>
      </div>
    </div>
  );
}

/** A small picture of the hand (short and thick, or long and thin) in its clock colour. */
function HandSwatch({ kind }: { kind: 'hour' | 'minute' }) {
  const hour = kind === 'hour';
  return (
    <svg className="tt-why__swatch" viewBox="0 0 32 16" aria-hidden="true" focusable="false">
      <line
        x1={4}
        y1={8}
        x2={hour ? 18 : 28}
        y2={8}
        stroke={hour ? '#4338ca' : '#0d9488'}
        strokeWidth={hour ? 6 : 3.5}
        strokeLinecap="round"
      />
      <circle cx={4} cy={8} r={3} fill="#be185d" />
    </svg>
  );
}
