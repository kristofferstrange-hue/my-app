import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../i18n';
import { SessionProvider } from '../session';
import { LoginPage, minutesToWait } from './LoginPage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('minutesToWait (ENH-0003)', () => {
  it('rounds retryAfter seconds up to whole minutes, at least 1', () => {
    expect(minutesToWait({ retryAfter: 900 })).toBe(15);
    expect(minutesToWait({ retryAfter: 899 })).toBe(15);
    expect(minutesToWait({ retryAfter: 61 })).toBe(2);
    expect(minutesToWait({ retryAfter: 60 })).toBe(1);
    expect(minutesToWait({ retryAfter: 1 })).toBe(1);
  });

  it('returns null when retryAfter is missing or not a positive number', () => {
    for (const details of [undefined, null, {}, { retryAfter: '900' }, { retryAfter: 0 }, 'x']) {
      expect(minutesToWait(details)).toBeNull();
    }
    expect(minutesToWait({ retryAfter: Number.NaN })).toBeNull();
  });
});

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('LoginPage: Otto greets (ENH-0028)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input) === '/api/auth/login'
          ? json(401, { error: { code: 'AUTH_INVALID' } })
          : json(401, { error: { code: 'AUTH_REQUIRED' } }),
      ),
    );
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  async function render(lng: 'en' | 'nb') {
    const i18n = createI18n({ lng });
    await act(async () =>
      root.render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <SessionProvider>
              <LoginPage />
            </SessionProvider>
          </MemoryRouter>
        </I18nextProvider>,
      ),
    );
  }

  const otto = () => container.querySelector('svg.mascot');
  const line = () => container.querySelector('.mascot-greeting__line')?.textContent;

  /** Types into a React-controlled input. */
  function type(id: string, value: string) {
    const el = container.querySelector<HTMLInputElement>(`#${id}`)!;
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
      for (let i = 0; i < 5; i++) await Promise.resolve();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }

  it('waves under the heading with his line as normal text; the picture is decorative', async () => {
    await render('en');
    expect(container.querySelector('h1')?.nextElementSibling?.className).toBe('mascot-greeting');
    expect(line()).toBe('Ahoy! Sign in to set sail.');
    expect(otto()?.getAttribute('data-mood')).toBe('wave');
    expect(otto()?.getAttribute('aria-hidden')).toBe('true');
  });

  it('says it in Norwegian in nb', async () => {
    await render('nb');
    expect(line()).toBe('Ohoi! Logg inn og sett seil.');
  });

  it('a wrong PIN switches Otto to "help"; the error text is unchanged', async () => {
    await render('en');
    type('login-username', 'ola');
    type('login-pin', '9999');
    await submit();
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Wrong username or PIN. Try again.',
    );
    expect(otto()?.getAttribute('data-mood')).toBe('help');
  });

  it('a form mistake (empty fields) also gets the kind "help" mood', async () => {
    await render('en');
    await submit();
    expect(otto()?.getAttribute('data-mood')).toBe('help');
  });
});
