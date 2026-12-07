import { defineApp } from '../types';
import en from './i18n/en.json';
import fr from './i18n/fr.json';
import nb from './i18n/nb.json';
import { TELL_TIME_DATA_VERSION, tellTimeServer } from './server';

/**
 * "Tell the time" (ENH-0010): read an analog clock and pick the right time. Levels 1 to 5
 * (ENH-0031) that adapt to the kid, plus their own tricky times (ENH-0032). Released on every
 * environment, production included (no longer in `PREVIEW_ONLY_APP_IDS`,
 * src/worker/routes/apps-host.ts).
 */
export const tellTime = defineApp({
  id: 'tell-time',
  // 2 since ENH-0032 (level counters, tricky times); stored version 1 goes through `migrate`.
  version: TELL_TIME_DATA_VERSION,
  titleKey: 'title',
  descriptionKey: 'description',
  i18n: { en, nb, fr },
  server: tellTimeServer,
});
