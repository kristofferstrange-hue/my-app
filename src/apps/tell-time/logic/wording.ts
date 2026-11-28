import type { Locale } from '../../types';
import { nextHour, normalizeHour, type ClockTime } from './clock';

/**
 * How a time is said, in words (ENH-0010 acceptance criteria). Pure, covers every minute.
 *
 * en: "three o'clock", "five past three", "quarter past three", "half past three",
 *     "twenty-five to four", "quarter to four", "seven minutes past three", "eight minutes to four".
 * nb: "klokka tre", "fem over tre", "kvart over tre", "ti på halv fire" (3:20), "halv fire",
 *     "fem over halv fire" (3:35), "kvart på fire", "fem på fire", "sju over tre" (3:07),
 *     "sju på halv fire" (3:23), "åtte over halv fire" (3:38), "sju på fire" (3:53).
 *     12:xx uses "tolv" and the hour after 12 is "ett".
 */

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

/** Minute counts 1..14 (nb never needs more: 16..29 are said as "på halv"). */
const NB_MINUTES = [
  '',
  'ett minutt',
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
  if (m < 15) return `${NB_MINUTES[m]!} over ${hour}`;
  if (m < 30) return `${NB_MINUTES[30 - m]!} på halv ${next}`;
  if (m < 45) return `${NB_MINUTES[m - 30]!} over halv ${next}`;
  return `${NB_MINUTES[60 - m]!} på ${next}`;
}

/** The time in words in `locale`. `h` may be 0..23 (0 and 12 both read "twelve" / "tolv"). */
export function timeInWords({ h, m }: ClockTime, locale: Locale): string {
  const hour = normalizeHour(h);
  return locale === 'nb' ? wordingNb(hour, m) : wordingEn(hour, m);
}
