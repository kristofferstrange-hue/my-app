import { describe, expect, it } from 'vitest';
import { isValidAdminPin, validateSetup } from './setup';

const good = { code: '7k3m-q9tx-b2hd', username: 'Mamma', pin: '246810' };

describe('validateSetup', () => {
  it('normalises the code and lowercases the username', () => {
    expect(validateSetup(good)).toEqual({
      ok: true,
      value: { code: '7K3MQ9TXB2HD', username: 'mamma', pin: '246810' },
    });
  });

  it('keeps an optional supported language', () => {
    expect(validateSetup({ ...good, language: 'nb' })).toMatchObject({
      ok: true,
      value: { language: 'nb' },
    });
  });

  it.each([
    ['code', { ...good, code: 'nope' }],
    ['username', { ...good, username: 'a!' }],
    ['pin', { ...good, pin: '12345' }],
    ['language', { ...good, language: 'de' }],
  ] as const)('rejects a bad %s', (field, body) => {
    expect(validateSetup(body)).toEqual({ ok: false, fields: [field] });
  });

  it('lists every invalid field and rejects non-objects', () => {
    expect(validateSetup(null)).toEqual({ ok: false, fields: ['code', 'username', 'pin'] });
    expect(validateSetup('x')).toEqual({ ok: false, fields: ['code', 'username', 'pin'] });
  });
});

describe('isValidAdminPin', () => {
  it.each(['123456', '1234567', '12345678'])('accepts %s', (pin) => {
    expect(isValidAdminPin(pin)).toBe(true);
  });

  it.each(['1234', '12345', '123456789', '12345a', ' 123456', '١٢٣٤٥٦', 123456])(
    'rejects %j',
    (pin) => {
      expect(isValidAdminPin(pin)).toBe(false);
    },
  );
});
