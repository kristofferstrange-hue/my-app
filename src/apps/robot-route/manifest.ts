import { defineApp } from '../types';
import en from './i18n/en.json';
import fr from './i18n/fr.json';
import nb from './i18n/nb.json';
import { ROBOT_DATA_VERSION, robotServer } from './server';

/**
 * "Robot route" (ENH-0062): plan a list of steps (forward, turn, from level 4 repeat) that brings
 * a robot to its flag. Same XP, stars, levels and Otto as the other games. No migration: an older
 * build does not know `robot-route`, so its card and progress rows are simply ignored.
 */
export const robotRoute = defineApp({
  id: 'robot-route',
  version: ROBOT_DATA_VERSION,
  titleKey: 'title',
  descriptionKey: 'description',
  i18n: { en, nb, fr },
  server: robotServer,
});
