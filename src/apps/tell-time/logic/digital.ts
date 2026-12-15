import type { Locale } from '../../types';
import { normalizeHour, type ClockTime } from './clock';
import { timeInWords } from './wording';

/**
 * Digital times for "Match the clock" (ENH-0011). Pure.
 *
 * A digital time is `{ h, m }` with `h` 0..23 (what a digital clock shows). The analog clock
 * face only has 1..12, so 15:45 and 3:45 are the same clock (`faceTime`).
 */

/** The clock-face time (h 1..12) for a digital time: 15:45 -> 3:45, 0:30 -> 12:30. */
export function faceTime({ h, m }: ClockTime): ClockTime {
  return { h: normalizeHour(h), m };
}

/** A 24-hour time: after noon (13:00-23:59) or just after midnight (00:00-00:59). */
export function is24Hour({ h }: ClockTime): boolean {
  return h === 0 || h >= 13;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** What the digital clock shows: "03:45", "15:45" (always two digits for the hour). */
export function digitalTime({ h, m }: ClockTime): string {
  return `${pad(h)}:${pad(m)}`;
}

/**
 * The part of the day for an hour 0..23, as said after a time in words (ENH-0011):
 * - nb: 00-05 "om natta", 06-09 "om morgenen", 10-11 "om formiddagen", 12-17 "om
 *   ettermiddagen", 18-23 "om kvelden";
 * - en: 00-04 "at night", 05-11 "in the morning", 12-17 "in the afternoon", 18-21 "in the
 *   evening", 22-23 "at night";
 * - fr: 00-11 "du matin", 12-17 "de l’après-midi", 18-23 "du soir".
 */
export function partOfDay(hour: number, locale: Locale): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (locale === 'nb') {
    if (h <= 5) return 'om natta';
    if (h <= 9) return 'om morgenen';
    if (h <= 11) return 'om formiddagen';
    if (h <= 17) return 'om ettermiddagen';
    return 'om kvelden';
  }
  if (locale === 'fr') {
    if (h <= 11) return 'du matin';
    if (h <= 17) return 'de l’après-midi';
    return 'du soir';
  }
  if (h <= 4) return 'at night';
  if (h <= 11) return 'in the morning';
  if (h <= 17) return 'in the afternoon';
  if (h <= 21) return 'in the evening';
  return 'at night';
}

/**
 * The time in words for a digital time: a 24-hour time says the part of the day ("quarter to
 * four in the afternoon", "kvart på fire om ettermiddagen", "quatre heures moins le quart de
 * l’après-midi"); a 12-hour time does not ("quarter to four").
 */
export function digitalInWords(time: ClockTime, locale: Locale): string {
  const words = timeInWords(faceTime(time), locale);
  return is24Hour(time) ? `${words} ${partOfDay(time.h, locale)}` : words;
}
