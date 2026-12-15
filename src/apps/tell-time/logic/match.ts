import { normalizeHour, toMinuteOfHalfDay, type ClockTime } from './clock';
import { faceTime, is24Hour } from './digital';
import { clampLevel } from './levels';
import {
  minutesForLevel,
  OPTION_COUNT,
  plausibleMistakes,
  roundTimes,
  shuffle,
  wrongOptions,
  type Question,
  type Rng,
} from './questions';
import type { TrickyTime } from './tricky';

/**
 * "Match the clock" (ENH-0011): the kid sees a digital time and picks the matching analog clock
 * out of 4. Pure and deterministic for a given RNG.
 *
 * A question's `time` is the digital time (`h` 0..23); its `options` are clock faces (`h`
 * 1..12). The right option is `faceTime(time)`: 15:45 matches the 3:45 clock.
 */

/** From this level on, about half the times are 24-hour times (13:00-23:59). */
export const MATCH_24H_FROM = 4;

/**
 * Typical mistakes reading the digital time `t`, most typical first. For a 24-hour time:
 * - the last digit read as the hour (15:45 -> 5:45; not for 20:xx, there is no 0 on the face);
 * - the minutes mirrored, quarter past vs quarter to (15:45 -> 3:15);
 * - one hour off (15:45 -> 4:45), then the other way (2:45);
 * then the read-the-clock mistakes for the face time (`plausibleMistakes`). For a 12-hour time
 * they are the read-the-clock mistakes only.
 */
export function matchMistakes(t: ClockTime): ClockTime[] {
  const face = faceTime(t);
  if (!is24Hour(t)) return plausibleMistakes(face);
  const out: ClockTime[] = [];
  const lastDigit = t.h % 10;
  if (lastDigit !== 0) out.push({ h: lastDigit, m: t.m });
  const mirrored = (60 - t.m) % 60;
  if (mirrored !== t.m) out.push({ h: face.h, m: mirrored });
  out.push({ h: normalizeHour(face.h + 1), m: t.m }, { h: normalizeHour(face.h - 1), m: t.m });
  return [...out, ...plausibleMistakes(face)];
}

/**
 * Three wrong clocks for the digital time `time` at `level`, all different from each other and
 * from the right clock, on minutes the level can ask about. A 24-hour time gets its typical
 * mistakes in order (`matchMistakes`), so 15:45 always shows 5:45, 3:15 and 4:45; a 12-hour time
 * gets the read-the-clock wrong options (`wrongOptions`).
 */
export function wrongClocks(time: ClockTime, level: number, rng: Rng): ClockTime[] {
  const face = faceTime(time);
  if (!is24Hour(time)) return wrongOptions(face, level, rng);
  const allowed = new Set(minutesForLevel(level));
  const seen = new Set([toMinuteOfHalfDay(face)]);
  const picked: ClockTime[] = [];
  const take = (t: ClockTime) => {
    const key = toMinuteOfHalfDay(t);
    if (picked.length >= OPTION_COUNT - 1 || seen.has(key) || !allowed.has(t.m)) return;
    seen.add(key);
    picked.push(t);
  };
  matchMistakes(time).forEach(take);
  for (const by of [2, -2, 3, -3, 4, -4, 5, -5, 6])
    take({ h: normalizeHour(face.h + by), m: face.m });
  return picked;
}

/** One match question: the digital `time` and 4 different clocks, one of them right. */
export function makeMatchQuestion(time: ClockTime, level: number, rng: Rng): Question {
  return { time, options: shuffle([faceTime(time), ...wrongClocks(time, level, rng)], rng) };
}

/**
 * A "Match the clock" round of 10 at `level`: the same times as a read-the-clock round
 * (`roundTimes`: the level's minutes, the kid's due tricky times tagged `retry`, no time twice).
 * From `MATCH_24H_FROM` (level 4) half of the times before noon (1:xx-11:xx) are moved to the
 * afternoon and shown as 24-hour times (13:xx-23:xx); levels 1-3 show 12-hour times only.
 */
export function makeMatchRound(
  level: number,
  rng: Rng,
  tricky: readonly TrickyTime[] = [],
  roundNo = Number.POSITIVE_INFINITY,
): Question[] {
  const lvl = clampLevel(level);
  const times = roundTimes(lvl, rng, tricky, roundNo);
  const afternoon = new Set<number>();
  if (lvl >= MATCH_24H_FROM) {
    const morning = times.flatMap((t, i) => (t.time.h < 12 ? [i] : []));
    shuffle(morning, rng)
      .slice(0, Math.round(times.length / 2))
      .forEach((i) => afternoon.add(i));
  }
  return times.map(({ time, retry }, i) => {
    const asked = afternoon.has(i) ? { h: time.h + 12, m: time.m } : time;
    const q = makeMatchQuestion(asked, lvl, rng);
    return retry ? { ...q, retry: true } : q;
  });
}
