import { describe, expect, it } from 'vitest';
import { createI18n, currentLocale, detectInitialLocale, setLanguage } from './index';

function fakeNavigator(languages: string[]) {
  return { language: languages[0] ?? '', languages };
}

describe('detectInitialLocale (before login)', () => {
  it('uses nb for a Norwegian browser without a lang cookie', () => {
    expect(detectInitialLocale({ cookie: '' }, fakeNavigator(['nb-NO', 'nb']))).toBe('nb');
    expect(detectInitialLocale({ cookie: '' }, fakeNavigator(['nn-NO']))).toBe('nb');
    expect(detectInitialLocale({ cookie: '' }, fakeNavigator(['no']))).toBe('nb');
  });

  it('uses en for other browsers', () => {
    expect(detectInitialLocale({ cookie: '' }, fakeNavigator(['de-DE']))).toBe('en');
    expect(detectInitialLocale({ cookie: '' }, fakeNavigator([]))).toBe('en');
  });

  it('the lang cookie wins over the browser language', () => {
    expect(detectInitialLocale({ cookie: 'lang=en' }, fakeNavigator(['nb-NO']))).toBe('en');
    expect(detectInitialLocale({ cookie: 'x=1; lang=nb' }, fakeNavigator(['en-US']))).toBe('nb');
  });

  it('falls back to navigator.language when navigator.languages is empty', () => {
    expect(detectInitialLocale({ cookie: '' }, { language: 'nb-NO', languages: [] })).toBe('nb');
  });
});

describe('createI18n', () => {
  it('is ready synchronously in the requested language', () => {
    expect(createI18n({ lng: 'nb' }).t('hello.title', { name: 'ola' })).toBe('Hei, ola!');
    expect(createI18n({ lng: 'en' }).t('hello.title', { name: 'ola' })).toBe('Hello, ola!');
  });

  it('instances are independent', async () => {
    const a = createI18n({ lng: 'en' });
    const b = createI18n({ lng: 'en' });
    await a.changeLanguage('nb');
    expect(currentLocale(a)).toBe('nb');
    expect(currentLocale(b)).toBe('en');
  });
});

describe('setLanguage', () => {
  function fakeDoc(protocol: string) {
    const doc = { cookie: '', location: { protocol } };
    return doc as unknown as Document & { cookie: string };
  }

  it('switches language and remembers it in the lang cookie', async () => {
    const i18n = createI18n({ lng: 'en' });
    const doc = fakeDoc('http:');
    await setLanguage(i18n, 'nb', { doc });
    expect(currentLocale(i18n)).toBe('nb');
    expect(i18n.t('hello.title', { name: 'ola' })).toBe('Hei, ola!');
    expect(doc.cookie).toBe('lang=nb; Path=/; Max-Age=31536000; SameSite=Lax');
  });

  it('marks the cookie Secure on https', async () => {
    const doc = fakeDoc('https:');
    await setLanguage(createI18n({ lng: 'nb' }), 'en', { doc });
    expect(doc.cookie).toContain('lang=en');
    expect(doc.cookie).toContain('; Secure');
  });

  it('can switch without touching the cookie', async () => {
    const doc = fakeDoc('https:');
    const i18n = createI18n({ lng: 'en' });
    await setLanguage(i18n, 'nb', { doc, remember: false });
    expect(currentLocale(i18n)).toBe('nb');
    expect(doc.cookie).toBe('');
  });
});
