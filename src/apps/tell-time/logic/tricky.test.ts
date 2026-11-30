import { describe, expect, it } from 'vitest';
import { MIN_PLAUSIBLE_MS, TRICKY_MAX } from './levels';
import { minutesForLevel } from './questions';
import {
  capTricky,
  cleanTricky,
  dueTricky,
  updateTricky,
  type TrickyAnswer,
  type TrickyTime,
} from './tricky';

const right = (h: number, m: number, ms = 2500): TrickyAnswer => ({ h, m, chosen: { h, m }, ms });
const wrong = (h: number, m: number, ms = 2500): TrickyAnswer => ({
  h,
  m,
  chosen: { h: (h % 12) + 1, m },
  ms,
});
const item = (h: number, m: number, rest: Partial<TrickyTime> = {}): TrickyTime => ({
  h,
  m,
  need: 2,
  right: 0,
  due: 1,
  ...rest,
});

/** Plays rounds `from`, `from + 1`, ... with the given answers. */
function rounds(start: TrickyTime[], perRound: TrickyAnswer[][], from = 1) {
  let list = start;
  const learned: number[] = [];
  perRound.forEach((answers, i) => {
    const out = updateTricky(list, answers, from + i);
    list = out.list;
    learned.push(out.learned);
  });
  return { list, learned };
}

describe('updateTricky (ENH-0032)', () => {
  it('a wrong answer adds the time, due next round, needs 2', () => {
    expect(updateTricky([], [wrong(3, 30)], 4)).toEqual({
      list: [{ h: 3, m: 30, need: 2, right: 0, due: 5 }],
      learned: 0,
    });
  });

  it('right next round, then a gap of one round, then learned after 2 rights', () => {
    let { list } = updateTricky([], [wrong(3, 30)], 1);
    ({ list } = updateTricky(list, [right(3, 30)], 2));
    expect(list).toEqual([{ h: 3, m: 30, need: 2, right: 1, due: 4 }]);
    expect(dueTricky(list, 3, minutesForLevel(2))).toEqual([]);
    expect(dueTricky(list, 4, minutesForLevel(2))).toEqual([{ h: 3, m: 30 }]);
    const out = updateTricky(list, [right(3, 30)], 4);
    expect(out).toEqual({ list: [], learned: 1 });
  });

  it('a rushed wrong answer (under 2 s) needs 3 right answers', () => {
    const { list, learned } = rounds([], [[wrong(4, 15, 1999)], [right(4, 15)], [right(4, 15)]]);
    expect(list).toEqual([{ h: 4, m: 15, need: 3, right: 2, due: 5 }]);
    expect(learned).toEqual([0, 0, 0]);
    expect(updateTricky(list, [right(4, 15)], 5)).toEqual({ list: [], learned: 1 });
    expect(updateTricky([], [wrong(4, 15, 2000)], 1).list[0]!.need).toBe(2);
  });

  it('wrong again starts the count over (and a rushed need of 3 stays)', () => {
    const start = [item(4, 15, { need: 3, right: 2, due: 3 })];
    expect(updateTricky(start, [wrong(4, 15, 5000)], 3).list).toEqual([
      { h: 4, m: 15, need: 3, right: 0, due: 4 },
    ]);
    expect(updateTricky([item(4, 15, { right: 1 })], [wrong(4, 15, 500)], 3).list).toEqual([
      { h: 4, m: 15, need: 3, right: 0, due: 4 },
    ]);
  });

  it('a right answer under 300 ms is ignored', () => {
    const start = [item(3, 30)];
    expect(updateTricky(start, [right(3, 30, MIN_PLAUSIBLE_MS - 1)], 2).list).toEqual(start);
    expect(updateTricky(start, [right(3, 30, MIN_PLAUSIBLE_MS)], 2).list[0]!.right).toBe(1);
  });

  it('counts a time at most once per round (rights must be in different rounds)', () => {
    const out = updateTricky([item(3, 30)], [right(3, 30), right(3, 30)], 2);
    expect(out.list).toEqual([{ h: 3, m: 30, need: 2, right: 1, due: 4 }]);
  });

  it('right answers on times not on the list change nothing', () => {
    expect(updateTricky([item(3, 30)], [right(5, 0)], 2).list).toEqual([item(3, 30)]);
  });

  it('keeps at most 20: drops the closest to learned first, then the oldest', () => {
    const list = Array.from({ length: 20 }, (_, i) => item(1, i, { due: i + 1 }));
    list[7] = item(1, 7, { right: 1, due: 8 }); // closest to learned
    const out = updateTricky(list, [wrong(2, 0), wrong(2, 1)], 30).list;
    expect(out).toHaveLength(TRICKY_MAX);
    // 1:07 (1 right still needed) goes first, then the oldest of the rest (1:00, due 1).
    expect(out.find((t) => t.h === 1 && t.m === 7)).toBeUndefined();
    expect(out.find((t) => t.h === 1 && t.m === 0)).toBeUndefined();
    expect(out.slice(-2)).toEqual([
      { h: 2, m: 0, need: 2, right: 0, due: 31 },
      { h: 2, m: 1, need: 2, right: 0, due: 31 },
    ]);
  });

  it('capTricky keeps the order of what it keeps', () => {
    const list = [item(1, 0, { due: 5 }), item(1, 1, { due: 1 }), item(1, 2, { due: 3 })];
    expect(capTricky(list, 2)).toEqual([list[0], list[2]]);
  });
});

describe('cleanTricky', () => {
  it('keeps only well-formed entries with the known keys, no duplicates', () => {
    expect(
      cleanTricky([
        { h: 3, m: 30, need: 2, right: 1, due: 4, name: 'x' },
        { h: 3, m: 30, need: 2, right: 0, due: 9 },
        { h: 13, m: 0, need: 2, right: 0, due: 1 },
        { h: 3, m: 15, need: 9, right: 0, due: 1 },
        'junk',
        null,
      ]),
    ).toEqual([{ h: 3, m: 30, need: 2, right: 1, due: 4 }]);
    expect(cleanTricky(undefined)).toEqual([]);
    expect(cleanTricky({})).toEqual([]);
  });
});

describe('dueTricky', () => {
  it('due ones that fit the level, earliest due first, at most 3', () => {
    const list = [
      item(1, 30, { due: 4 }),
      item(2, 30, { due: 2 }),
      item(3, 20, { due: 1 }),
      item(4, 0, { due: 3 }),
      item(5, 30, { due: 2 }),
      item(6, 0, { due: 9 }),
    ];
    expect(dueTricky(list, 5, minutesForLevel(3))).toEqual([
      { h: 2, m: 30 },
      { h: 5, m: 30 },
      { h: 4, m: 0 },
    ]);
    // 3:20 waits for level 4.
    expect(dueTricky(list, 5, minutesForLevel(4))[0]).toEqual({ h: 3, m: 20 });
    expect(dueTricky(list, 1, minutesForLevel(3))).toEqual([]);
  });
});
