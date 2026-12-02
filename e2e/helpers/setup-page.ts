import type { Page } from '@playwright/test';

/**
 * Texts and form helper for the `/setup` page (TASK-0013, TASK-0010), shared by
 * `e2e/setup.spec.ts` (page checks) and `e2e/setup-redeem.spec.ts` (redeem flow, local D1).
 */

export const SETUP_TEXT = {
  en: {
    title: 'Create the grown-up account',
    code: /^setup code$/i,
    username: /^username$/i,
    pin: /^pin$/i,
    pinConfirm: /^type the pin again$/i,
    submit: /^save and sign in$/i,
    recover: /^Forgot your PIN\?/,
    invalid: "That code doesn't work. Ask for a new one.",
    pinInvalid: 'Your PIN must be 6 to 8 numbers.',
    mismatch: 'The two PINs are not the same. Type them again.',
    greeting: (name: string) => `Ahoy, ${name}!`,
  },
  nb: {
    title: 'Opprett kontoen for voksne',
    code: /^oppsettkode$/i,
    username: /^brukernavn$/i,
    pin: /^pin-kode$/i,
    pinConfirm: /^skriv pin-koden igjen$/i,
    submit: /^lagre og logg inn$/i,
    recover: /^Har du glemt PIN-koden\?/,
    invalid: 'Den koden virker ikke. Be om en ny.',
    pinInvalid: 'PIN-koden må være 6 til 8 tall.',
    mismatch: 'De to PIN-kodene er ikke like. Skriv dem igjen.',
    greeting: (name: string) => `Ohoi, ${name}!`,
  },
};

export type SetupLang = keyof typeof SETUP_TEXT;

/** Fills in the `/setup` form and presses the submit button. */
export async function fillSetup(
  page: Page,
  lang: SetupLang,
  {
    code,
    username,
    pin,
    pinConfirm = pin,
  }: Record<'code' | 'username' | 'pin', string> & {
    pinConfirm?: string;
  },
) {
  const text = SETUP_TEXT[lang];
  await page.getByLabel(text.code).fill(code);
  await page.getByLabel(text.username).fill(username);
  await page.getByLabel(text.pin).fill(pin);
  await page.getByLabel(text.pinConfirm).fill(pinConfirm);
  await page.getByRole('button', { name: text.submit }).click();
}
