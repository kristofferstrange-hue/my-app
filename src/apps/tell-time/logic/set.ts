import { handAngles, normalizeHour, type ClockTime } from './clock';
import { clampLevel } from './levels';
import { MATCH_24H_FROM } from './match';
import { roundTimes, type Question, type Rng } from './questions';
import type { TrickyTime } from './tricky';

/**
 * "Set the clock" (ENH-0019): the kid gets a time, in words or digital, and sets the hands of an
 * analog clock. Pure and deterministic for a given RNG.
 *
 * The hands are one clock-face time `{h, m}` (h 1..12); the angles follow from it
 * (`handAngles`), so the hour hand always moves along with the minutes as on a real clock.
 */

export type Hand = 'hour' | 'minute';

/** A "Set the clock" question: there is nothing to pick from, only how the time is shown. */
export interface SetQuestion extends Question {
  show: 'words' | 'digital';
}

/** The minutes move in steps of 5 up to level 4, and minute by minute on level 5. */
export function minuteStep(level: number): number {
  return clampLevel(level) >= 5 ? 1 : 5;
}

/** Where the hands start: 12:00, or 6:00 when 12:00 is asked. Never the right answer. */
export function startTime(asked: ClockTime): ClockTime {
  return normalizeHour(asked.h) === 12 && asked.m === 0 ? { h: 6, m: 0 } : { h: 12, m: 0 };
}

/** The hour hand moved by `by` hours, round the face (12 -> 1). The minutes stay. */
export function stepHour({ h, m }: ClockTime, by: number): ClockTime {
  return { h: normalizeHour(h + by), m };
}

/** The minutes moved by `by`, round the face (55 -> 0). The hour the kid chose stays. */
export function stepMinute({ h, m }: ClockTime, by: number): ClockTime {
  return { h, m: (((m + by) % 60) + 60) % 60 };
}

/** Closer to the centre than this (the face is 200 wide), a finger has no clear direction. */
const DEAD_ZONE = 8;

/**
 * The time after dragging `hand` to a point, given from the centre of the face (`x` to the right,
 * `y` down). The minute hand snaps to `step` minutes. The hour hand snaps to the hour whose place
 * at the current minutes is nearest: at half past, "3" is halfway between 3 and 4.
 */
export function handFromPoint(
  hand: Hand,
  x: number,
  y: number,
  time: ClockTime,
  step: number,
): ClockTime {
  if (Math.hypot(x, y) < DEAD_ZONE) return time;
  const angle = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
  if (hand === 'minute') return { h: time.h, m: (Math.round(angle / 6 / step) * step) % 60 };
  const past = handAngles({ h: 12, m: time.m }).hour;
  return { h: normalizeHour(Math.round((angle - past) / 30)), m: time.m };
}

/** Where the long hand points: at the number `number`, or `marks` small marks past it. */
export function minuteMark(m: number): { number: number; marks: number } {
  return { number: normalizeHour(Math.floor(m / 5)), marks: m % 5 };
}

/**
 * A "Set the clock" round of 10 at `level`: the times of a read-the-clock round (`roundTimes`:
 * the level's minutes, due tricky times tagged `retry`, no time twice), in turn in words and
 * digital. From `MATCH_24H_FROM` (level 4) the digital ones before noon become 24-hour times
 * (3:45 -> 15:45), so about half the round is; times in words are always 12-hour times.
 */
export function makeSetRound(
  level: number,
  rng: Rng,
  tricky: readonly TrickyTime[] = [],
  roundNo = Number.POSITIVE_INFINITY,
): SetQuestion[] {
  const lvl = clampLevel(level);
  return roundTimes(lvl, rng, tricky, roundNo).map(({ time, retry }, i) => {
    const show = i % 2 === 0 ? 'words' : 'digital';
    const late = show === 'digital' && lvl >= MATCH_24H_FROM && time.h < 12;
    const asked = late ? { h: time.h + 12, m: time.m } : time;
    return { time: asked, options: [], show, ...(retry ? { retry: true as const } : {}) };
  });
}
