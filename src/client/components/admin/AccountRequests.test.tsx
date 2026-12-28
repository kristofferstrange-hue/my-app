import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminUser } from '../../../shared/admin';
import type { PendingRequest } from '../../../shared/requests';
import { createI18n } from '../../i18n';
import { AccountRequests } from './AccountRequests';

// ENH-0009: "Requests (N)" on /admin.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const daysBack = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

let container: HTMLDivElement;
let root: Root;
let requests: PendingRequest[];
let calls: string[];
let next: Response | null;
let onApproved: ReturnType<typeof vi.fn<(user: AdminUser) => void>>;

beforeEach(() => {
  requests = [
    { id: 7, username: 'kari', language: 'nb', createdAt: daysBack(3) },
    { id: 9, username: 'per', language: 'fr', createdAt: daysBack(0) },
  ];
  calls = [];
  next = null;
  onApproved = vi.fn<(user: AdminUser) => void>();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const path = String(input);
      calls.push(`${init.method ?? 'GET'} ${path}`);
      if (next) {
        const res = next;
        next = null;
        return res;
      }
      if (path === '/api/admin/requests') return json(200, { requests });
      const m = /^\/api\/admin\/requests\/(\d+)\/(approve|reject)$/.exec(path);
      if (!m) return json(404, { error: { code: 'NOT_FOUND' } });
      const request = requests.find((r) => r.id === Number(m[1]))!;
      requests = requests.filter((r) => r !== request);
      if (m[2] === 'reject') return new Response(null, { status: 204 });
      return json(201, {
        user: { id: 50, username: request.username, role: 'learner', language: request.language },
      });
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

async function flush() {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

async function render(lng: 'en' | 'nb' | 'fr' = 'en') {
  const i18n = createI18n({ lng });
  await act(async () => {
    root.render(
      <I18nextProvider i18n={i18n}>
        <AccountRequests onApproved={onApproved} />
      </I18nextProvider>,
    );
    await flush();
  });
}

const $ = (selector: string) => container.querySelector<HTMLElement>(selector);
const names = () =>
  [...container.querySelectorAll('.admin-request .user-card__name')].map((n) => n.textContent);
const button = (label: string) => $(`button[aria-label="${label}"]`)!;

async function click(el: HTMLElement) {
  await act(async () => {
    el.click();
    await flush();
  });
}

describe('AccountRequests (ENH-0009)', () => {
  it('shows "Requests (N)" with nickname, language and how long ago, in the API order', async () => {
    await render('en');
    expect($('h2')?.textContent).toBe('Requests (2)');
    expect(names()).toEqual(['kari', 'per']);
    const first = $('.admin-request')!.textContent;
    expect(first).toContain('Norsk (bokmål)');
    expect(first).toContain('3 days ago');
    expect(container.querySelectorAll('.admin-request')[1]?.textContent).toContain('today');
  });

  it('says so when nothing is waiting', async () => {
    requests = [];
    await render('nb');
    expect($('h2')?.textContent).toBe('Forespørsler (0)');
    expect($('.admin-requests__empty')?.textContent).toBe('Ingen forespørsler venter.');
  });

  it('Approve creates the learner, removes the request and tells the page', async () => {
    await render('en');
    await click(button('Approve kari'));
    expect(calls).toContain('POST /api/admin/requests/7/approve');
    expect(names()).toEqual(['per']);
    expect(onApproved).toHaveBeenCalledWith(expect.objectContaining({ username: 'kari' }));
    // ENH-0023: the page's ChildCard announces it; no second announcement here.
    expect($('.admin-requests__notice')?.textContent).toBe('');
  });

  it('Reject asks first; Cancel changes nothing; confirm removes the request', async () => {
    await render('en');
    await click(button('Reject kari'));
    expect($('dialog h2')?.textContent).toBe('Reject the request from kari?');
    expect(document.activeElement?.textContent).toBe('Cancel');
    await click(document.activeElement as HTMLElement);
    expect($('dialog')).toBeNull();
    expect(calls.filter((c) => c.startsWith('POST'))).toEqual([]);

    await click(button('Reject kari'));
    await click([...container.querySelectorAll<HTMLElement>('dialog button')][1]!);
    expect(calls).toContain('POST /api/admin/requests/7/reject');
    expect($('dialog')).toBeNull();
    expect(names()).toEqual(['per']);
    expect($('.admin-requests__notice')?.textContent).toBe('The request from kari was removed.');
  });

  it('409 USERNAME_TAKEN keeps the request and explains it', async () => {
    await render('en');
    next = json(409, { error: { code: 'USERNAME_TAKEN' } });
    await click(button('Approve kari'));
    expect(names()).toEqual(['kari', 'per']);
    expect($('[role="alert"]')?.textContent).toContain('Someone already has the name kari');
    expect(onApproved).not.toHaveBeenCalled();
  });

  it('404 (handled in another tab) refreshes the list', async () => {
    await render('en');
    requests = [requests[1]!];
    next = json(404, { error: { code: 'NOT_FOUND' } });
    await click(button('Approve kari'));
    expect(calls.filter((c) => c === 'GET /api/admin/requests')).toHaveLength(2);
    expect(names()).toEqual(['per']);
    expect($('.admin-requests__notice')?.textContent).toBe(
      'That request was already handled. The list is up to date now.',
    );
  });
});
