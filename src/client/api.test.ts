import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, onSessionEnded } from './api';

function answer(status: number, body?: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(body === undefined ? null : JSON.stringify(body), {
          status,
          headers: { 'content-type': 'application/json' },
        }),
    ),
  );
}

describe('api: ended sessions (BUG-0009)', () => {
  let off: (() => void) | undefined;

  afterEach(() => {
    off?.();
    off = undefined;
    vi.unstubAllGlobals();
  });

  it('calls the listener once on 401 AUTH_REQUIRED, with the path, and still returns the error', async () => {
    const listener = vi.fn();
    off = onSessionEnded(listener);
    answer(401, { error: { code: 'AUTH_REQUIRED' } });

    const res = await api('/api/apps/tell-time/results', { method: 'POST', body: {} });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith('/api/apps/tell-time/results');
    expect(res).toEqual({ ok: false, status: 401, code: 'AUTH_REQUIRED', details: undefined });
  });

  it.each([
    ['401 AUTH_INVALID (wrong PIN at sign-in)', 401, { error: { code: 'AUTH_INVALID' } }],
    ['401 without a body', 401, undefined],
    ['403 FORBIDDEN', 403, { error: { code: 'FORBIDDEN' } }],
    ['403 AUTH_REQUIRED (not a 401)', 403, { error: { code: 'AUTH_REQUIRED' } }],
    ['500 INTERNAL', 500, { error: { code: 'INTERNAL' } }],
    ['200', 200, { ok: true }],
  ])('does not call it for %s', async (_name, status, body) => {
    const listener = vi.fn();
    off = onSessionEnded(listener);
    answer(status, body);
    await api('/api/auth/login', { method: 'POST', body: {} });
    expect(listener).not.toHaveBeenCalled();
  });

  it('does not call it when there is no response (offline)', async () => {
    const listener = vi.fn();
    off = onSessionEnded(listener);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    expect(await api('/api/me')).toEqual({ ok: false, status: 0, code: 'NETWORK' });
    expect(listener).not.toHaveBeenCalled();
  });

  it('the returned function removes the listener; a newer listener replaces an older one', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const offFirst = onSessionEnded(first);
    off = onSessionEnded(second);
    offFirst(); // Removing a replaced listener must not remove the current one.
    answer(401, { error: { code: 'AUTH_REQUIRED' } });

    await api('/api/me');
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);

    off();
    await api('/api/me');
    expect(second).toHaveBeenCalledTimes(1);
  });
});
