import { clampLevel, GOOD_AT, MAX_LEVEL, ROUNDS_TO_CHANGE } from './levels';

/**
 * "What's next" on the result screen (ENH-0012), by the ENH-0032 level rules. Pure: it reads
 * the level and good-round counter the server stored and never decides a level itself.
 */
export type NextGoal =
  | { kind: 'top' }
  /** One more good round (GOOD_AT of 10) moves the kid to `level`. */
  | { kind: 'oneMore'; level: number; good: number }
  /** `rounds` good rounds in a row move the kid to `level`. */
  | { kind: 'rounds'; level: number; good: number; rounds: number };

export function nextGoal(level: number, goodRounds: number): NextGoal {
  const now = clampLevel(level);
  if (now >= MAX_LEVEL) return { kind: 'top' };
  const done = Number.isInteger(goodRounds) && goodRounds > 0 ? goodRounds : 0;
  const left = Math.max(1, ROUNDS_TO_CHANGE - done);
  if (left === 1) return { kind: 'oneMore', level: now + 1, good: GOOD_AT };
  return { kind: 'rounds', level: now + 1, good: GOOD_AT, rounds: left };
}
