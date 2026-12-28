import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminUser } from '../../shared/admin';
import type { MeUser } from '../../shared/auth';
import type { AdminReport } from '../../shared/reports';
import type { PendingRequest } from '../../shared/requests';
import { OFFERED_LOCALES, type Locale } from '../../shared/i18n/locales';
import { App } from '../App';
import { formatCreated } from '../components/admin/UserList';
import { bindDocumentLanguage, createI18n } from '../i18n';

// React needs this flag to run act() outside a test framework integration.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Midday UTC, so the date is the same day in every test machine's time zone.
const CREATED = '2026-11-26T12:00:00.000Z';

const MAMMA: MeUser = {
  id: 1,
  username: 'mamma',
  role: 'admin',
  language: 'en',
  createdAt: CREATED,
};
const KARI: MeUser = {
  id: 2,
  username: 'kari',
  role: 'learner',
  language: 'nb',
  createdAt: CREATED,
};

interface Call {
  path: string;
  method: string;
  body: unknown;
}

interface FakeServer {
  me: MeUser | null;
  users: AdminUser[];
  calls: Call[];
  /** Overrides the next admin API answer. */
  answer?: [number, unknown];
  /** ENH-0057: stored "Tell us" reports (newest first). */
  reports?: AdminReport[];
  /** ENH-0009: waiting account requests. */
  requests?: PendingRequest[];
}

function json(status: number, body: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function installFakeApi(server: FakeServer) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const path = String(input);
      const method = init.method ?? 'GET';
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      server.calls.push({ path, method, body });
      if (path === '/api/me') {
        return server.me
          ? json(200, { user: server.me })
          : json(401, { error: { code: 'AUTH_REQUIRED' } });
      }
      if (path === '/api/auth/logout') {
        server.me = null;
        return new Response(null, { status: 204 });
      }
      // ENH-0009: none unless a test sets `server.requests` (see also AccountRequests.test.tsx).
      if (path === '/api/admin/requests') return json(200, { requests: server.requests ?? [] });
      const approve = /^\/api\/admin\/requests\/(\d+)\/approve$/.exec(path);
      if (approve) {
        const request = server.requests!.find((r) => r.id === Number(approve[1]))!;
        server.requests = server.requests!.filter((r) => r !== request);
        const { username, language } = request;
        const user: AdminUser = {
          id: 50,
          username,
          role: 'learner',
          language,
          createdAt: CREATED,
        };
        server.users.push(user);
        return json(201, { user });
      }
      // ENH-0057: "Tell us" reports (none unless a test sets `server.reports`).
      if (path === '/api/admin/reports') return json(200, { reports: server.reports ?? [] });
      const report = /^\/api\/admin\/reports\/(\d+)$/.exec(path);
      if (report && method === 'DELETE') {
        const before = server.reports?.length ?? 0;
        server.reports = (server.reports ?? []).filter((r) => r.id !== Number(report[1]));
        return before === server.reports.length
          ? json(404, { error: { code: 'NOT_FOUND' } })
          : new Response(null, { status: 204 });
      }
      if (path === '/api/admin/users') {
        if (server.answer) {
          const [status, answer] = server.answer;
          server.answer = undefined;
          return json(status, answer);
        }
        if (method === 'GET') return json(200, { users: server.users });
        const b = body as { username: string; role: 'learner' | 'admin'; language: 'en' | 'nb' };
        const user: AdminUser = {
          id: server.users.length + 10,
          username: b.username,
          role: b.role,
          language: b.language,
          createdAt: CREATED,
        };
        server.users.push(user);
        return json(201, { user });
      }
      // ENH-0008: PATCH/DELETE /api/admin/users/:id and POST .../unlock
      const match = /^\/api\/admin\/users\/(\d+)(\/unlock)?$/.exec(path);
      if (match) {
        if (server.answer) {
          const [status, answer] = server.answer;
          server.answer = undefined;
          return json(status, answer);
        }
        const id = Number(match[1]);
        const index = server.users.findIndex((u) => u.id === id);
        if (index === -1) return json(404, { error: { code: 'NOT_FOUND' } });
        if (method === 'DELETE') {
          server.users.splice(index, 1);
          return new Response(null, { status: 204 });
        }
        const changes = (match[2] ? { lockedUntil: null } : body) as Partial<AdminUser> & {
          pin?: string;
        };
        const rest = { ...changes };
        delete rest.pin; // never echoed back
        const user: AdminUser = { ...server.users[index]!, ...rest };
        if (rest.username) user.username = rest.username.toLowerCase();
        server.users[index] = user;
        return json(200, { user });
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

describe('Admin console (/admin, ENH-0007)', () => {
  let container: HTMLDivElement;
  let root: Root;
  let unbind: () => void;
  let server: FakeServer;

  /** Renders in `lng`. The signed-in user's stored language is `lng` too (it wins, ENH-0005). */
  async function renderApp(lng: Locale, path = '/admin') {
    if (server.me) server.me = { ...server.me, language: lng };
    window.history.replaceState(null, '', path);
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

  const $ = <T extends Element = HTMLElement>(selector: string) =>
    container.querySelector<T>(selector);

  function input(id: string): HTMLInputElement {
    const el = $<HTMLInputElement>(`#${id}`);
    if (!el) throw new Error(`no input #${id}`);
    return el;
  }

  function byText<T extends HTMLElement>(selector: string, text: string): T {
    const found = [...container.querySelectorAll<T>(selector)].find(
      (el) => el.textContent?.trim() === text,
    );
    if (!found) throw new Error(`no ${selector} "${text}"`);
    return found;
  }

  function radio(text: string): HTMLInputElement {
    const label = byText<HTMLLabelElement>('label.choice__option', text);
    return label.querySelector('input') as HTMLInputElement;
  }

  function type(el: HTMLInputElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      setter?.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  async function click(el: HTMLElement) {
    await act(async () => el.click());
    await settle();
  }

  async function fillAndSubmit(values: {
    username: string;
    pin: string;
    pinConfirm?: string;
    role?: string;
    language?: string;
  }) {
    type(input('new-user-username'), values.username);
    if (values.role) await click(radio(values.role));
    type(input('new-user-pin'), values.pin);
    type(input('new-user-pin-confirm'), values.pinConfirm ?? values.pin);
    if (values.language) await click(radio(values.language));
    await act(async () => {
      $('form.admin-form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await settle();
  }

  const usernames = () =>
    [...container.querySelectorAll('.user-card__name')].map((el) => el.textContent);
  const posts = () =>
    server.calls.filter((c) => c.path === '/api/admin/users' && c.method === 'POST');

  beforeEach(() => {
    document.cookie = 'lang=; Path=/; Max-Age=0';
    server = { me: MAMMA, users: [MAMMA, KARI], calls: [] };
    installFakeApi(server);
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

  describe('home page link', () => {
    it('an admin sees an "Admin" link that opens /admin without a reload', async () => {
      await renderApp('en', '/');
      const link = byText<HTMLAnchorElement>('a', 'Admin');
      expect(link.getAttribute('href')).toBe('/admin');

      await click(link);
      expect(window.location.pathname).toBe('/admin');
      expect($('h1')?.textContent).toBe('Admin');
    });

    it('a learner does not see it', async () => {
      server.me = KARI;
      await renderApp('nb', '/');
      expect(container.textContent).toContain('Ohoi, kari!');
      expect(container.querySelector('a[href="/admin"]')).toBeNull();
    });
  });

  describe('access', () => {
    it('a learner opening /admin is sent to the home page and the API is never asked', async () => {
      server.me = KARI;
      await renderApp('en');
      expect(window.location.pathname).toBe('/');
      expect(container.textContent).toContain('Ahoy, kari!');
      expect(server.calls.some((c) => c.path.startsWith('/api/admin'))).toBe(false);
    });

    it('signed out, /admin goes to the login page', async () => {
      server.me = null;
      await renderApp('en');
      expect(window.location.pathname).toBe('/login');
      expect($('#login-username')).not.toBeNull();
    });

    it('a 401 from the list (session ended) signs out and shows the login page', async () => {
      server.answer = [401, { error: { code: 'AUTH_REQUIRED' } }];
      await renderApp('en');
      await settle();
      expect(window.location.pathname).toBe('/login');
    });

    it('a 403 from the list sends the browser home', async () => {
      server.answer = [403, { error: { code: 'FORBIDDEN' } }];
      await renderApp('en');
      expect(window.location.pathname).toBe('/');
    });
  });

  describe('user list', () => {
    it('shows every user sorted by username with role, language and created date (en)', async () => {
      server.users = [MAMMA, KARI];
      await renderApp('en');
      expect(usernames()).toEqual(['kari', 'mamma']);
      const cards = [...container.querySelectorAll('.user-card')].map((c) => c.textContent);
      expect(cards[0]).toContain('Kid');
      expect(cards[0]).toContain('Norsk (bokmål)');
      expect(cards[1]).toContain('Grown-up');
      expect(cards[1]).toContain('English');
      expect(cards[0]).toContain(formatCreated(CREATED, 'en'));
      expect(container.querySelector('time')?.getAttribute('datetime')).toBe(CREATED);
      expect(container.textContent).not.toMatch(/pbkdf2|pin_?hash/i);
    });

    it('is translated to Norwegian, including the date format', async () => {
      await renderApp('nb');
      expect($('h1')?.textContent).toBe('Admin');
      expect(container.textContent).toContain('Brukere');
      expect(container.textContent).toContain('Barn');
      expect(container.textContent).toContain('Voksen');
      expect(container.textContent).toContain(formatCreated(CREATED, 'nb'));
      expect(formatCreated(CREATED, 'nb', 'UTC')).toBe('26. nov. 2026');
      expect(formatCreated(CREATED, 'en', 'UTC')).toBe('Nov 26, 2026');
      expect(document.documentElement.lang).toBe('nb');
    });

    it('shows a translated error if the list cannot be loaded', async () => {
      server.answer = [500, { error: { code: 'INTERNAL' } }];
      await renderApp('en');
      expect($('[role="alert"]')?.textContent).toContain('Something went wrong on our side');
    });
  });

  describe('new user form', () => {
    it('has translated labels, a number keypad for PINs and big radio choices', async () => {
      await renderApp('en');
      expect($('label[for="new-user-username"]')?.textContent).toBe('Username');
      expect($('label[for="new-user-pin"]')?.textContent).toBe('PIN');
      expect($('label[for="new-user-pin-confirm"]')?.textContent).toBe('Type the PIN again');
      for (const id of ['new-user-pin', 'new-user-pin-confirm']) {
        expect(input(id).type).toBe('password');
        expect(input(id).getAttribute('inputmode')).toBe('numeric');
        expect(input(id).maxLength).toBe(8);
      }
      const legends = [...container.querySelectorAll('legend')].map((l) => l.textContent);
      expect(legends).toEqual(['Who is it for?', 'Language']);
      expect(radio('Kid').checked).toBe(true);
      expect(radio('English').checked).toBe(true);
    });

    it('ENH-0036: offers only OFFERED languages (no Français until ENH-0041), even to a French admin', async () => {
      await renderApp('fr');
      const options = [...container.querySelectorAll<HTMLInputElement>('input[name="language"]')];
      expect(options.map((r) => r.value)).toEqual([...OFFERED_LOCALES]);
      // A French admin's own language is not offered yet, so the form starts on English.
      if (!OFFERED_LOCALES.includes('fr')) expect(radio('English').checked).toBe(true);
    });

    it('creates a kid: sends the right body, the user appears at once, the form empties', async () => {
      await renderApp('en');
      await fillAndSubmit({ username: ' Ola ', pin: '4321', language: 'Norsk (bokmål)' });

      expect(posts()).toEqual([
        {
          path: '/api/admin/users',
          method: 'POST',
          body: { username: 'ola', pin: '4321', role: 'learner', language: 'nb' },
        },
      ]);
      expect(usernames()).toEqual(['kari', 'mamma', 'ola']);
      expect(input('new-user-username').value).toBe('');
      expect(input('new-user-pin').value).toBe('');
      expect(input('new-user-pin-confirm').value).toBe('');
    });

    it('in Norwegian: the language choice starts on Norwegian', async () => {
      await renderApp('nb');
      expect(radio('Norsk (bokmål)').checked).toBe(true);
      await fillAndSubmit({ username: 'ola', pin: '4321' });
      expect(posts()[0]?.body).toMatchObject({ language: 'nb', role: 'learner' });
    });

    it('a grown-up needs 6 to 8 digits: the hint changes and a short PIN is caught', async () => {
      await renderApp('en');
      expect($('#new-user-pin-hint')?.textContent).toBe("A kid's PIN is 4 to 8 numbers.");
      await fillAndSubmit({ username: 'pappa', pin: '12345', role: 'Grown-up' });

      expect($('#new-user-pin-error')?.textContent).toBe(
        "A grown-up's PIN must be 6 to 8 numbers.",
      );
      expect(input('new-user-pin').getAttribute('aria-invalid')).toBe('true');
      expect(input('new-user-pin').getAttribute('aria-describedby')).toBe('new-user-pin-error');
      expect(document.activeElement).toBe(input('new-user-pin'));
      expect(posts()).toHaveLength(0);

      await fillAndSubmit({ username: 'pappa', pin: '135792' });
      expect(posts()[0]?.body).toEqual({
        username: 'pappa',
        pin: '135792',
        role: 'admin',
        language: 'en',
      });
    });

    it('different PINs or a bad username are caught before sending (nb)', async () => {
      await renderApp('nb');
      await fillAndSubmit({ username: 'ola', pin: '4321', pinConfirm: '4322' });
      expect($('#new-user-pin-confirm-error')?.textContent).toBe(
        'De to PIN-kodene er ikke like. Skriv dem igjen.',
      );
      expect(document.activeElement).toBe(input('new-user-pin-confirm'));

      await fillAndSubmit({ username: 'o!', pin: '4321' });
      expect($('#new-user-username-error')?.textContent).toBe(
        'Bruk 3 til 20 bokstaver (a-z), tall, - eller _.',
      );
      expect(document.activeElement).toBe(input('new-user-username'));
      expect(posts()).toHaveLength(0);
    });

    it('a taken username shows "That username is taken" and adds nobody', async () => {
      await renderApp('en');
      server.answer = [409, { error: { code: 'USERNAME_TAKEN' } }];
      await fillAndSubmit({ username: 'KARI', pin: '4321' });

      expect($('#new-user-username-error')?.textContent).toContain('That username is taken');
      expect(document.activeElement).toBe(input('new-user-username'));
      expect(usernames()).toEqual(['kari', 'mamma']);
      expect($('[role="status"]')?.textContent).toBe('');
    });

    it('a server VALIDATION answer marks the fields it names', async () => {
      await renderApp('en');
      server.answer = [400, { error: { code: 'VALIDATION', details: { fields: ['pin'] } } }];
      await fillAndSubmit({ username: 'ola', pin: '4321' });
      expect($('#new-user-pin-error')?.textContent).toBe('The PIN must be 4 to 8 numbers.');
    });

    it('any other error is shown as translated text', async () => {
      await renderApp('nb');
      server.answer = [500, { error: { code: 'INTERNAL' } }];
      await fillAndSubmit({ username: 'ola', pin: '4321' });
      expect($('form [role="alert"]')?.textContent).toBe(
        'Noe gikk galt hos oss. Prøv igjen senere.',
      );
    });

    it('a 401 on create signs out and shows the login page', async () => {
      await renderApp('en');
      server.answer = [401, { error: { code: 'AUTH_REQUIRED' } }];
      await fillAndSubmit({ username: 'ola', pin: '4321' });
      await settle();
      expect(window.location.pathname).toBe('/login');
    });

    it('the back link goes to the home page', async () => {
      await renderApp('en');
      await click(byText<HTMLAnchorElement>('a', 'Back to the home page'));
      expect(window.location.pathname).toBe('/');
      expect(container.textContent).toContain('Ahoy, mamma!');
    });
  });

  describe('"give this to your child" card (ENH-0023)', () => {
    const lines = () =>
      [...container.querySelectorAll('[role="status"] p')].map((el) => el.textContent);
    const cardClose = () => $<HTMLButtonElement>('.child-card button');

    it.each([
      [
        'en',
        'Kid',
        "Tell your child the PIN you chose. We can't show it again.",
        'Tell siri they can sign in now with the PIN they chose.',
        'Close',
      ],
      [
        'nb',
        'Barn',
        'Fortell barnet PIN-koden du valgte. Vi kan ikke vise den igjen.',
        'Si til siri at de kan logge inn nå med PIN-koden de valgte.',
        'Lukk',
      ],
      [
        'fr',
        'Enfant',
        'Donnez à votre enfant le code PIN que vous avez choisi. Nous ne pourrons plus l’afficher.',
        'Dites à siri qu’il ou elle peut se connecter maintenant avec le code PIN choisi.',
        'Fermer',
      ],
    ] as const)('shows both texts (%s)', async (lng, kid, created, approved, close) => {
      server.requests = [{ id: 7, username: 'siri', language: 'nb', createdAt: CREATED }];
      await renderApp(lng);
      expect(lines()).toEqual([]);
      await fillAndSubmit({ username: 'ola', pin: '4321' });
      expect(lines()).toEqual(['ola', kid, created]);
      expect(cardClose()?.textContent).toBe(close);

      await click($('.admin-request button')!);
      expect(lines()).toEqual(['siri', kid, approved]);
    });

    it.each([
      ['en', 'Grown-up', "Pass on the PIN you chose. We can't show it again."],
      ['nb', 'Voksen', 'Gi videre PIN-koden du valgte. Vi kan ikke vise den igjen.'],
      [
        'fr',
        'Adulte',
        'Transmettez le code PIN que vous avez choisi. Nous ne pourrons plus l’afficher.',
      ],
    ] as const)('does not say "your child" for a grown-up (%s)', async (lng, role, text) => {
      await renderApp(lng);
      await fillAndSubmit({ username: 'pappa', pin: '135792', role });
      expect(lines()).toEqual(['pappa', role, text]);
    });

    it('has the PIN nowhere in the page after submit, not even in a field', async () => {
      await renderApp('en');
      await fillAndSubmit({ username: 'ola', pin: '73915' });
      expect(cardClose()).not.toBeNull();
      expect(document.documentElement.outerHTML).not.toContain('73915');
      for (const el of container.querySelectorAll('input')) expect(el.value).not.toContain('73915');
    });

    it('is the one status region: always there, text only, no second announcement', async () => {
      server.requests = [{ id: 7, username: 'siri', language: 'nb', createdAt: CREATED }];
      await renderApp('en');
      const region = $('[role="status"]');
      expect(region).not.toBeNull();
      await click($('.admin-request button')!);
      expect(container.querySelectorAll('[role="status"]')).toHaveLength(1);
      expect($('[role="status"]')).toBe(region);
      expect(region?.querySelector('button')).toBeNull();
      for (const el of container.querySelectorAll('[aria-live]')) expect(el.textContent).toBe('');
    });

    it('takes the focus to Close; closing goes to the username field', async () => {
      await renderApp('en');
      await fillAndSubmit({ username: 'ola', pin: '4321' });
      expect(document.activeElement).toBe(cardClose());
      await click(cardClose()!);
      expect(cardClose()).toBeNull();
      expect(lines()).toEqual([]);
      expect(document.activeElement).toBe(input('new-user-username'));
    });

    it('after an approval, closing goes to the Requests heading', async () => {
      server.requests = [{ id: 7, username: 'siri', language: 'nb', createdAt: CREATED }];
      await renderApp('en');
      await click($('.admin-request button')!);
      expect(document.activeElement).toBe(cardClose());
      await click(cardClose()!);
      expect(document.activeElement).toBe($('#admin-requests'));
      expect($('#admin-requests')?.textContent).toBe('Requests (0)');
    });

    it('another new user replaces the card', async () => {
      await renderApp('en');
      await fillAndSubmit({ username: 'ola', pin: '4321' });
      await fillAndSubmit({ username: 'per', pin: '4321' });
      expect(container.querySelectorAll('.child-card__name')).toHaveLength(1);
      expect(lines()[0]).toBe('per');
      expect(document.activeElement).toBe(cardClose());
    });

    it('goes away when its user is edited, so it never shows an old name or PIN reminder', async () => {
      await renderApp('en');
      await fillAndSubmit({ username: 'ola', pin: '4321' });
      await click($('button[aria-label="Edit ola"]')!);
      type($<HTMLInputElement>('dialog input[name="username"]')!, 'ola2');
      await act(async () => {
        $('dialog form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      });
      await settle();
      expect(usernames()).toContain('ola2');
      expect(cardClose()).toBeNull();
    });

    it('goes away when its user is deleted, not when another one is', async () => {
      await renderApp('en');
      await fillAndSubmit({ username: 'ola', pin: '4321' });
      for (const [name, left] of [
        ['kari', 'ola'],
        ['ola', undefined],
      ] as const) {
        await click($(`button[aria-label="Delete ${name}"]`)!);
        await click(byText('dialog button', 'Yes, delete'));
        expect(lines()[0]).toBe(left);
      }
    });
  });

  describe('edit, reset PIN, unlock, delete (ENH-0008)', () => {
    const button = (label: string) => {
      const found = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
      if (!found) throw new Error(`no button "${label}"`);
      return found;
    };
    const dialog = () => container.querySelector('dialog');
    const sent = (method: string) =>
      server.calls.filter((c) => c.path.startsWith('/api/admin/users/') && c.method === method);

    async function submitEdit() {
      await act(async () => {
        dialog()
          ?.querySelector('form')
          ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      });
      await settle();
    }

    it('each card has Edit and Delete buttons named after the user (en + nb)', async () => {
      await renderApp('en');
      expect(button('Edit kari').textContent).toBe('Edit');
      expect(button('Delete kari').textContent).toBe('Delete');
      expect(container.querySelector('button[aria-label="Unlock kari"]')).toBeNull();
      act(() => root.unmount());
      root = createRoot(container);
      await renderApp('nb');
      expect(button('Endre kari').textContent).toBe('Endre');
      expect(button('Slett kari').textContent).toBe('Slett');
    });

    it('a locked user shows "Locked (N min)" and Unlock clears it', async () => {
      const until = new Date(Date.now() + 14 * 60_000 + 30_000).toISOString();
      server.users = [MAMMA, { ...KARI, lockedUntil: until }];
      await renderApp('en');
      expect(container.querySelector('.user-card__locked')?.textContent).toBe('Locked (15 min)');

      await click(button('Unlock kari'));
      expect(sent('POST').map((c) => c.path)).toEqual(['/api/admin/users/2/unlock']);
      expect(container.querySelector('.user-card__locked')).toBeNull();
      expect($('.admin__notice')?.textContent).toBe('kari can sign in again.');
    });

    it.each([
      ['en', 'Locked (24 h)'],
      ['nb', 'Låst (24 t)'],
      ['fr', 'Bloqué (24 h)'],
    ] as const)('BUG-0038: a daily lock shows whole hours (%s)', async (lng, text) => {
      const until = new Date(Date.now() + 24 * 60 * 60_000 - 30_000).toISOString();
      server.users = [MAMMA, { ...KARI, lockedUntil: until }];
      await renderApp(lng);
      expect(container.querySelector('.user-card__locked')?.textContent).toBe(text);
    });

    it('61 minutes left shows "Locked (2 h)", 60 minutes still "Locked (60 min)"', async () => {
      server.users = [
        MAMMA,
        { ...KARI, lockedUntil: new Date(Date.now() + 60 * 60_000 + 30_000).toISOString() },
      ];
      await renderApp('en');
      expect(container.querySelector('.user-card__locked')?.textContent).toBe('Locked (2 h)');
      act(() => root.unmount());
      root = createRoot(container);
      server.users = [
        MAMMA,
        { ...KARI, lockedUntil: new Date(Date.now() + 59 * 60_000 + 30_000).toISOString() },
      ];
      await renderApp('en');
      expect(container.querySelector('.user-card__locked')?.textContent).toBe('Locked (60 min)');
    });

    it('reset a PIN: typed twice, only the PIN is sent, the dialog closes', async () => {
      await renderApp('en');
      await click(button('Edit kari'));
      expect(dialog()?.hasAttribute('open')).toBe(true);
      expect(dialog()?.querySelector('h2')?.textContent).toBe('Edit kari');
      expect(input('edit-user-username').value).toBe('kari');
      expect(input('edit-user-pin').getAttribute('inputmode')).toBe('numeric');

      type(input('edit-user-pin'), '5678');
      type(input('edit-user-pin-confirm'), '5679');
      await submitEdit();
      expect($('#edit-user-pin-confirm-error')?.textContent).toBe(
        'The two PINs are not the same. Type them again.',
      );
      expect(sent('PATCH')).toHaveLength(0);

      type(input('edit-user-pin-confirm'), '5678');
      await submitEdit();
      expect(sent('PATCH')).toEqual([
        { path: '/api/admin/users/2', method: 'PATCH', body: { pin: '5678' } },
      ]);
      expect(dialog()).toBeNull();
      expect($('.admin__notice')?.textContent).toBe('Changes for kari saved.');
    });

    it('rename and language change are sent and shown in the list', async () => {
      await renderApp('en');
      await click(button('Edit kari'));
      type(input('edit-user-username'), 'Ada');
      const english = [...(dialog()?.querySelectorAll('label.choice__option') ?? [])].find(
        (l) => l.textContent === 'English',
      );
      await click(english?.querySelector('input') as HTMLInputElement);
      await submitEdit();
      expect(sent('PATCH')[0]?.body).toEqual({ username: 'ada', language: 'en' });
      expect(usernames()).toEqual(['ada', 'mamma']);
    });

    it('ENH-0036: the language choice is OFFERED languages only, plus a hidden one the user already has', async () => {
      const editLanguages = () =>
        [
          ...(dialog()?.querySelectorAll<HTMLInputElement>('input[name="edit-language"]') ?? []),
        ].map((r) => r.value);
      await renderApp('fr');
      await click(button('Modifier kari'));
      expect(editLanguages()).toEqual([...OFFERED_LOCALES]);

      act(() => root.unmount());
      root = createRoot(container);
      server.users = [MAMMA, { ...KARI, language: 'fr' }];
      server.calls = [];
      await renderApp('en');
      await click(button('Edit kari'));
      const expected = OFFERED_LOCALES.includes('fr')
        ? [...OFFERED_LOCALES]
        : [...OFFERED_LOCALES, 'fr'];
      expect(editLanguages()).toEqual(expected);
      expect(
        dialog()?.querySelector<HTMLInputElement>('input[name="edit-language"][value="fr"]')
          ?.checked,
      ).toBe(true);
      // Saving without touching the language keeps French (it is not sent at all).
      type(input('edit-user-pin'), '5678');
      type(input('edit-user-pin-confirm'), '5678');
      await submitEdit();
      expect(sent('PATCH')[0]?.body).toEqual({ pin: '5678' });
    });

    it('promoting a kid needs a 6 to 8 digit PIN before anything is sent', async () => {
      await renderApp('en');
      await click(button('Edit kari'));
      const grownUp = [...(dialog()?.querySelectorAll('label.choice__option') ?? [])].find(
        (l) => l.textContent === 'Grown-up',
      );
      await click(grownUp?.querySelector('input') as HTMLInputElement);
      expect($('#edit-user-pin-hint')?.textContent).toBe(
        'A grown-up needs a new PIN of 6 to 8 numbers.',
      );
      await submitEdit();
      expect($('#edit-user-pin-error')?.textContent).toBe(
        "A grown-up's PIN must be 6 to 8 numbers.",
      );
      expect(document.activeElement).toBe(input('edit-user-pin'));
      expect(sent('PATCH')).toHaveLength(0);
    });

    it('LAST_ADMIN and USERNAME_TAKEN are shown in the dialog, translated (nb)', async () => {
      await renderApp('nb');
      await click(button('Endre mamma'));
      type(input('edit-user-username'), 'kari');
      server.answer = [409, { error: { code: 'USERNAME_TAKEN' } }];
      await submitEdit();
      expect($('#edit-user-username-error')?.textContent).toBe(
        'Det brukernavnet er tatt. Velg et annet.',
      );
      type(input('edit-user-username'), 'mamma');
      server.answer = [409, { error: { code: 'LAST_ADMIN' } }];
      const kid = [...(dialog()?.querySelectorAll('label.choice__option') ?? [])].find(
        (l) => l.textContent === 'Barn',
      );
      await click(kid?.querySelector('input') as HTMLInputElement);
      await submitEdit();
      expect(dialog()?.querySelector('[role="alert"]')?.textContent).toBe(
        'Det må alltid være minst én voksen. Gjør noen andre til voksen først.',
      );
      expect(dialog()).not.toBeNull();
    });

    it('Cancel and Escape close the edit dialog without sending anything', async () => {
      await renderApp('en');
      await click(button('Edit kari'));
      await click(byText<HTMLButtonElement>('dialog button', 'Cancel'));
      expect(dialog()).toBeNull();
      await click(button('Edit kari'));
      await act(async () => {
        dialog()?.dispatchEvent(new Event('cancel', { cancelable: true }));
      });
      expect(dialog()).toBeNull();
      expect(sent('PATCH')).toHaveLength(0);
    });

    it('Delete asks first, naming the user and the lost progress; Cancel keeps them', async () => {
      await renderApp('en');
      await click(button('Delete kari'));
      expect(dialog()?.querySelector('h2')?.textContent).toBe('Delete kari?');
      expect(dialog()?.textContent).toContain(
        "kari and all of their progress will be lost. This can't be undone.",
      );
      expect(document.activeElement?.textContent).toBe('Cancel');
      await click(byText<HTMLButtonElement>('dialog button', 'Cancel'));
      expect(dialog()).toBeNull();
      expect(sent('DELETE')).toHaveLength(0);
      expect(usernames()).toEqual(['kari', 'mamma']);

      await click(button('Delete kari'));
      await click(byText<HTMLButtonElement>('dialog button', 'Yes, delete'));
      expect(sent('DELETE').map((c) => c.path)).toEqual(['/api/admin/users/2']);
      expect(usernames()).toEqual(['mamma']);
      expect($('.admin__notice')?.textContent).toBe('kari was deleted.');
    });

    it('deleting yourself shows the translated CANNOT_DELETE_SELF text', async () => {
      await renderApp('en');
      await click(button('Delete mamma'));
      server.answer = [409, { error: { code: 'CANNOT_DELETE_SELF' } }];
      await click(byText<HTMLButtonElement>('dialog button', 'Yes, delete'));
      expect(dialog()?.querySelector('[role="alert"]')?.textContent).toBe(
        "You can't delete your own account.",
      );
      expect(usernames()).toEqual(['kari', 'mamma']);
    });
  });

  describe('Reports (ENH-0057)', () => {
    const report = (id: number, patch: Partial<AdminReport> = {}): AdminReport => ({
      id,
      username: 'kari',
      kind: 'bug',
      message: `report ${id}`,
      path: '/apps/math',
      appId: 'math',
      lang: 'nb',
      version: 'abc1234',
      screen: '390x844',
      textScale: 200,
      createdAt: CREATED,
      ...patch,
    });
    const items = () => [...container.querySelectorAll<HTMLLIElement>('.admin-report')];
    const heading = () => $('#admin-reports');

    it('comes first on the page; with none: "Reports (0)" and "No reports right now."', async () => {
      await renderApp('en');
      const sections = [...container.querySelectorAll('main.admin section')];
      expect(sections[0]?.classList.contains('admin-reports')).toBe(true);
      expect(heading()?.textContent).toBe('Reports (0)');
      expect($('.admin-reports__empty')?.textContent).toBe('No reports right now.');
      expect(byTextOrNull('button', 'Copy all')).toBeNull();
    });

    function byTextOrNull(selector: string, text: string) {
      return (
        [...container.querySelectorAll<HTMLElement>(selector)].find(
          (el) => el.textContent?.trim() === text,
        ) ?? null
      );
    }

    it('lists who, kind, plain text with line breaks, where, language, version, screen, text size', async () => {
      server.reports = [
        report(2, {
          kind: 'idea',
          message: 'line one\n<b>not bold</b>',
          appId: null,
          path: '/rewards',
        }),
        report(1),
      ];
      await renderApp('en');
      expect(heading()?.textContent).toBe('Reports (2)');
      const [first, second] = items();
      expect(first?.querySelector('.user-card__name')?.textContent).toBe('kari');
      expect(first?.querySelector('.admin-report__kind')?.textContent).toBe('I have an idea');
      const text = first?.querySelector('[data-testid="admin-report-text"]');
      expect(text?.textContent).toBe('line one\n<b>not bold</b>');
      expect(text?.querySelector('b')).toBeNull();
      expect(first?.textContent).toContain('Where/rewards');
      expect(second?.querySelector('.admin-report__kind')?.textContent).toBe('Something is wrong');
      // The game's name comes from its catalog; this test's i18n has no app catalogs, so the
      // fallback (the id) shows. UserProgress.test.tsx covers the translated names.
      expect(second?.textContent).toContain('Wheremath');
      expect(second?.textContent).toContain('LanguageNorsk (bokmål)');
      expect(second?.textContent).toContain('Versionabc1234');
      expect(second?.textContent).toContain('Screen390 × 844');
      expect(second?.textContent).toContain('Text size200 %');
      expect(second?.querySelector('time')?.getAttribute('datetime')).toBe(CREATED);
    });

    it('"Done" deletes one; focus moves to the next report, then to the heading', async () => {
      server.reports = [report(3), report(2), report(1)];
      await renderApp('en');
      await click(
        container.querySelector<HTMLButtonElement>(
          '[aria-label="Done: remove the report from kari"]',
        )!,
      );
      expect(server.calls.filter((c) => c.method === 'DELETE').map((c) => c.path)).toEqual([
        '/api/admin/reports/3',
      ]);
      expect(items().map((li) => li.textContent)).toEqual([
        expect.stringContaining('report 2'),
        expect.stringContaining('report 1'),
      ]);
      expect(heading()?.textContent).toBe('Reports (2)');
      expect(document.activeElement).toBe(items()[0]);
      // The last one: focus goes back up to the next newer one.
      await click(items()[1]!.querySelector('button')!);
      expect(document.activeElement).toBe(items()[0]);
      await click(items()[0]!.querySelector('button')!);
      expect(items()).toHaveLength(0);
      expect(document.activeElement).toBe(heading());
      expect($('.admin-reports__empty')?.textContent).toBe('No reports right now.');
    });

    it('"Copy all" puts every report on the clipboard as plain text and says "Copied"', async () => {
      const writeText = vi.fn(async () => {});
      vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
      server.reports = [
        report(2, { message: 'two\nlines', kind: 'idea', appId: null, path: '/' }),
        report(1),
      ];
      await renderApp('nb');
      await click(byText<HTMLButtonElement>('button', 'Kopier alle'));
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText.mock.calls[0]).toEqual([
        [
          'SkillQuest reports (2)',
          '',
          '1. IDEA from kari, 2026-11-26 12:00 UTC',
          '   Where: /; language nb; version abc1234; screen 390x844; text 200%',
          '   > two',
          '   > lines',
          '',
          '2. BUG from kari, 2026-11-26 12:00 UTC',
          '   Where: /apps/math (game math); language nb; version abc1234; screen 390x844; text 200%',
          '   > report 1',
          '',
        ].join('\n'),
      ]);
      expect($('.admin-reports__notice')?.textContent).toBe('Kopiert');
    });

    it('a failed copy says so', async () => {
      vi.stubGlobal('navigator', {
        ...navigator,
        clipboard: { writeText: async () => Promise.reject(new Error('denied')) },
      });
      server.reports = [report(1)];
      await renderApp('fr');
      await click(byText<HTMLButtonElement>('button', 'Tout copier'));
      expect($('.admin-reports [role="alert"]')?.textContent).toBe(
        'Impossible de copier. Réessayez.',
      );
    });
  });
});
