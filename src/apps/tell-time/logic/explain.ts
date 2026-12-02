import type { Locale } from '../../types';
import { nextHour, normalizeHour, type ClockTime } from './clock';

/**
 * "Why is it that time?" (ENH-0013). Pure: for a time and a language it says which rule names
 * the time and where each hand points. The client turns this into text with the app's i18n
 * keys `why.rule.<category>`, `why.hour.<position>` and `why.minute.<position>`.
 *
 * Rule categories follow how each language says the time (see `wording.ts`):
 *   en: o'clock, N past (1-29), quarter past, half past, N to (31-59), quarter to.
 *   nb: on the five-minute marks klokka, N over (5, 10), kvart over, N på halv (20, 25), halv,
 *       N over halv (35, 40), kvart på, N på (50, 55); every other minute counts from the
 *       nearest whole hour: N over (1-29), N på (31-59) (TASK-0038).
 */

export const EXPLANATION_CATEGORIES = [
  'oclock',
  'past',
  'quarterPast',
  'toHalf',
  'half',
  'pastHalf',
  'quarterTo',
  'to',
] as const;

export type ExplanationCategory = (typeof EXPLANATION_CATEGORIES)[number];

/** Categories with a minute count in the sentence (i18n plural keys `_one` / `_other`). */
export const COUNTED_CATEGORIES: ReadonlySet<ExplanationCategory> = new Set([
  'past',
  'toHalf',
  'pastHalf',
  'to',
]);

/** Which rule names minute `m` (0..59) in `locale`. */
export function explanationCategory(m: number, locale: Locale): ExplanationCategory {
  if (m === 0) return 'oclock';
  if (m === 15) return 'quarterPast';
  if (m === 30) return 'half';
  if (m === 45) return 'quarterTo';
  if (locale === 'nb' && m % 5 === 0) {
    if (m < 15) return 'past';
    if (m < 30) return 'toHalf';
    if (m < 45) return 'pastHalf';
    return 'to';
  }
  return m < 30 ? 'past' : 'to';
}

/** How many minutes the rule counts (past the hour, before or after half, to the hour). */
export function minuteCount(m: number, category: ExplanationCategory): number {
  switch (category) {
    case 'past':
      return m;
    case 'toHalf':
      return 30 - m;
    case 'pastHalf':
      return m - 30;
    case 'to':
      return 60 - m;
    default:
      return 0;
  }
}

/** Where the short hand is: on the hour, nearer this hour, halfway, or nearer the next. */
export type HourPosition = 'on' | 'nearStart' | 'middle' | 'nearEnd';
/** Where the long hand is: straight up on 12, on a number, or between two numbers. */
export type MinutePosition = 'top' | 'on' | 'between';

export interface Explanation {
  category: ExplanationCategory;
  /** Minutes the rule counts; 0 for o'clock, quarters and half. */
  count: number;
  hour: { position: HourPosition; hour: number; next: number };
  /** `number` for `on`; `from` and `to` (the numbers on each side) for `between`. */
  minute: { position: MinutePosition; number: number; from: number; to: number };
}

/** The face number (1..12) the long hand points at, or just passed, at minute `m`. */
const faceNumber = (m: number) => normalizeHour(Math.floor(m / 5));

export function explain({ h, m }: ClockTime, locale: Locale): Explanation {
  const hour = normalizeHour(h);
  const category = explanationCategory(m, locale);
  let hourPosition: HourPosition = 'nearEnd';
  if (m === 0) hourPosition = 'on';
  else if (m < 30) hourPosition = 'nearStart';
  else if (m === 30) hourPosition = 'middle';
  let minutePosition: MinutePosition = 'between';
  if (m === 0) minutePosition = 'top';
  else if (m % 5 === 0) minutePosition = 'on';
  const from = faceNumber(m);
  return {
    category,
    count: minuteCount(m, category),
    hour: { position: hourPosition, hour, next: nextHour(hour) },
    minute: { position: minutePosition, number: from, from, to: nextHour(from) },
  };
}
