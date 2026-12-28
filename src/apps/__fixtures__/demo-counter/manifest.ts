import { defineApp } from '../../types';
import card from './i18n/card.json';
import { demoCounterServer } from './server';

/** TEST-ONLY fixture app (TASK-0007). Shape of a real `src/apps/<id>/manifest.ts`. */
export const demoCounter = defineApp({
  id: 'demo-counter',
  version: 2,
  titleKey: 'title',
  descriptionKey: 'description',
  card,
  server: demoCounterServer,
});
