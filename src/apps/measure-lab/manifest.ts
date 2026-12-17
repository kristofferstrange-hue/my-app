import { defineApp } from '../types';
import en from './i18n/en.json';
import fr from './i18n/fr.json';
import nb from './i18n/nb.json';
import { MEASURE_DATA_VERSION, measureServer } from './server';

/**
 * "Measuring lab" (ENH-0058): convert and compare length, mass, volume and time units. Level 1
 * length, 2 mass and volume, 3 decimals, 4 compare, 5 time. Same XP, stars, streaks and Otto as
 * Math. No migration: an older build does not know `measure-lab`, so its card and progress rows
 * are simply ignored.
 */
export const measureLab = defineApp({
  id: 'measure-lab',
  version: MEASURE_DATA_VERSION,
  titleKey: 'title',
  descriptionKey: 'description',
  i18n: { en, nb, fr },
  server: measureServer,
});
