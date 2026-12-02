import { describe, expect, it } from 'vitest';
import { nextGoal } from './summary';

describe('nextGoal: the result screen\'s "what\'s next" (ENH-0012, ENH-0032 rules)', () => {
  it('no good round yet: two rounds of 9 of 10 to reach the next level', () => {
    expect(nextGoal(3, 0)).toEqual({ kind: 'rounds', level: 4, good: 9, rounds: 2 });
  });

  it('after one good round: one more round of 9 of 10', () => {
    expect(nextGoal(3, 1)).toEqual({ kind: 'oneMore', level: 4, good: 9 });
  });

  it('level 5 is the top level', () => {
    expect(nextGoal(5, 0)).toEqual({ kind: 'top' });
    expect(nextGoal(5, 1)).toEqual({ kind: 'top' });
  });

  it('copes with stored values out of range', () => {
    expect(nextGoal(9, 0)).toEqual({ kind: 'top' });
    expect(nextGoal(0, -1)).toEqual({ kind: 'rounds', level: 2, good: 9, rounds: 2 });
    expect(nextGoal(2, 7)).toEqual({ kind: 'oneMore', level: 3, good: 9 });
    expect(nextGoal(Number.NaN, Number.NaN)).toEqual({
      kind: 'rounds',
      level: 2,
      good: 9,
      rounds: 2,
    });
  });
});
