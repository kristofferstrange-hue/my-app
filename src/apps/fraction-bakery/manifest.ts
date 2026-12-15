import { defineApp } from '../types';
import en from './i18n/en.json';
import fr from './i18n/fr.json';
import nb from './i18n/nb.json';
import { FRACTION_DATA_VERSION, fractionServer } from './server';

/**
 * "Fraction bakery" (ENH-0044), slice 1 of 3: name fractions from pizzas and bars, pick the
 * picture for a fraction, more or less than half, compare two fractions (levels 1-3), equal
 * fractions and simplest form (levels 4-5, ENH-0048), with
 * the same XP, stars, streaks and Otto as Math. Slices 2 and 3: ENH-0048 (equal fractions and
 * simplest form), ENH-0049 (percent and decimals) add levels 4-7.
 */
export const fractionBakery = defineApp({
  id: 'fraction-bakery',
  version: FRACTION_DATA_VERSION,
  titleKey: 'title',
  descriptionKey: 'description',
  i18n: { en, nb, fr },
  server: fractionServer,
});
