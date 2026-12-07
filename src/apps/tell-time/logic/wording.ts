import type { Locale } from '../../types';
import { nextHour, normalizeHour, type ClockTime } from './clock';

/**
 * How a time is said, in words (ENH-0010 acceptance criteria). Pure, covers every minute.
 *
 * en: "three o'clock", "five past three", "quarter past three", "half past three",
 *     "twenty-five to four", "quarter to four", "seven minutes past three", "eight minutes to four".
 * nb (stakeholder's final rule, TASK-0038): counted from the nearest whole or half hour, the
 *     halv system taught at school: "klokka tre", "fem over tre", "kvart over tre",
 *     "ti på halv fire" (3:20), "fem på halv fire", "halv fire", "fem over halv fire" (3:35),
 *     "ti over halv fire", "kvart på fire", "ti på fire", "fem på fire". Minutes off the
 *     five-minute marks say "minutt"/"minutter": "ett minutt over tre" (3:01), "sju minutter over
 *     tre" (3:07), "fjorten minutter på halv fire" (3:16), "åtte minutter over halv fire" (3:38),
 *     "sju minutter på fire" (3:53).
 *     12:xx uses "tolv" and the hour after 12 is "ett".
 * fr (ENH-0041, draft until TASK-0046): "trois heures", "trois heures cinq", "trois heures et
 *     quart", "trois heures et demie", "quatre heures moins vingt-cinq", "quatre heures moins le
 *     quart", "trois heures une", "quatre heures moins une". Every open choice is one line in
 *     `FR_RULES` below.
 */

/**
 * French rule choices (ENH-0041). Draft answers to the TASK-0046 questions; the French speaker's
 * answer is a one-line change here (the tests cover both options of each choice).
 */
export interface FrRules {
  /**
   * 12 on the face. 'douze heures': "douze heures et demie", "douze heures moins le quart".
   * 'midi': "midi et demi", "midi moins le quart" (a 12-hour face cannot tell midi from minuit,
   * so 'midi' stands for both).
   */
  twelve: 'douze heures' | 'midi';
  /**
   * Minutes after the half hour that are not five-minute marks (level 5). 'moins': 3:37 is
   * "quatre heures moins vingt-trois". 'past': "trois heures trente-sept". Five-minute marks
   * after the half hour always use "moins" ("quatre heures moins vingt").
   */
  oddAfterHalf: 'moins' | 'past';
  /** Off the five-minute marks: false "trois heures une", true "trois heures une minute". */
  minuteWord: boolean;
}

export const FR_RULES: FrRules = {
  twelve: 'douze heures',
  oddAfterHalf: 'moins',
  minuteWord: false,
};

const EN_NUMBERS = [
  '',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
];

function enNumber(n: number): string {
  if (n <= 20) return EN_NUMBERS[n]!;
  return `twenty-${EN_NUMBERS[n - 20]!}`;
}

/** Hours on the clock face, 1..12. */
const NB_HOURS = [
  '',
  'ett',
  'to',
  'tre',
  'fire',
  'fem',
  'seks',
  'sju',
  'åtte',
  'ni',
  'ti',
  'elleve',
  'tolv',
];

/** Minute counts 1..14 (nb never needs more: it counts from the nearest whole or half hour). */
const NB_NUMBERS = [
  '',
  'ett',
  'to',
  'tre',
  'fire',
  'fem',
  'seks',
  'sju',
  'åtte',
  'ni',
  'ti',
  'elleve',
  'tolv',
  'tretten',
  'fjorten',
];

function nbMinutes(n: number): string {
  if (n % 5 === 0) return NB_NUMBERS[n]!;
  return n === 1 ? 'ett minutt' : `${NB_NUMBERS[n]!} minutter`;
}

function wordingEn(h: number, m: number): string {
  const hour = enNumber(h);
  const next = enNumber(nextHour(h));
  if (m === 0) return `${hour} o'clock`;
  if (m === 15) return `quarter past ${hour}`;
  if (m === 30) return `half past ${hour}`;
  if (m === 45) return `quarter to ${next}`;
  const past = m < 30;
  const count = past ? m : 60 - m;
  const where = past ? `past ${hour}` : `to ${next}`;
  if (count % 5 === 0) return `${enNumber(count)} ${where}`;
  return `${enNumber(count)} ${count === 1 ? 'minute' : 'minutes'} ${where}`;
}

function wordingNb(h: number, m: number): string {
  const hour = NB_HOURS[h]!;
  const next = NB_HOURS[nextHour(h)]!;
  if (m === 0) return `klokka ${hour}`;
  if (m === 15) return `kvart over ${hour}`;
  if (m === 30) return `halv ${next}`;
  if (m === 45) return `kvart på ${next}`;
  if (m < 15) return `${nbMinutes(m)} over ${hour}`;
  if (m < 30) return `${nbMinutes(30 - m)} på halv ${next}`;
  if (m < 45) return `${nbMinutes(m - 30)} over halv ${next}`;
  return `${nbMinutes(60 - m)} på ${next}`;
}

const FR_UNITS = [
  '',
  'une',
  'deux',
  'trois',
  'quatre',
  'cinq',
  'six',
  'sept',
  'huit',
  'neuf',
  'dix',
  'onze',
  'douze',
  'treize',
  'quatorze',
  'quinze',
  'seize',
  'dix-sept',
  'dix-huit',
  'dix-neuf',
];
const FR_TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante'];

/** A minute count 1..59 in French, feminine like "minute": "une", "vingt et une", "trente-sept". */
export function frNumber(n: number): string {
  if (n < 20) return FR_UNITS[n]!;
  const tens = FR_TENS[Math.floor(n / 10)]!;
  const unit = n % 10;
  if (unit === 0) return tens;
  if (unit === 1) return `${tens} et une`;
  return `${tens}-${FR_UNITS[unit]!}`;
}

/** "une heure", "trois heures", "douze heures" or "midi" for the face hour 1..12. */
function frHour(h: number, rules: FrRules): string {
  if (h === 12 && rules.twelve === 'midi') return 'midi';
  if (h === 1) return 'une heure';
  return `${FR_UNITS[h]!} heures`;
}

/** Which French pattern names minute `m`: the same rule categories as en (`explain.ts`). */
export function frUsesMoins(m: number, rules: FrRules = FR_RULES): boolean {
  if (m <= 30) return false;
  return m % 5 === 0 || rules.oddAfterHalf === 'moins';
}

export function wordingFr(h: number, m: number, rules: FrRules = FR_RULES): string {
  const hour = frHour(h, rules);
  const next = frHour(nextHour(h), rules);
  // "et demie" agrees with "heure(s)" (feminine); "midi" is masculine: "midi et demi".
  const half = hour === 'midi' ? 'demi' : 'demie';
  if (m === 0) return hour;
  if (m === 15) return `${hour} et quart`;
  if (m === 30) return `${hour} et ${half}`;
  if (m === 45) return `${next} moins le quart`;
  const moins = frUsesMoins(m, rules);
  const count = moins ? 60 - m : m;
  const unit = rules.minuteWord && m % 5 !== 0 ? (count === 1 ? ' minute' : ' minutes') : '';
  return moins ? `${next} moins ${frNumber(count)}${unit}` : `${hour} ${frNumber(count)}${unit}`;
}

/** The time in words in `locale`. `h` may be 0..23 (0 and 12 both read "twelve" / "tolv"). */
export function timeInWords({ h, m }: ClockTime, locale: Locale): string {
  const hour = normalizeHour(h);
  if (locale === 'nb') return wordingNb(hour, m);
  if (locale === 'fr') return wordingFr(hour, m);
  return wordingEn(hour, m);
}
