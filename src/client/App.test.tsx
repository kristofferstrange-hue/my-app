import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import type { i18n as I18n } from 'i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { ErrorMessage } from './components/ErrorMessage';
import { bindDocumentLanguage, createI18n } from './i18n';
import type { Locale } from '../shared/i18n/locales';
import type { MeUser } from '../shared/auth';

// React needs this flag to run act() outside a test framework integration.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const OLA: MeUser = {
  id: 1,
  username: 'ola',
  role: 'learner',
  language: 'en',
  createdAt: '2026-11-26T10:00:00.000Z',
};

interface FakeServer {
  signedIn: MeUser | null;
  /** PIN that works for "ola". */
  pin: string;
  calls: { path: string; method: string; body: unknown }[];
  fail?: 'network';
  /** When set, login answers 429 RATE_LIMITED with this retryAfter (ENH-0003). */
  lockedForSeconds?: number;
  /** When set, `GET /api/apps` answers 401 AUTH_REQUIRED (the session ended, BUG-0009). */
  appsAuthRequired?: boolean;
}

function json(status: number, body: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** A fake API behind `fetch`, enough for the login flow. */
function installFakeApi(server: FakeServer) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const path = String(input);
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    server.calls.push({ path, method, body });
    if (server.fail === 'network') throw new TypeError('Failed to fetch');
    if (path === '/api/me') {
      return server.signedIn
        ? json(200, { user: server.signedIn })
        : json(401, { error: { code: 'AUTH_REQUIRED' } });
    }
    if (path === '/api/auth/login') {
      if (server.lockedForSeconds) {
        return json(429, {
          error: { code: 'RATE_LIMITED', details: { retryAfter: server.lockedForSeconds } },
        });
      }
      const { username, pin } = body as { username: string; pin: string };
      if (username === 'ola' && pin === server.pin) {
        server.signedIn = OLA;
        return json(200, { user: OLA });
      }
      return json(401, { error: { code: 'AUTH_INVALID' } });
    }
    if (path === '/api/auth/logout') {
      server.signedIn = null;
      return new Response(null, { status: 204 });
    }
    if (path === '/api/apps') {
      return server.appsAuthRequired
        ? json(401, { error: { code: 'AUTH_REQUIRED' } })
        : json(200, { apps: [] });
    }
    return json(404, { error: { code: 'NOT_FOUND' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function clearLangCookie() {
  document.cookie = 'lang=; Path=/; Max-Age=0';
}

/** Lets pending fetch promises and React updates settle. */
async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('App', () => {
  let container: HTMLDivElement;
  let root: Root;
  let i18n: I18n;
  let unbind: () => void;
  let server: FakeServer;

  async function renderApp(lng: Locale, ui = <App />) {
    i18n = createI18n({ lng });
    unbind = bindDocumentLanguage(i18n);
    act(() => root.render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>));
    await settle();
  }

  function button(name: string): HTMLButtonElement {
    const found = [...container.querySelectorAll('button')].find((b) => b.textContent === name);
    if (!found) throw new Error(`no button "${name}"`);
    return found;
  }

  function input(id: string): HTMLInputElement {
    const el = container.querySelector<HTMLInputElement>(`#${id}`);
    if (!el) throw new Error(`no input #${id}`);
    return el;
  }

  function labelText(id: string): string | null | undefined {
    return container.querySelector(`label[for="${id}"]`)?.textContent;
  }

  /** Types into a React-controlled input. */
  function type(el: HTMLInputElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      setter?.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  async function submit() {
    await act(async () => {
      container
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await settle();
  }

  beforeEach(() => {
    clearLangCookie();
    window.history.replaceState(null, '', '/');
    server = { signedIn: null, pin: '1234', calls: [] };
    installFakeApi(server);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    unbind?.();
    container.remove();
    clearLangCookie();
    vi.unstubAllGlobals();
  });

  describe('signed out', () => {
    it('/apps/:appId sends a signed-out user to /login', async () => {
      window.history.replaceState(null, '', '/apps/tell-time');
      await renderApp('en');
      expect(window.location.pathname).toBe('/login');
      expect(labelText('login-username')).toBe('Username');
    });

    it('shows the login page and moves the address to /login', async () => {
      window.history.replaceState(null, '', '/some/app/route');
      await renderApp('en');

      expect(window.location.pathname).toBe('/login');
      const headings = container.querySelectorAll('h1, h2, h3, h4, h5, h6');
      expect(headings).toHaveLength(1);
      expect(headings[0]?.textContent).toBe('SkillQuest');
      expect(container.querySelector('main')).not.toBeNull();
      expect(labelText('login-username')).toBe('Username');
      expect(labelText('login-pin')).toBe('PIN');
      expect(button('Sign in').type).toBe('submit');
      expect(document.documentElement.lang).toBe('en');
    });

    it('the PIN field opens the number keypad and hides the digits', async () => {
      await renderApp('en');
      const pin = input('login-pin');
      expect(pin.getAttribute('inputmode')).toBe('numeric');
      expect(pin.type).toBe('password');
      expect(pin.autocomplete).toBe('current-password');
      expect(pin.maxLength).toBe(8);
      expect(input('login-username').autocomplete).toBe('username');
    });

    it('renders in Norwegian bokmål', async () => {
      await renderApp('nb');
      expect(labelText('login-username')).toBe('Brukernavn');
      expect(labelText('login-pin')).toBe('PIN-kode');
      expect(button('Logg inn')).toBeTruthy();
      expect(container.textContent).toContain('Velkommen!');
      expect(container.textContent).not.toContain('Sign in');
      expect(document.documentElement.lang).toBe('nb');
    });

    it('switching language changes all text at once, <html lang> and the lang cookie', async () => {
      await renderApp('en');
      const heading = container.querySelector('h1');

      await act(async () => button('Norsk (bokmål)').click());

      expect(labelText('login-pin')).toBe('PIN-kode');
      expect(container.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('Språk');
      expect(button('Norsk (bokmål)').getAttribute('aria-pressed')).toBe('true');
      expect(document.documentElement.lang).toBe('nb');
      expect(document.cookie).toContain('lang=nb');
      expect(container.querySelector('h1')).toBe(heading);

      await act(async () => button('English').click());
      expect(labelText('login-pin')).toBe('PIN');
      expect(document.cookie).toContain('lang=en');
    });

    it('checks the input before sending: bad PIN or username shows a message, no request', async () => {
      await renderApp('en');
      type(input('login-username'), 'ola');
      type(input('login-pin'), '12');
      await submit();

      expect(container.textContent).toContain('Your PIN is 4 to 8 numbers.');
      expect(input('login-pin').getAttribute('aria-invalid')).toBe('true');
      expect(input('login-pin').getAttribute('aria-describedby')).toBe('login-pin-error');
      expect(document.activeElement).toBe(input('login-pin'));
      expect(server.calls.some((c) => c.path === '/api/auth/login')).toBe(false);

      type(input('login-username'), 'o!');
      type(input('login-pin'), '1234');
      await submit();
      expect(container.textContent).toContain('Use 3 to 20 letters');
      expect(document.activeElement).toBe(input('login-username'));
      expect(server.calls.some((c) => c.path === '/api/auth/login')).toBe(false);
    });

    it('a wrong PIN shows the translated message, clears the PIN and stays on login', async () => {
      await renderApp('nb');
      type(input('login-username'), 'ola');
      type(input('login-pin'), '9999');
      await submit();

      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'Feil brukernavn eller PIN-kode. Prøv igjen.',
      );
      expect(input('login-pin').value).toBe('');
      expect(document.activeElement).toBe(input('login-pin'));
      expect(window.location.pathname).toBe('/login');
    });

    it.each([
      ['en', 900, 'Too many tries. Wait 15 minutes and try again.'],
      ['en', 30, 'Too many tries. Wait 1 minute and try again.'],
      ['nb', 61, 'For mange forsøk. Vent 2 minutter og prøv igjen.'],
      ['nb', 60, 'For mange forsøk. Vent 1 minutt og prøv igjen.'],
      // BUG-0038: up to 60 minutes the minutes are shown; a daily lock says "tomorrow".
      ['en', 3600, 'Too many tries. Wait 60 minutes and try again.'],
      [
        'en',
        3601,
        'Too many tries today. Ask a grown-up to unlock your account, or try again tomorrow.',
      ],
      [
        'nb',
        86400,
        'For mange forsøk i dag. Be en voksen om å låse opp kontoen din, eller prøv igjen i morgen.',
      ],
      [
        'fr',
        86400,
        'Trop d’essais aujourd’hui. Demande à un adulte de débloquer ton compte, ou réessaie demain.',
      ],
    ] as const)(
      'too many tries (%s, retryAfter %is) shows "wait N minutes"',
      async (lng, seconds, message) => {
        server.lockedForSeconds = seconds;
        await renderApp(lng);
        type(input('login-username'), 'ola');
        type(input('login-pin'), '1234');
        await submit();

        expect(container.querySelector('[role="alert"]')?.textContent).toBe(message);
        expect(window.location.pathname).toBe('/login');
      },
    );

    it('no connection shows the network message', async () => {
      await renderApp('en');
      server.fail = 'network';
      type(input('login-username'), 'ola');
      type(input('login-pin'), '1234');
      await submit();
      expect(container.querySelector('[role="alert"]')?.textContent).toContain(
        "Can't reach SkillQuest",
      );
    });

    it('signing in sends the lowercased, trimmed username and lands on the welcome page', async () => {
      await renderApp('en');
      type(input('login-username'), ' Ola ');
      type(input('login-pin'), '1234');
      await submit();

      const login = server.calls.find((c) => c.path === '/api/auth/login');
      expect(login).toEqual({
        path: '/api/auth/login',
        method: 'POST',
        body: { username: 'ola', pin: '1234' },
      });
      expect(window.location.pathname).toBe('/');
      expect(container.textContent).toContain('Ahoy, ola!');
      expect(button('Sign out')).toBeTruthy();
    });
  });

  describe('signed in', () => {
    beforeEach(() => {
      server.signedIn = OLA;
    });

    it('greets the user by name on the welcome page', async () => {
      await renderApp('en');
      expect(container.querySelector('h1')?.textContent).toBe('SkillQuest');
      expect(container.textContent).toContain('Ahoy, ola!');
      expect(container.querySelector('h2')?.textContent).toBe('Your games');
      expect(container.textContent).toContain('No games yet');
      expect(container.querySelector('form')).toBeNull();
    });

    it('greets in Norwegian', async () => {
      // The stored language decides once signed in (ENH-0005).
      server.signedIn = { ...OLA, language: 'nb' };
      await renderApp('nb');
      expect(container.textContent).toContain('Ohoi, ola!');
      expect(button('Logg ut')).toBeTruthy();
    });

    it('/login sends a signed-in user to the home page', async () => {
      window.history.replaceState(null, '', '/login');
      await renderApp('en');
      expect(window.location.pathname).toBe('/');
      expect(container.textContent).toContain('Ahoy, ola!');
    });

    it('/apps/:appId is a route: an app that is not installed shows "not found" (TASK-0007)', async () => {
      window.history.replaceState(null, '', '/apps/not-installed');
      await renderApp('en');
      expect(window.location.pathname).toBe('/apps/not-installed');
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        "We couldn't find that game.",
      );
      expect(container.textContent).not.toContain('Ahoy, ola!');

      await act(async () => (container.querySelector('a') as HTMLAnchorElement).click());
      expect(window.location.pathname).toBe('/');
      expect(container.textContent).toContain('Ahoy, ola!');
    });

    it('Sign out calls the API and shows the login page', async () => {
      await renderApp('en');
      await act(async () => button('Sign out').click());
      await settle();

      expect(server.calls.some((c) => c.path === '/api/auth/logout' && c.method === 'POST')).toBe(
        true,
      );
      expect(window.location.pathname).toBe('/login');
      expect(labelText('login-username')).toBe('Username');
      // A normal sign-out is not a session end: no "please sign in" message.
      expect(container.querySelector('.session-ended__message')).toBeNull();
    });
  });

  describe('session ended (BUG-0009)', () => {
    beforeEach(() => {
      server.signedIn = OLA;
    });

    it('a 401 AUTH_REQUIRED from any call shows /login with the message (nb, from /settings)', async () => {
      window.history.replaceState(null, '', '/settings');
      await renderApp('en');
      expect(window.location.pathname).toBe('/settings');
      server.signedIn = null; // The session ends elsewhere.

      const errors: unknown[] = [];
      const onError = (e: ErrorEvent) => errors.push(e.error);
      window.addEventListener('error', onError);
      // Picking a language saves it (PATCH /api/me), which now answers 401 AUTH_REQUIRED.
      const radio = container.querySelector<HTMLInputElement>('input[value="nb"]');
      await act(async () => radio!.click());
      await settle();
      window.removeEventListener('error', onError);

      expect(server.calls.some((c) => c.path === '/api/me' && c.method === 'PATCH')).toBe(true);
      expect(window.location.pathname).toBe('/login');
      expect(labelText('login-username')).toBe('Brukernavn');
      // The UI had already switched to nb, so the message is in nb.
      const message = container.querySelector('.session-ended__message');
      expect(message?.getAttribute('role')).toBe('alert');
      expect(message?.textContent).toBe('Du må logge inn først.');
      expect(errors).toEqual([]);
    });

    it('a call that finds the session gone while on the home page shows the message (en)', async () => {
      server.appsAuthRequired = true;
      await renderApp('en');
      expect(window.location.pathname).toBe('/login');
      expect(container.querySelector('.session-ended__message')?.textContent).toBe(
        'Please sign in first.',
      );
      // Only one sign-in page, and no request loop: /api/me once at start, /api/apps once.
      expect(container.querySelectorAll('main')).toHaveLength(1);
      expect(server.calls.filter((c) => c.path === '/api/apps')).toHaveLength(1);
      expect(server.calls.filter((c) => c.path === '/api/me')).toHaveLength(1);
    });

    it('a fresh visit while signed out shows no message, and a wrong PIN is not a session end', async () => {
      server.signedIn = null;
      await renderApp('en');
      expect(window.location.pathname).toBe('/login');
      expect(container.querySelector('.session-ended__message')).toBeNull();

      type(input('login-username'), 'ola');
      type(input('login-pin'), '9999');
      await submit();
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'Wrong username or PIN. Try again.',
      );
      expect(container.querySelector('.session-ended__message')).toBeNull();
    });

    it('signing in again removes the message', async () => {
      server.appsAuthRequired = true;
      await renderApp('en');
      expect(container.querySelector('.session-ended__message')).not.toBeNull();

      server.appsAuthRequired = false;
      type(input('login-username'), 'ola');
      type(input('login-pin'), '1234');
      await submit();
      expect(window.location.pathname).toBe('/');
      expect(container.textContent).toContain('Ahoy, ola!');
      expect(container.querySelector('.session-ended__message')).toBeNull();
    });
  });

  describe('ErrorMessage', () => {
    it('shows an API error code as text in the active language', async () => {
      await renderApp('en', <ErrorMessage code="AUTH_INVALID" />);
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

    it('shows the generic error text for an unknown code', async () => {
      await renderApp('nb', <ErrorMessage code="WHAT_IS_THIS" />);
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'Noe gikk galt. Prøv igjen.',
      );
    });
  });
});
