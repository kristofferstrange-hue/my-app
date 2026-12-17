import { describe, expect, it } from 'vitest';
import { buildReportContext, contextLine, reportAppId, reportPath } from './context';

// ENH-0057: the context a "Tell us" report attaches on its own.

const BASE = {
  pathname: '/apps/math',
  language: 'en' as const,
  version: 'abc1234',
  appIds: ['math', 'tell-time'],
  innerWidth: 390.4,
  innerHeight: 844,
  rootFontPx: 32,
};

describe('report context', () => {
  it('builds path, app id, language, version, screen and text size', () => {
    expect(buildReportContext(BASE)).toEqual({
      path: '/apps/math',
      appId: 'math',
      lang: 'en',
      version: 'abc1234',
      screenWidth: 390,
      screenHeight: 844,
      textScale: 200,
    });
  });

  it('only a registered game counts as the app id', () => {
    expect(reportAppId('/apps/tell-time', BASE.appIds)).toBe('tell-time');
    expect(reportAppId('/apps/unknown', BASE.appIds)).toBeNull();
    expect(reportAppId('/rewards', BASE.appIds)).toBeNull();
  });

  it('makes any path one the server accepts', () => {
    expect(reportPath('/Apps/Math')).toBe('/apps/math');
    expect(reportPath('/apps/caf%C3%A9')).toBe('/apps/cafc3a9');
    expect(reportPath(`/${'a'.repeat(200)}`)).toHaveLength(81);
    expect(reportPath('')).toBe('/');
  });

  it('keeps numbers in the ranges the server accepts', () => {
    const c = buildReportContext({
      ...BASE,
      innerWidth: 50,
      innerHeight: 20000,
      rootFontPx: 1000,
      version: 'not a version!',
    });
    expect([c.screenWidth, c.screenHeight, c.textScale, c.version]).toEqual([
      100,
      10000,
      400,
      'unknown',
    ]);
    expect(buildReportContext({ ...BASE, rootFontPx: NaN }).textScale).toBe(100);
  });

  it('shows one short line', () => {
    expect(contextLine(buildReportContext(BASE))).toBe(
      '/apps/math · en · abc1234 · 390×844 · 200 %',
    );
  });
});
