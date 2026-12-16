import { defineApp } from '../types';
import en from './i18n/en.json';
import fr from './i18n/fr.json';
import nb from './i18n/nb.json';
import { FRACTION_DATA_VERSION, fractionServer } from './server';

/**
 * "Fraction bakery" (ENH-0044): name fractions from pizzas and bars, pick the picture for a
 * fraction, more or less than half and compare two fractions (levels 1-3); equal fractions and
 * simplest form (levels 4-5, ENH-0048). Same XP, stars, streaks and Otto as Math. ENH-0049
 * (percent and decimals) adds levels 6-7.
 */
export const fractionBakery = defineApp({
  id: 'fraction-bakery',
  version: FRACTION_DATA_VERSION,
  titleKey: 'title',
  descriptionKey: 'description',
  i18n: { en, nb, fr },
  server: fractionServer,
});
