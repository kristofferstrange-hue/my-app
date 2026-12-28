import type { i18n as I18n } from 'i18next';
import { describe, expect, it } from 'vitest';
import { appCatalogsForParity, appNamespace, registerAppNamespaces } from './apps';
import { createI18n } from './index';
import { checkParity } from './parity';

const demoApp = {
  id: 'demo-clock',
  card: { en: { title: 'Tell the time' }, nb: { title: 'Klokka' } },
  i18n: { en: { score: '{{count}} stars' }, nb: { score: '{{count}} stjerner' } },
};

// The demo namespace is not part of the typed resources (real apps augment
// `ResourceNamespaceMap`), so the test uses an untyped `t`.
type LooseT = (key: string, options?: Record<string, unknown>) => string;
function appT(i18n: I18n, ns: string): LooseT {
  return i18n.getFixedT(null, ns as never) as unknown as LooseT;
}

describe('learning-app namespaces', () => {
  it('names the namespace app.<id>', () => {
    expect(appNamespace('tell-time')).toBe('app.tell-time');
  });

  it('createI18n registers the card texts only, as namespace app.<id> in every locale', async () => {
    const i18n = createI18n({ lng: 'en', apps: [demoApp] });
    expect(appT(i18n, 'app.demo-clock')('title')).toBe('Tell the time');
    expect(i18n.exists('score', { ns: 'app.demo-clock' as never })).toBe(false);

    await i18n.changeLanguage('nb');
    expect(appT(i18n, 'app.demo-clock')('title')).toBe('Klokka');
    expect(i18n.hasResourceBundle('en', 'app.demo-clock')).toBe(true);
    expect(i18n.hasResourceBundle('nb', 'app.demo-clock')).toBe(true);
  });

  it('the game texts join the card texts later, in every language at once (ENH-0061)', async () => {
    const i18n = createI18n({ lng: 'nb', apps: [demoApp] });
    registerAppNamespaces(i18n, [demoApp]);
    const t = () => appT(i18n, 'app.demo-clock');
    expect(t()('score', { count: 2 })).toBe('2 stjerner');
    expect(t()('title')).toBe('Klokka');
    await i18n.changeLanguage('en');
    expect(t()('score', { count: 3 })).toBe('3 stars');
    expect(t()('title')).toBe('Tell the time');
  });

  it('a locale the app does not ship falls back to the English game text', async () => {
    const i18n = createI18n({ lng: 'fr', apps: [demoApp] });
    expect(appT(i18n, 'app.demo-clock')('title')).toBe('Tell the time');
    await i18n.changeLanguage('nb');
    expect(appT(i18n, 'app.demo-clock')('title')).toBe('Klokka');
  });

  it('app catalogs are covered by the parity check', () => {
    const broken = {
      id: 'broken',
      i18n: { en: { title: 'Broken', hint: 'Hint' }, nb: { title: 'Ødelagt' } },
    };
    expect(checkParity(appCatalogsForParity([demoApp, broken]), ['en', 'nb'])).toEqual([
      'app.broken: "hint" is missing in nb',
    ]);
  });
});
