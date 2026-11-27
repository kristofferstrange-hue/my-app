import { describe, expect, it } from 'vitest';
import { validateUpdateMe } from './me';

describe('validateUpdateMe (ENH-0005)', () => {
  it.each(['en', 'nb'] as const)('accepts language %s', (language) => {
    expect(validateUpdateMe({ language })).toEqual({ ok: true, value: { language } });
  });

  it.each([
    ['another language', { language: 'de' }],
    ['a browser tag', { language: 'nb-NO' }],
    ['upper case', { language: 'NB' }],
    ['a number', { language: 1 }],
    ['null', { language: null }],
    ['missing', {}],
  ])('rejects %s', (_name, body) => {
    expect(validateUpdateMe(body)).toEqual({ ok: false, fields: ['language'] });
  });

  it.each([null, 'nb', ['nb'], 42])('treats a body that is not an object (%j) as empty', (body) => {
    expect(validateUpdateMe(body)).toEqual({ ok: false, fields: ['language'] });
  });

  it('drops keys that are not user settings', () => {
    expect(validateUpdateMe({ language: 'nb', role: 'admin', username: 'boss' })).toEqual({
      ok: true,
      value: { language: 'nb' },
    });
  });
});
