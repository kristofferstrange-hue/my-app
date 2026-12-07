import * as game from '../../../shared/game/levels';
import { MAX_LEVEL } from './levels';

/**
 * "What's next" on the result screen (ENH-0012), by the ENH-0032 level rules. The rule is
 * shared by every game (`src/shared/game/levels.ts`, ENH-0015).
 */
export type { NextGoal } from '../../../shared/game/levels';

export function nextGoal(level: number, goodRounds: number): game.NextGoal {
  return game.nextGoal(level, goodRounds, MAX_LEVEL);
}
