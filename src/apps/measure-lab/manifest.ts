import { defineApp } from '../types';
import card from './i18n/card.json';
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
  card,
  server: measureServer,
});
