import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import type { i18n as I18n } from 'i18next';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { ErrorMessage } from './components/ErrorMessage';
import { bindDocumentLanguage, createI18n } from './i18n';
import type { Locale } from '../shared/i18n/locales';

// React needs this flag to run act() outside a test framework integration.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function clearLangCookie() {
  document.cookie = 'lang=; Path=/; Max-Age=0';
}

describe('App (hello page)', () => {
  let container: HTMLDivElement;
  let root: Root;
  let i18n: I18n;
  let unbind: () => void;

  function renderApp(lng: Locale, ui = <App />) {
    i18n = createI18n({ lng });
    unbind = bindDocumentLanguage(i18n);
    act(() => root.render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>));
  }

  function button(name: string): HTMLButtonElement {
    const found = [...container.querySelectorAll('button')].find((b) => b.textContent === name);
    if (!found) throw new Error(`no button "${name}"`);
    return found;
  }

  beforeEach(() => {
    clearLangCookie();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    unbind();
    container.remove();
    clearLangCookie();
  });

  it('shows the app name as the only heading and a Hello message', () => {
    renderApp('en');

    const headings = container.querySelectorAll('h1, h2, h3, h4, h5, h6');
    expect(headings).toHaveLength(1);
    expect(headings[0]?.tagName).toBe('H1');
    expect(headings[0]?.textContent).toBe('SkillQuest');
    expect(container.textContent).toContain('Hello');
    expect(container.querySelector('main')).not.toBeNull();
    expect(document.documentElement.lang).toBe('en');
  });

  it('renders in Norwegian bokmål when the language is nb', () => {
    renderApp('nb');

    expect(container.textContent).toContain('Hei!');
    expect(container.textContent).toContain('Her starter læringseventyret ditt.');
    expect(container.textContent).not.toContain('Hello');
    expect(document.documentElement.lang).toBe('nb');
  });

  it('switcher shows each language in its own name and marks the active one', () => {
    renderApp('en');

    const group = container.querySelector('[role="group"]');
    expect(group?.getAttribute('aria-label')).toBe('Language');
    expect(button('English').getAttribute('aria-pressed')).toBe('true');
    expect(button('Norsk (bokmål)').getAttribute('aria-pressed')).toBe('false');
    expect(button('Norsk (bokmål)').lang).toBe('nb');
  });

  it('switching language changes all text at once, <html lang> and the lang cookie', async () => {
    renderApp('en');
    const heading = container.querySelector('h1');

    await act(async () => button('Norsk (bokmål)').click());

    expect(container.textContent).toContain('Hei!');
    expect(container.textContent).toContain('Velkommen til SkillQuest.');
    expect(container.textContent).not.toContain('Hello');
    expect(container.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('Språk');
    expect(button('Norsk (bokmål)').getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.lang).toBe('nb');
    expect(document.cookie).toContain('lang=nb');
    // Same DOM node: the page re-rendered in place, it was not reloaded or remounted.
    expect(container.querySelector('h1')).toBe(heading);

    await act(async () => button('English').click());

    expect(container.textContent).toContain('Hello!');
    expect(document.documentElement.lang).toBe('en');
    expect(document.cookie).toContain('lang=en');
  });

  it('shows an API error code as text in the active language', async () => {
    renderApp('en', <ErrorMessage code="AUTH_INVALID" />);
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Wrong username or PIN. Try again.',
    );

    await act(async () => {
      await i18n.changeLanguage('nb');
    });
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Feil brukernavn eller PIN-kode. Prøv igjen.',
    );
  });

  it('shows the generic error text for an unknown code', () => {
    renderApp('nb', <ErrorMessage code="WHAT_IS_THIS" />);
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Noe gikk galt. Prøv igjen.',
    );
  });
});
