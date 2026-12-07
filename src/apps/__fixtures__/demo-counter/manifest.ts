import { defineApp } from '../../types';
import en from './i18n/en.json';
import fr from './i18n/fr.json';
import nb from './i18n/nb.json';
import { demoCounterServer } from './server';

/** TEST-ONLY fixture app (TASK-0007). Shape of a real `src/apps/<id>/manifest.ts`. */
export const demoCounter = defineApp({
  id: 'demo-counter',
  version: 2,
  titleKey: 'title',
  descriptionKey: 'description',
  i18n: { en, nb, fr },
  server: demoCounterServer,
});
