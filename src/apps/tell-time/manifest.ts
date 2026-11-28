import { defineApp } from '../types';
import en from './i18n/en.json';
import nb from './i18n/nb.json';
import { tellTimeServer } from './server';

/**
 * "Tell the time" (ENH-0010): read an analog clock and pick the right time. Sprint-1 prototype,
 * levels 1 to 3. Released on every environment, production included (no longer in
 * `PREVIEW_ONLY_APP_IDS`, src/worker/routes/apps-host.ts).
 */
export const tellTime = defineApp({
  id: 'tell-time',
  version: 1,
  titleKey: 'title',
  descriptionKey: 'description',
  i18n: { en, nb },
  server: tellTimeServer,
});
