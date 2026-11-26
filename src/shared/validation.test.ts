import { z } from './zod';
import { describe, expect, it } from 'vitest';
import { validateLogin } from './auth';
import { validateSetup } from './setup';
import { validateBody } from './validation';

const schema = z.object({ a: z.string(), b: z.number().optional(), c: z.boolean() });
const ORDER = ['a', 'b', 'c'] as const;

describe('validateBody (Zod, ADR-0001 Amendment 1)', () => {
  it('returns the parsed value and strips unknown keys', () => {
    expect(validateBody(schema, ORDER, { a: 'x', c: true, extra: 1 })).toEqual({
      ok: true,
      value: { a: 'x', c: true },
    });
  });

  it('lists every invalid field in the given order, not the order of the issues', () => {
    expect(validateBody(schema, ['c', 'b', 'a'], { a: 1, b: 'x' })).toEqual({
      ok: false,
      fields: ['c', 'b', 'a'],
    });
  });

  it.each([null, undefined, 'a=x', 42, [1, 2], ['a']])(
    'checks a non-object body (%j) as {}: every required field is listed',
    (body) => {
      expect(validateBody(schema, ORDER, body)).toEqual({ ok: false, fields: ['a', 'c'] });
    },
  );
});

describe('migrated validators keep their answers', () => {
  it('login drops unknown keys and lists fields for an array body', () => {
    expect(validateLogin({ username: 'OLA', pin: '1234', role: 'admin' })).toEqual({
      ok: true,
      value: { username: 'ola', pin: '1234' },
    });
    expect(validateLogin(['ola', '1234'])).toEqual({ ok: false, fields: ['username', 'pin'] });
  });

  it('setup leaves language out when it was not sent', () => {
    const res = validateSetup({ code: '7K3MQ9TXB2HD', username: 'mamma', pin: '246810' });
    expect(res.ok && 'language' in res.value).toBe(false);
  });
});

describe('Zod setup (src/shared/zod.ts)', () => {
  it('runs jitless, so the strict CSP never sees an eval probe', () => {
    expect(z.config().jitless).toBe(true);
  });
});
