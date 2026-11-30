import { normalizeHour, sameTime, toMinuteOfHalfDay, type ClockTime } from './clock';
import {
  isPlausible,
  isRushed,
  TRICKY_MAX,
  TRICKY_NEED,
  TRICKY_NEED_RUSHED,
  TRICKY_PER_ROUND,
} from './levels';

/**
 * "Tricky times" for "Tell the time" (ENH-0032): every time a kid gets wrong goes on their own
 * list and comes back in later rounds (spaced, Leitner-style) until it is learned. Pure; the
 * server builds the list from the round's answers only, the client only reads it.
 *
 * - Wrong: on the list (again) with `right: 0`, due the next round. `need` is 2, or 3 when
 *   the wrong answer was rushed (and never goes down while the time is on the list).
 * - Right (and plausible) on a listed time: `right + 1`, due one round later again (a gap).
 *   It leaves the list once `right >= need`. Each time counts at most once per round, so the
 *   right answers are always in different rounds.
 * - At most TRICKY_MAX entries: the ones closest to learned go first, then the oldest.
 */

export interface TrickyTime {
  h: number;
  m: number;
  /** Right answers (in different rounds) needed to leave the list: 2, or 3 after a rush. */
  need: number;
  /** Right answers so far since the last wrong one. */
  right: number;
  /** Round number from which it is asked again (compared with the next round's number). */
  due: number;
}

/** What the server reads from one answer (the same shape as the result schema). */
export interface TrickyAnswer {
  h: number;
  m: number;
  chosen: ClockTime;
  ms: number;
}

export interface TrickyUpdate {
  list: TrickyTime[];
  /** Times that left the list in this round. */
  learned: number;
}

const key = (t: ClockTime) => toMinuteOfHalfDay(t);

const whole = (n: unknown, min: number, max: number): number | null =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : null;

/**
 * A stored list made safe: only well-formed entries with exactly the known keys, no time twice,
 * at most TRICKY_MAX. Anything else in stored data is dropped (never an error).
 */
export function cleanTricky(value: unknown): TrickyTime[] {
  if (!Array.isArray(value)) return [];
  const out: TrickyTime[] = [];
  const seen = new Set<number>();
  for (const raw of value as unknown[]) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const h = whole(r.h, 1, 12);
    const m = whole(r.m, 0, 59);
    const need = whole(r.need, TRICKY_NEED, TRICKY_NEED_RUSHED);
    const right = whole(r.right, 0, TRICKY_NEED_RUSHED);
    const due = whole(r.due, 0, Number.MAX_SAFE_INTEGER);
    if (h === null || m === null || need === null || right === null || due === null) continue;
    const k = key({ h, m });
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ h, m, need, right, due });
  }
  return capTricky(out);
}

/**
 * Keeps at most `max` entries. The ones closest to learned (fewest right answers still
 * needed) are dropped first, then the oldest (earliest due, then earliest on the list).
 * The order of the kept entries does not change.
 */
export function capTricky(list: TrickyTime[], max = TRICKY_MAX): TrickyTime[] {
  if (list.length <= max) return list;
  const dropOrder = list
    .map((t, index) => ({ t, index }))
    .sort(
      (a, b) =>
        a.t.need - a.t.right - (b.t.need - b.t.right) || a.t.due - b.t.due || a.index - b.index,
    );
  const drop = new Set(dropOrder.slice(0, list.length - max).map((x) => x.index));
  return list.filter((_, index) => !drop.has(index));
}

/** The tricky list after round number `roundNo` with these `answers`. */
export function updateTricky(
  prev: readonly TrickyTime[],
  answers: readonly TrickyAnswer[],
  roundNo: number,
): TrickyUpdate {
  const list: TrickyTime[] = prev.map((t) => ({ ...t }));
  const countedRight = new Set<number>();
  let learned = 0;
  for (const a of answers) {
    const time = { h: normalizeHour(a.h), m: a.m };
    const k = key(time);
    const at = list.findIndex((t) => key(t) === k);
    if (!sameTime(time, a.chosen)) {
      const need = isRushed(a.ms) ? TRICKY_NEED_RUSHED : TRICKY_NEED;
      if (at >= 0) {
        const old = list[at]!;
        list[at] = { ...old, need: Math.max(old.need, need), right: 0, due: roundNo + 1 };
      } else {
        list.push({ ...time, need, right: 0, due: roundNo + 1 });
      }
      countedRight.delete(k);
      continue;
    }
    if (at < 0 || !isPlausible(a.ms) || countedRight.has(k)) continue;
    countedRight.add(k);
    const t = list[at]!;
    const right = t.right + 1;
    if (right >= t.need) {
      list.splice(at, 1);
      learned++;
    } else {
      list[at] = { ...t, right, due: roundNo + 2 };
    }
  }
  return { list: capTricky(list), learned };
}

/**
 * The tricky times to mix into round number `roundNo` at a level that asks `levelMinutes`:
 * due ones (`due <= roundNo`) that fit the level, earliest due first (then list order), at
 * most `max`. The others wait on the list (e.g. 3:20 after dropping from level 4 to 3).
 */
export function dueTricky(
  list: readonly TrickyTime[],
  roundNo: number,
  levelMinutes: readonly number[],
  max = TRICKY_PER_ROUND,
): ClockTime[] {
  const allowed = new Set(levelMinutes);
  return list
    .map((t, index) => ({ t, index }))
    .filter(({ t }) => t.due <= roundNo && allowed.has(t.m))
    .sort((a, b) => a.t.due - b.t.due || a.index - b.index)
    .slice(0, Math.max(0, max))
    .map(({ t }) => ({ h: t.h, m: t.m }));
}
