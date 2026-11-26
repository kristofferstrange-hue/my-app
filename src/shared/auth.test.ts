import { describe, expect, it } from 'vitest';
import { isValidPin, isValidUsername, validateLogin } from './auth';

describe('login validation (ADR-0001)', () => {
  it.each(['ola', 'Ola', 'OLA_99', 'a-b', 'abcdefghijklmnopqrst', 'kid_1-x'])(
    'accepts username %j',
    (name) => expect(isValidUsername(name)).toBe(true),
  );

  it.each([
    'ab',
    'abcdefghijklmnopqrstu',
    ' ola',
    'ola ',
    'o la',
    'åse',
    'ola!',
    'ola.n',
    '',
    'ølå',
    'ola\n',
  ])('rejects username %j', (name) => expect(isValidUsername(name)).toBe(false));

  it.each(['1234', '00000', '12345678'])('accepts PIN %j', (pin) =>
    expect(isValidPin(pin)).toBe(true),
  );

  it.each(['123', '123456789', '12a4', ' 1234', '1234 ', '١٢٣٤', '１２３４', 'æøå1', '', '12 34'])(
    'rejects PIN %j',
    (pin) => expect(isValidPin(pin)).toBe(false),
  );

  it('rejects non-strings', () => {
    expect(isValidUsername(123)).toBe(false);
    expect(isValidPin(1234)).toBe(false);
    expect(isValidPin(null)).toBe(false);
  });

  it('lowercases the username of a valid body', () => {
    expect(validateLogin({ username: 'Ola', pin: '1234' })).toEqual({
      ok: true,
      value: { username: 'ola', pin: '1234' },
    });
  });

  it('lists every invalid field', () => {
    expect(validateLogin({ username: 'x', pin: '12' })).toEqual({
      ok: false,
      fields: ['username', 'pin'],
    });
    expect(validateLogin({ username: 'ola' })).toEqual({ ok: false, fields: ['pin'] });
    expect(validateLogin(null)).toEqual({ ok: false, fields: ['username', 'pin'] });
    expect(validateLogin('ola:1234')).toEqual({ ok: false, fields: ['username', 'pin'] });
  });
});
