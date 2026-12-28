import { defineApp } from '../types';
import card from './i18n/card.json';
import { PATTERN_DATA_VERSION, patternServer } from './server';

/**
 * "Pattern hunt" (ENH-0046), slice 1: find what comes next in number sequences (+d, −d, ×2,
 * halves, squares, alternating and growing jumps, "add the two before", "×2 then +1") and
 * repeating shape patterns, on 5 levels, with the same XP, stars, streaks and Otto as Math.
 * Slice 2: ENH-0047, level 6 "detective": shape and colour on their own rhythm, and a missing
 * term in the middle of the number kinds.
 */
export const patternHunt = defineApp({
  id: 'pattern-hunt',
  version: PATTERN_DATA_VERSION,
  titleKey: 'title',
  descriptionKey: 'description',
  card,
  server: patternServer,
});
