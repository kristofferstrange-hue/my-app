import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeUser } from '../../shared/auth';
import type { Locale } from '../../shared/i18n/locales';
import { App } from '../App';
import { bindDocumentLanguage, createI18n } from '../i18n';

// React needs this flag to run act() outside a test framework integration.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const MAMMA: MeUser = {
  id: 7,
  username: 'mamma',
  role: 'admin',
  language: 'en',
  createdAt: '2026-11-26T10:00:00.000Z',
};

interface Call {
  path: string;
  method: string;
  body: unknown;
}

/** What the fake `/api/setup` answers next: a status and a body. */
type Answer = [number, unknown];

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('SetupPage (/setup, TASK-0013)', () => {
  let container: HTMLDivElement;
  let root: Root;
  let unbind: () => void;
  let calls: Call[];
  let signedIn: MeUser | null;
  let answer: Answer;

  beforeEach(() => {
    document.cookie = 'lang=; Path=/; Max-Age=0';
    window.history.replaceState(null, '', '/setup');
    calls = [];
    signedIn = null;
    answer = [201, { user: MAMMA }];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
        const path = String(input);
        const body = init.body ? JSON.parse(String(init.body)) : undefined;
        calls.push({ path, method: init.method ?? 'GET', body });
        if (path === '/api/me') {
          return signedIn
            ? json(200, { user: signedIn })
            : json(401, { error: { code: 'AUTH_REQUIRED' } });
        }
        if (path === '/api/setup') {
          if (answer[0] !== 201) return json(answer[0], answer[1]);
          // Like the real API: the new admin gets the language the page sent.
          const { language = 'en' } = body as { language?: Locale };
          signedIn = { ...MAMMA, language };
          return json(201, { user: signedIn });
        }
        return json(404, { error: { code: 'NOT_FOUND' } });
      }),
    );
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    unbind?.();
    container.remove();
    document.cookie = 'lang=; Path=/; Max-Age=0';
    vi.unstubAllGlobals();
  });

  async function settle() {
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }

  async function render(lng: Locale = 'en') {
    const i18n = createI18n({ lng });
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

  const input = (id: string) => {
    const el = container.querySelector<HTMLInputElement>(`#${id}`);
    if (!el) throw new Error(`no input #${id}`);
    return el;
  };
  const label = (id: string) => container.querySelector(`label[for="${id}"]`)?.textContent;
  const alertText = () => container.querySelector('[role="alert"]')?.textContent;
  const setupCalls = () => calls.filter((c) => c.path === '/api/setup');

  function type(el: HTMLInputElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      setter?.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  async function fill({
    code = '7k3m q9tx b2hd',
    username = ' Mamma ',
    pin = '246810',
    pinConfirm = pin,
  }: { code?: string; username?: string; pin?: string; pinConfirm?: string } = {}) {
    type(input('setup-code'), code);
    type(input('setup-username'), username);
    type(input('setup-pin'), pin);
    type(input('setup-pin-confirm'), pinConfirm);
    await act(async () => {
      container
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await settle();
  }

  it('signed out, /setup shows the setup page (not the login page)', async () => {
    await render('en');
    expect(window.location.pathname).toBe('/setup');
    expect(container.querySelector('h1')?.textContent).toBe('SkillQuest');
    expect(container.querySelector('h2')?.textContent).toBe('Create the grown-up account');
    expect(label('setup-code')).toBe('Setup code');
    expect(label('setup-username')).toBe('Username');
    expect(label('setup-pin')).toBe('PIN');
    expect(label('setup-pin-confirm')).toBe('Type the PIN again');
    expect(container.querySelector('button[type="submit"]')?.textContent).toBe('Save and sign in');
    expect(container.querySelector('#login-username')).toBeNull();
  });

  it('tells a parent who forgot the PIN what to do on the same page (TASK-0010)', async () => {
    await render('en');
    expect(container.querySelector('.setup__recover')?.textContent).toBe(
      'Forgot your PIN? Type the new code you were sent and your username, then choose a new PIN. You are then signed out on every other device.',
    );
    expect(container.textContent).not.toMatch(/admin|recovery/i);
  });

  it('is fully translated to Norwegian', async () => {
    await render('nb');
    expect(container.querySelector('h2')?.textContent).toBe('Opprett kontoen for voksne');
    expect(label('setup-code')).toBe('Oppsettkode');
    expect(label('setup-pin')).toBe('PIN-kode');
    expect(label('setup-pin-confirm')).toBe('Skriv PIN-koden igjen');
    expect(container.querySelector('button[type="submit"]')?.textContent).toBe('Lagre og logg inn');
    expect(container.querySelector('.setup__recover')?.textContent).toMatch(
      /^Har du glemt PIN-koden\?/,
    );
    expect(container.textContent).not.toMatch(/Setup code|Save and sign in|Forgot|Username/);
  });

  it('PIN fields use the number keypad and hide the digits', async () => {
    await render();
    for (const id of ['setup-pin', 'setup-pin-confirm']) {
      expect(input(id).getAttribute('inputmode')).toBe('numeric');
      expect(input(id).type).toBe('password');
      expect(input(id).autocomplete).toBe('new-password');
      expect(input(id).maxLength).toBe(8);
    }
    expect(input('setup-code').autocomplete).toBe('one-time-code');
  });

  it('sends the normalised code, the lowercased username, the PIN and the language; lands home', async () => {
    await render('nb');
    await fill();
    expect(setupCalls()).toEqual([
      {
        path: '/api/setup',
        method: 'POST',
        body: { code: '7K3MQ9TXB2HD', username: 'mamma', pin: '246810', language: 'nb' },
      },
    ]);
    expect(window.location.pathname).toBe('/');
    expect(container.textContent).toContain('Ohoi, mamma!');
  });

  it.each([
    ['a too short PIN', { pin: '12345' }, 'setup-pin', 'Your PIN must be 6 to 8 numbers.'],
    [
      'two different PINs',
      { pinConfirm: '246811' },
      'setup-pin-confirm',
      'The two PINs are not the same. Type them again.',
    ],
    ['a malformed code', { code: 'abc' }, 'setup-code', 'The code has 12 letters and numbers'],
    ['a bad username', { username: 'a!' }, 'setup-username', 'Use 3 to 20 letters'],
  ])('%s is caught before sending', async (_name, values, id, message) => {
    await render();
    await fill(values);
    expect(container.textContent).toContain(message);
    expect(input(id).getAttribute('aria-invalid')).toBe('true');
    expect(input(id).getAttribute('aria-describedby')).toBe(`${id}-error`);
    expect(document.activeElement).toBe(input(id));
    expect(setupCalls()).toEqual([]);
  });

  it.each([
    ['en', "That code doesn't work. Ask for a new one."],
    ['nb', 'Den koden virker ikke. Be om en ny.'],
  ] as const)(
    'SETUP_INVALID shows the same message whatever the reason (%s)',
    async (lng, text) => {
      answer = [400, { error: { code: 'SETUP_INVALID' } }];
      await render(lng);
      await fill();
      expect(alertText()).toBe(text);
      expect(document.activeElement).toBe(input('setup-code'));
      expect(window.location.pathname).toBe('/setup');
    },
  );

  it('USERNAME_TAKEN marks the username field', async () => {
    answer = [409, { error: { code: 'USERNAME_TAKEN' } }];
    await render();
    await fill();
    expect(container.querySelector('#setup-username-error')?.textContent).toBe(
      'That username is already taken. Pick another one.',
    );
    expect(document.activeElement).toBe(input('setup-username'));
  });

  it('a server VALIDATION marks the fields it names', async () => {
    answer = [400, { error: { code: 'VALIDATION', details: { fields: ['pin'] } } }];
    await render();
    await fill();
    expect(input('setup-pin').getAttribute('aria-invalid')).toBe('true');
    expect(input('setup-code').getAttribute('aria-invalid')).toBeNull();
  });

  it('RATE_LIMITED says how many minutes to wait', async () => {
    answer = [429, { error: { code: 'RATE_LIMITED', details: { retryAfter: 840 } } }];
    await render();
    await fill();
    expect(alertText()).toBe('Too many tries. Wait 14 minutes and try again.');
  });

  it('never mentions whether an admin exists', async () => {
    await render('en');
    expect(container.textContent).not.toMatch(/already (exists|set up)|no admin|admin/i);
  });

  it('signed in, /setup goes to the home page', async () => {
    signedIn = MAMMA;
    await render();
    expect(window.location.pathname).toBe('/');
  });
});
