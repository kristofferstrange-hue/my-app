import { describe, expect, it } from 'vitest';
import { cleanReportMessage, isReportsFull, validateReport } from './reports';

// ENH-0057: the shared rules for "Tell us" reports (the route tests cover the API answers).

const GOOD = {
  kind: 'idea',
  message: 'A dog game',
  path: '/',
  appId: null,
  lang: 'en',
  version: 'dev',
  screenWidth: 1280,
  screenHeight: 720,
  textScale: 100,
};

describe('cleanReportMessage', () => {
  it('keeps newlines, turns \\r\\n and \\r into \\n, drops other control characters, trims', () => {
    expect(cleanReportMessage(' a\r\nb\rc\td\u0000e\u001fF\u007fg\u0085h\n ')).toBe('a\nb\ncdeFgh');
  });

  it('keeps letters from every language and emoji', () => {
    expect(cleanReportMessage('Æøå é ç 🙂')).toBe('Æøå é ç 🙂');
  });
});

describe('validateReport', () => {
  it('passes a good body and returns the cleaned message', () => {
    expect(validateReport({ ...GOOD, message: '  hi\u0007 ' }, ['math'])).toEqual({
      ok: true,
      value: { ...GOOD, message: 'hi' },
    });
  });

  it('only accepts an app id from the list it is given', () => {
    expect(validateReport({ ...GOOD, appId: 'math' }, ['math']).ok).toBe(true);
    expect(validateReport({ ...GOOD, appId: 'math' }, [])).toEqual({
      ok: false,
      fields: ['appId'],
    });
  });

  it('lists every bad field in a fixed order; a non-object lists all of them', () => {
    expect(validateReport({ ...GOOD, textScale: 1, kind: 'x' }, [])).toEqual({
      ok: false,
      fields: ['kind', 'textScale'],
    });
    expect(validateReport(null, [])).toMatchObject({ ok: false, fields: expect.any(Array) });
    expect((validateReport([], []) as { fields: string[] }).fields).toHaveLength(9);
  });
});

describe('isReportsFull', () => {
  it('is true only for details with reason "full"', () => {
    expect(isReportsFull({ retryAfter: 3600, reason: 'full' })).toBe(true);
    expect(isReportsFull({ retryAfter: 60 })).toBe(false);
    expect(isReportsFull(undefined)).toBe(false);
  });
});
