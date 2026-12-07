import { defineApp } from '../types';
import en from './i18n/en.json';
import fr from './i18n/fr.json';
import nb from './i18n/nb.json';
import { MATH_DATA_VERSION, mathServer } from './server';

/**
 * "Math" (ENH-0015), slice 1: add and subtract within 20 on 5 levels that adapt to the kid,
 * with the same XP, stars, streaks and Otto as Tell the time. Later slices: ENH-0038 (tables,
 * division), ENH-0039 (within 100/1000).
 */
export const math = defineApp({
  id: 'math',
  version: MATH_DATA_VERSION,
  titleKey: 'title',
  descriptionKey: 'description',
  i18n: { en, nb, fr },
  server: mathServer,
});
