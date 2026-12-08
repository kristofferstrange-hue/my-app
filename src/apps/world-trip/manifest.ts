import { defineApp } from '../types';
import en from './i18n/en.json';
import fr from './i18n/fr.json';
import nb from './i18n/nb.json';
import { WORLD_TRIP_DATA_VERSION, worldTripServer } from './server';

/**
 * "World trip" (ENH-0045), slice 1: the countries and capitals of Europe on 4 levels, with the
 * same XP, stars, streaks, levels and Otto as Math. Names are our own (ADR-0006). Later slices:
 * ENH-0050 (flags of Europe), ENH-0051 (the world), ENH-0052 (map).
 */
export const worldTrip = defineApp({
  id: 'world-trip',
  version: WORLD_TRIP_DATA_VERSION,
  titleKey: 'title',
  descriptionKey: 'description',
  i18n: { en, nb, fr },
  server: worldTripServer,
});
