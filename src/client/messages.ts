/**
 * All user-visible text of the hello page, in one place.
 *
 * Placeholder until i18n lands (ENH-0001): components read text only through `t(key)`, so the
 * switch to i18next is a swap of this module for `useTranslation()` plus moving these strings
 * to `src/client/i18n/en/common.json`. Keep keys stable and do not hard-code text in JSX.
 */
const en = {
  'app.name': 'SkillQuest',
  'hello.title': 'Hello!',
  'hello.body': 'Welcome to SkillQuest. Your learning adventure starts here.',
} as const;

export type MessageKey = keyof typeof en;

export function t(key: MessageKey): string {
  return en[key];
}
