import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeResponse } from '../../shared/auth';
import { createApp } from '../app';
import { createAccountRequest } from '../db/accountRequests';
import { FAKE_PIN_HASH, resetDb } from '../db/test-helpers';
import { findUserByUsername } from '../db/users';
import {
  ORIGIN,
  createTestUser,
  get,
  postJson,
  sidCookie,
  testEnv,
  type TestApp,
} from '../test/api';

// ENH-0036: French is stored on the account and accepted by every API that takes a language
// (it is hidden from the kids' pickers, not from the API). Needs migration 0005.

let app: TestApp;

async function signIn(username: string, pin: string): Promise<string> {
  const res = await postJson(app, '/api/auth/login', { username, pin });
  expect(res.status).toBe(200);
  return sidCookie(res);
}

function patchMe(body: unknown, cookie: string): Promise<Response> {
  return Promise.resolve(
    app.request(
      `${ORIGIN}/api/me`,
      {
        method: 'PATCH',
        headers: { origin: ORIGIN, 'content-type': 'application/json', cookie },
        body: JSON.stringify(body),
      },
      testEnv(),
    ),
  );
}

beforeEach(async () => {
  await resetDb();
  app = createApp();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('language fr (ENH-0036)', () => {
  it('PATCH /api/me stores fr, and /api/me returns it on the next request (any device)', async () => {
    await createTestUser('ola', '1234', { language: 'nb' });
    const cookie = await signIn('ola', '1234');

    const res = await patchMe({ language: 'fr' }, cookie);
    expect(res.status).toBe(200);
    expect(((await res.json()) as MeResponse).user.language).toBe('fr');

    const other = await signIn('ola', '1234');
    const me = await get(app, '/api/me', { cookie: other });
    expect(((await me.json()) as MeResponse).user.language).toBe('fr');
    expect((await findUserByUsername(env.DB, 'ola'))?.language).toBe('fr');
  });

  it('PATCH /api/me still rejects languages that do not exist', async () => {
    await createTestUser('ola', '1234');
    const cookie = await signIn('ola', '1234');
    for (const language of ['xx', 'fr-FR', 'FR']) {
      expect((await patchMe({ language }, cookie)).status, language).toBe(400);
    }
    expect((await findUserByUsername(env.DB, 'ola'))?.language).toBe('en');
  });

  it('the admin can create a French user', async () => {
    await createTestUser('mamma', '123456', { role: 'admin' });
    const cookie = await signIn('mamma', '123456');

    const res = await postJson(
      app,
      '/api/admin/users',
      { username: 'marie', pin: '2468', role: 'learner', language: 'fr' },
      { cookie },
    );
    expect(res.status).toBe(201);
    expect(((await res.json()) as MeResponse).user.language).toBe('fr');

    const kid = await signIn('marie', '2468');
    const me = await get(app, '/api/me', { cookie: kid });
    expect(((await me.json()) as MeResponse).user.language).toBe('fr');
  });

  it('an account request can be stored in French', async () => {
    const request = await createAccountRequest(env.DB, {
      username: 'jean',
      pinHash: FAKE_PIN_HASH,
      language: 'fr',
    });
    expect(request.language).toBe('fr');
  });
});
