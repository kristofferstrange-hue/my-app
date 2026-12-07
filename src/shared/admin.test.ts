import { describe, expect, it } from 'vitest';
import {
  isRole,
  isValidPinFor,
  pinMinLength,
  validateCreateUser,
  validateUpdateUser,
} from './admin';

const good = { username: 'Ola', pin: '1234', role: 'learner', language: 'nb' };

describe('validateCreateUser', () => {
  it('accepts a learner and lowercases the username', () => {
    expect(validateCreateUser(good)).toEqual({
      ok: true,
      value: { username: 'ola', pin: '1234', role: 'learner', language: 'nb' },
    });
  });

  it('accepts an admin with a 6-digit PIN', () => {
    expect(validateCreateUser({ ...good, role: 'admin', pin: '246810' })).toMatchObject({
      ok: true,
      value: { role: 'admin', pin: '246810' },
    });
  });

  it.each([
    ['username', { ...good, username: 'ol' }],
    ['username', { ...good, username: 'a'.repeat(21) }],
    ['username', { ...good, username: 'ola nordmann' }],
    ['username', { ...good, username: 42 }],
    ['pin', { ...good, pin: '123' }],
    ['pin', { ...good, pin: '123456789' }],
    ['pin', { ...good, pin: '12a4' }],
    ['pin', { ...good, pin: 1234 }],
    ['pin', { ...good, pin: '１２３４' }],
    ['pin', { ...good, role: 'admin', pin: '12345' }],
    ['language', { ...good, language: 'de' }],
    ['language', { ...good, language: undefined }],
  ] as const)('rejects a bad %s (%j)', (field, body) => {
    expect(validateCreateUser(body)).toEqual({ ok: false, fields: [field] });
  });

  it('rejects an unknown role and then checks the PIN with the admin rule', () => {
    expect(validateCreateUser({ ...good, role: 'root' })).toEqual({
      ok: false,
      fields: ['pin', 'role'],
    });
    expect(validateCreateUser({ ...good, role: 'root', pin: '246810' })).toEqual({
      ok: false,
      fields: ['role'],
    });
  });

  it('lists every invalid field and rejects non-objects', () => {
    const all = ['username', 'pin', 'role', 'language'];
    expect(validateCreateUser(null)).toEqual({ ok: false, fields: all });
    expect(validateCreateUser('x')).toEqual({ ok: false, fields: all });
    expect(validateCreateUser({})).toEqual({ ok: false, fields: all });
  });
});

describe('role helpers', () => {
  it('knows the two roles', () => {
    expect(isRole('learner')).toBe(true);
    expect(isRole('admin')).toBe(true);
    expect(isRole('Admin')).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });

  it('PIN length depends on the role', () => {
    expect(pinMinLength('learner')).toBe(4);
    expect(pinMinLength('admin')).toBe(6);
    expect(isValidPinFor('learner', '1234')).toBe(true);
    expect(isValidPinFor('admin', '1234')).toBe(false);
    expect(isValidPinFor('admin', '12345678')).toBe(true);
    expect(isValidPinFor('learner', '12345678')).toBe(true);
    expect(isValidPinFor('admin', '123456789')).toBe(false);
  });
});

describe('validateUpdateUser (ENH-0008)', () => {
  it('accepts a partial edit, lowercases the username and drops unknown keys', () => {
    expect(validateUpdateUser({ username: 'Ola', extra: 1 }, 'learner')).toEqual({
      ok: true,
      value: { username: 'ola' },
    });
    expect(validateUpdateUser({}, 'learner')).toEqual({ ok: true, value: {} });
  });

  it('checks a new PIN against the role after the save', () => {
    expect(validateUpdateUser({ pin: '1234' }, 'learner').ok).toBe(true);
    expect(validateUpdateUser({ pin: '1234' }, 'admin')).toEqual({ ok: false, fields: ['pin'] });
    expect(validateUpdateUser({ pin: '1234', role: 'learner' }, 'admin').ok).toBe(true);
  });

  it('promotion to admin always needs a 6 to 8 digit PIN', () => {
    expect(validateUpdateUser({ role: 'admin' }, 'learner')).toEqual({
      ok: false,
      fields: ['pin'],
    });
    expect(validateUpdateUser({ role: 'admin', pin: '12345' }, 'learner').ok).toBe(false);
    expect(validateUpdateUser({ role: 'admin', pin: '123456' }, 'learner')).toEqual({
      ok: true,
      value: { role: 'admin', pin: '123456' },
    });
    // Already an admin: no PIN needed to keep the role.
    expect(validateUpdateUser({ role: 'admin' }, 'admin').ok).toBe(true);
  });

  it('lists every bad field; a non-object body is an empty edit', () => {
    expect(validateUpdateUser({ username: 'o!', language: 'de' }, 'learner')).toEqual({
      ok: false,
      fields: ['username', 'language'],
    });
    expect(validateUpdateUser({ role: 'root' }, 'learner')).toEqual({
      ok: false,
      fields: ['pin', 'role'],
    });
    expect(validateUpdateUser(null, 'learner')).toEqual({ ok: true, value: {} });
  });
});
