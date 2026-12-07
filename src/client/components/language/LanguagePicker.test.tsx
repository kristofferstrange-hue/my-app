import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeUser } from '../../../shared/auth';
import type { Locale } from '../../../shared/i18n/locales';
import { App } from '../../App';
import { bindDocumentLanguage, createI18n, detectInitialLocale } from '../../i18n';
import { SettingsLink } from './SettingsLink';

/**
 * ENH-0005: the kid's language is stored on the account and wins once signed in.
 * Renders the whole SPA (session, routes, i18n) against a fake API.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const OLA: MeUser = {
  id: 1,
  username: 'ola',
  role: 'learner',
  language: 'en',
  createdAt: '2026-11-27T10:00:00.000Z',
};

interface Call {
  path: string;
  method: string;
  body: unknown;
}

interface FakeServer {
  /** The stored account (the "database"). */
  account: MeUser;
  signedIn: boolean;
  calls: Call[];
  /** Answer for the next PATCH /api/me calls: 'store' (default) or an error status. */
  patch: 'store' | 401 | 500;
  /** When set, PATCH /api/me waits for `release()` before it answers. */
  hold: boolean;
  held: (() => void)[];
}

function json(status: number, body: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const ERRORS = { 401: 'AUTH_REQUIRED', 500: 'INTERNAL' } as const;

function installFakeApi(server: FakeServer) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const path = String(input);
      const method = init.method ?? 'GET';
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      server.calls.push({ path, method, body });
      if (path === '/api/me' && method === 'PATCH') {
        if (server.hold) await new Promise<void>((resolve) => server.held.push(resolve));
        if (server.patch !== 'store') {
          if (server.patch === 401) server.signedIn = false;
          return json(server.patch, { error: { code: ERRORS[server.patch] } });
        }
        server.account = { ...server.account, language: (body as { language: Locale }).language };
        return json(200, { user: server.account });
      }
      if (path === '/api/me') {
        return server.signedIn
          ? json(200, { user: server.account })
          : json(401, { error: { code: 'AUTH_REQUIRED' } });
      }
      if (path === '/api/auth/login') {
        server.signedIn = true;
        return json(200, { user: server.account });
      }
      if (path === '/api/auth/logout') {
        server.signedIn = false;
        return new Response(null, { status: 204 });
      }
      return json(404, { error: { code: 'NOT_FOUND' } });
    }),
  );
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function clearLangCookie() {
  document.cookie = 'lang=; Path=/; Max-Age=0';
}

describe('language setting (ENH-0005)', () => {
  let container: HTMLDivElement;
  let root: Root;
  let unbind: (() => void) | undefined;
  let server: FakeServer;

  beforeEach(() => {
    clearLangCookie();
    server = {
      account: OLA,
      signedIn: true,
      calls: [],
      patch: 'store',
      hold: false,
      held: [],
    };
    installFakeApi(server);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    unbind?.();
    unbind = undefined;
    container.remove();
    clearLangCookie();
    vi.unstubAllGlobals();
  });

  /** Starts the SPA like main.tsx: the pre-login language comes from the cookie / browser. */
  async function start(path: string, browserLanguage: Locale = 'en') {
    window.history.replaceState(null, '', path);
    const lng = detectInitialLocale(document, {
      language: browserLanguage,
      languages: [browserLanguage],
    });
    const i18n = createI18n({ lng });
    unbind?.();
    unbind = bindDocumentLanguage(i18n);
    act(() =>
      root.render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>,
      ),
    );
    await settle();
  }

  /** A reload: a fresh SPA in the same "browser" (cookies stay). */
  async function reload(browserLanguage: Locale = 'en') {
    act(() => root.unmount());
    root = createRoot(container);
    await start(window.location.pathname, browserLanguage);
  }

  const $ = <T extends Element = HTMLElement>(selector: string) =>
    container.querySelector<T>(selector);
  const text = () => container.textContent ?? '';
  const radio = (locale: Locale) => {
    const el = $<HTMLInputElement>(`.language-picker input[value="${locale}"]`);
    if (!el) throw new Error(`no radio ${locale}`);
    return el;
  };
  const button = (name: string) => {
    const found = [...container.querySelectorAll('button')].find((b) => b.textContent === name);
    if (!found) throw new Error(`no button "${name}"`);
    return found;
  };
  const patches = () => server.calls.filter((c) => c.path === '/api/me' && c.method === 'PATCH');
  const status = () => $('.language-picker [role="status"]')?.textContent;
  const alertText = () => $('.language-picker [role="alert"]')?.textContent;

  async function choose(locale: Locale) {
    await act(async () => radio(locale).click());
    await settle();
  }

  async function release() {
    const next = server.held.shift();
    if (!next) throw new Error('no PATCH is waiting');
    await act(async () => next());
    await settle();
  }

  describe('/settings', () => {
    it('shows the picker: a group "Language" with one radio per language, in its own language', async () => {
      await start('/settings');
      expect($('h1')?.textContent).toBe('Settings');
      const fieldset = $('fieldset.language-picker');
      expect(fieldset?.querySelector('legend')?.textContent).toBe('Language');
      const labels = [...container.querySelectorAll('.language-picker label')];
      expect(labels.map((l) => [l.textContent, l.getAttribute('lang')])).toEqual([
        ['English', 'en'],
        ['Norsk (bokmål)', 'nb'],
        ['Français', 'fr'], // ENH-0041: French is offered
      ]);
      expect(radio('en').checked).toBe(true);
      expect(radio('nb').checked).toBe(false);
      expect(radio('en').name).toBe(radio('nb').name);
      const hint = fieldset?.getAttribute('aria-describedby');
      expect(hint && document.getElementById(hint)?.textContent).toContain('other devices');
      expect($('a[href="/"]')?.textContent).toBe('Back to the start page');
      expect(status()).toBe('');
    });

    it('ENH-0036: a user stored as fr gets French and a checked Français', async () => {
      server.account = { ...OLA, language: 'fr' };
      await start('/settings');
      expect($('h1')?.textContent).toBe('Réglages');
      expect(document.documentElement.lang).toBe('fr');
      const labels = [...container.querySelectorAll('.language-picker label')];
      expect(labels.map((l) => [l.textContent, l.getAttribute('lang')])).toEqual([
        ['English', 'en'],
        ['Norsk (bokmål)', 'nb'],
        ['Français', 'fr'],
      ]);
      expect(radio('fr').checked).toBe(true);

      await choose('en');
      expect($('h1')?.textContent).toBe('Settings');
      expect(patches().map((c) => c.body)).toEqual([{ language: 'en' }]);
    });

    it('ENH-0041: signed out, a French browser gets French and a Français button', async () => {
      server.signedIn = false;
      await start('/login', 'fr');
      expect(document.documentElement.lang).toBe('fr');
      const names = [...container.querySelectorAll('.language-switcher button')].map(
        (b) => b.textContent,
      );
      expect(names).toEqual(['English', 'Norsk (bokmål)', 'Français']);
    });

    it('ENH-0036: signed out with lang=fr (left by a French account), the sign-in page is French', async () => {
      server.signedIn = false;
      document.cookie = 'lang=fr; Path=/';
      await start('/login');
      expect(document.documentElement.lang).toBe('fr');
      expect(text()).toContain('Se connecter');
      expect(button('Français').getAttribute('aria-pressed')).toBe('true');
    });

    it('choosing Norsk (bokmål) switches the UI at once, then stores nb with PATCH /api/me', async () => {
      server.hold = true;
      await start('/settings');
      const heading = $('h1');

      await choose('nb');

      // Switched before the API has answered, without a reload or remount.
      expect($('h1')?.textContent).toBe('Innstillinger');
      expect($('h1')).toBe(heading);
      expect(document.documentElement.lang).toBe('nb');
      expect(radio('nb').checked).toBe(true);
      expect(document.cookie).toContain('lang=nb');
      expect(patches()).toEqual([{ path: '/api/me', method: 'PATCH', body: { language: 'nb' } }]);
      expect(status()).toBe('');

      await release();

      expect(server.account.language).toBe('nb');
      expect(status()).toBe('Lagret. SkillQuest er nå på norsk (bokmål).');
      expect(alertText()).toBeUndefined();
      // A language change never re-asks GET /api/me (that would switch the language back).
      const gets = server.calls.filter((c) => c.path === '/api/me' && c.method === 'GET');
      expect(gets).toHaveLength(1);
      expect(document.documentElement.lang).toBe('nb');
    });

    it('a failed save keeps the new language and says it was not saved', async () => {
      server.patch = 500;
      await start('/settings');

      await choose('nb');

      expect(document.documentElement.lang).toBe('nb');
      expect(alertText()).toBe('Vi byttet språk, men fikk ikke lagret det. Prøv igjen om litt.');
      expect(status()).toBe('');
      expect(server.account.language).toBe('en');

      // Trying again works once the API is back.
      server.patch = 'store';
      await choose('en');
      await choose('nb');
      expect(server.account.language).toBe('nb');
      expect(alertText()).toBeUndefined();
      expect(status()).toBe('Lagret. SkillQuest er nå på norsk (bokmål).');
    });

    it('choosing the language the account already has sends nothing', async () => {
      server.patch = 500;
      await start('/settings');
      await choose('nb'); // fails: the account still says en
      server.patch = 'store';

      await choose('en');

      expect(patches()).toHaveLength(1);
      expect(document.documentElement.lang).toBe('en');
      expect(status()).toBe('Saved. SkillQuest is now in English.');
    });

    it('an ended session (401) on save goes back to the login page', async () => {
      server.patch = 401;
      await start('/settings');

      await choose('nb');

      expect(window.location.pathname).toBe('/login');
      expect($('#login-username')).not.toBeNull();
    });

    it('quick changes are saved in order and the last choice is the one stored', async () => {
      server.hold = true;
      await start('/settings');

      await choose('nb');
      await choose('en');

      // The second save waits for the first, so they cannot arrive out of order.
      expect(patches()).toHaveLength(1);
      expect(document.documentElement.lang).toBe('en');
      await release();
      expect(patches().map((c) => c.body)).toEqual([{ language: 'nb' }, { language: 'en' }]);
      // The UI stays on the latest choice while the older answer comes in.
      expect(document.documentElement.lang).toBe('en');
      expect(status()).toBe('');
      await release();

      expect(server.account.language).toBe('en');
      expect(document.documentElement.lang).toBe('en');
      expect(status()).toBe('Saved. SkillQuest is now in English.');
    });

    it('signed out, /settings goes to the login page', async () => {
      server.signedIn = false;
      await start('/settings');
      expect(window.location.pathname).toBe('/login');
    });
  });

  describe('the stored language wins once signed in', () => {
    it('on start (reload, another device): over the lang cookie and the browser language', async () => {
      server.account = { ...OLA, language: 'nb' };
      document.cookie = 'lang=en; Path=/';

      await start('/', 'en');

      expect(document.documentElement.lang).toBe('nb');
      expect(text()).toContain('Ohoi, ola!');
      expect(document.cookie).toContain('lang=nb');
      expect(patches()).toEqual([]);
    });

    it('QA case: stored en, Norwegian browser, no cookie -> English, also after a reload', async () => {
      await start('/', 'nb');
      expect(document.documentElement.lang).toBe('en');
      expect(text()).toContain('Ahoy, ola!');

      await reload('nb');
      expect(document.documentElement.lang).toBe('en');
      expect(text()).toContain('Ahoy, ola!');
    });

    it('after signing in on the login page', async () => {
      server.signedIn = false;
      server.account = { ...OLA, language: 'nb' };
      await start('/login', 'en');
      expect(document.documentElement.lang).toBe('en');

      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      for (const [id, value] of [
        ['login-username', 'ola'],
        ['login-pin', '1234'],
      ] as const) {
        act(() => {
          const el = $<HTMLInputElement>(`#${id}`);
          setter?.call(el, value);
          el?.dispatchEvent(new Event('input', { bubbles: true }));
        });
      }
      await act(async () => {
        $('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      });
      await settle();

      expect(window.location.pathname).toBe('/');
      expect(document.documentElement.lang).toBe('nb');
      expect(text()).toContain('Ohoi, ola!');
      // Signing out keeps the kid's language on the login page (the cookie follows it).
      await act(async () => button('Logg ut').click());
      await settle();
      expect(window.location.pathname).toBe('/login');
      expect(document.documentElement.lang).toBe('nb');
    });

    it('a choice made in settings is used after a reload', async () => {
      await start('/settings');
      await choose('nb');
      clearLangCookie();

      await reload('en');

      expect(document.documentElement.lang).toBe('nb');
      expect($('h1')?.textContent).toBe('Innstillinger');
      expect(radio('nb').checked).toBe(true);
    });
  });

  describe('the language buttons on signed-in pages store the choice too', () => {
    it('home page switcher -> PATCH /api/me', async () => {
      await start('/');

      await act(async () => button('Norsk (bokmål)').click());
      await settle();

      expect(text()).toContain('Ohoi, ola!');
      expect(patches()).toEqual([{ path: '/api/me', method: 'PATCH', body: { language: 'nb' } }]);
      expect(server.account.language).toBe('nb');
    });

    it('signed out, the login page switcher never calls PATCH /api/me', async () => {
      server.signedIn = false;
      await start('/login');

      await act(async () => button('Norsk (bokmål)').click());
      await settle();

      expect(document.documentElement.lang).toBe('nb');
      expect(document.cookie).toContain('lang=nb');
      expect(patches()).toEqual([]);
    });
  });
});

describe('SettingsLink (ENH-0005)', () => {
  it('links to /settings with a translated name', async () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    const i18n = createI18n({ lng: 'nb' });
    act(() =>
      root.render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <SettingsLink />
          </MemoryRouter>
        </I18nextProvider>,
      ),
    );
    const link = container.querySelector('a');
    expect(link?.getAttribute('href')).toBe('/settings');
    expect(link?.textContent).toBe('Innstillinger');
    act(() => root.unmount());
  });
});
