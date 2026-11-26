import { describe, expect, it } from 'vitest';
import { errorCodeFromBody, errorKey } from './errors';
import { createI18n } from './index';

describe('error codes to text', () => {
  it('maps API and client codes to common.errors.<CODE>', () => {
    expect(errorKey('AUTH_INVALID')).toBe('errors.AUTH_INVALID');
    expect(errorKey('RATE_LIMITED')).toBe('errors.RATE_LIMITED');
    expect(errorKey('NETWORK')).toBe('errors.NETWORK');
  });

  it('maps unknown codes and non-strings to UNKNOWN', () => {
    expect(errorKey('SOMETHING_NEW')).toBe('errors.UNKNOWN');
    expect(errorKey(undefined)).toBe('errors.UNKNOWN');
    expect(errorKey(42)).toBe('errors.UNKNOWN');
  });

  it('reads the code from an API error body', () => {
    expect(errorCodeFromBody({ error: { code: 'AUTH_INVALID' } })).toBe('AUTH_INVALID');
    expect(errorCodeFromBody({ error: { code: 'NOPE' } })).toBe('UNKNOWN');
    expect(errorCodeFromBody({ error: 'AUTH_INVALID' })).toBe('UNKNOWN');
    expect(errorCodeFromBody(null)).toBe('UNKNOWN');
    expect(errorCodeFromBody('oops')).toBe('UNKNOWN');
  });

  it('AUTH_INVALID text comes from common.errors in the active language', async () => {
    const i18n = createI18n({ lng: 'en' });
    expect(i18n.t(errorKey('AUTH_INVALID'))).toBe('Wrong username or PIN. Try again.');
    await i18n.changeLanguage('nb');
    expect(i18n.t(errorKey('AUTH_INVALID'))).toBe('Feil brukernavn eller PIN-kode. Prøv igjen.');
  });
});
