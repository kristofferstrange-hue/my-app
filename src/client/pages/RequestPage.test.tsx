import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../i18n';
import { RequestPage } from './RequestPage';

// ENH-0006: the "Ask for an account" form.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

let container: HTMLDivElement;
let root: Root;
let calls: { path: string; body: unknown }[];
let answer: () => Response;

beforeEach(() => {
  calls = [];
  answer = () => json(201, {});
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      calls.push({ path: String(input), body: init.body ? JSON.parse(String(init.body)) : null });
      return answer();
    }),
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

async function render(lng: 'en' | 'nb' | 'fr' = 'en') {
  const i18n = createI18n({ lng });
  await act(async () =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <RequestPage />
        </MemoryRouter>
      </I18nextProvider>,
    ),
  );
}

const $ = (selector: string) => container.querySelector<HTMLElement>(selector);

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
    $('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    for (let i = 0; i < 5; i++) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function fill(username = 'Kari', pin = '4321', confirm = pin) {
  type('request-username', username);
  type('request-pin', pin);
  type('request-pin-confirm', confirm);
}

describe('RequestPage (ENH-0006)', () => {
  it('shows nickname, PIN, repeat PIN, language (preselected to the page) and the nickname hint', async () => {
    await render('nb');
    expect($('#request-username')).not.toBeNull();
    expect($('#request-pin')?.getAttribute('inputmode')).toBe('numeric');
    expect($('#request-pin-confirm')).not.toBeNull();
    const checked = $('input[name="language"]:checked') as HTMLInputElement;
    expect(checked.value).toBe('nb');
    expect(container.querySelectorAll('input[name="language"]')).toHaveLength(3);
    expect($('#request-username-hint')?.textContent).toContain('Bruk et kallenavn');
  });

  it('sends the request and shows the "sent" message with a link back to sign-in', async () => {
    await render('en');
    fill();
    act(() => ($('input[name="language"][value="fr"]') as HTMLInputElement).click());
    await submit();
    expect(calls).toEqual([
      { path: '/api/auth/requests', body: { username: 'kari', pin: '4321', language: 'fr' } },
    ]);
    expect($('[role="status"]')?.textContent).toBe(
      'Your request was sent. A grown-up must approve it before you can sign in.',
    );
    expect($('a[href="/login"]')?.textContent).toBe('Back to sign-in');
  });

  it('different PINs: a translated error next to the field and nothing is sent', async () => {
    await render('fr');
    fill('kari', '4321', '4322');
    await submit();
    expect(calls).toEqual([]);
    expect($('#request-pin-confirm-error')?.textContent).toBe(
      'Les deux codes PIN ne sont pas pareils. Tape-les encore une fois.',
    );
    expect(document.activeElement?.id).toBe('request-pin-confirm');
  });

  it('invalid nickname and PIN are marked and nothing is sent', async () => {
    await render('en');
    fill('k', '12');
    await submit();
    expect(calls).toEqual([]);
    expect($('#request-username')?.getAttribute('aria-invalid')).toBe('true');
    expect($('#request-pin')?.getAttribute('aria-invalid')).toBe('true');
  });

  it('a taken nickname is shown next to the field', async () => {
    answer = () => json(409, { error: { code: 'USERNAME_TAKEN' } });
    await render('en');
    fill();
    await submit();
    expect($('#request-username-error')?.textContent).toBe(
      'That nickname is taken. Pick another one.',
    );
  });

  it('429 shows the minutes to wait; 409 REQUESTS_FULL asks for a grown-up', async () => {
    answer = () => json(429, { error: { code: 'RATE_LIMITED', details: { retryAfter: 1800 } } });
    await render('en');
    fill();
    await submit();
    expect($('[role="alert"]')?.textContent).toBe(
      'You have sent many requests. Wait 30 minutes and try again.',
    );

    answer = () => json(409, { error: { code: 'REQUESTS_FULL' } });
    await submit();
    expect($('[role="alert"]')?.textContent).toBe('Too many requests are waiting. Ask a grown-up.');
  });

  it.each([
    ['en', 3600, 'You have sent many requests. Wait 60 minutes and try again.'],
    [
      'en',
      86400,
      'The request form is taking a break. Try again tomorrow, or ask a grown-up to make an account for you.',
    ],
    [
      'nb',
      86400,
      'Skjemaet tar en pause. Prøv igjen i morgen, eller be en voksen om å lage en konto til deg.',
    ],
    [
      'fr',
      3601,
      'Le formulaire fait une pause. Réessaie demain, ou demande à un adulte de te créer un compte.',
    ],
  ] as const)(
    'BUG-0038: 429 in %s after %is: minutes up to an hour, else "tomorrow"',
    async (lng, seconds, text) => {
      answer = () =>
        json(429, { error: { code: 'RATE_LIMITED', details: { retryAfter: seconds } } });
      await render(lng);
      fill();
      await submit();
      expect($('[role="alert"]')?.textContent).toBe(text);
    },
  );
});
