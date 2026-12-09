import { describe, expect, it } from 'vitest';
import en from '../i18n/en.json';
import fr from '../i18n/fr.json';
import nb from '../i18n/nb.json';
import { ALL_CODES } from './europe';
import { FLAG_LOOKALIKES } from './flagLookalikes';
import { COLOUR_NAMES, FLAGS, flagOf } from './flags';

const EMBLEMS = [
  'AL',
  'AD',
  'BA',
  'BY',
  'HR',
  'CY',
  'LI',
  'MT',
  'MD',
  'ME',
  'MK',
  'PT',
  'SM',
  'RS',
  'SK',
  'SI',
  'ES',
  'VA',
];

describe('the flags of Europe (ENH-0050, ADR-0006)', () => {
  it('every country of ENH-0045 has a flag, and there are no others', () => {
    expect(Object.keys(FLAGS).sort()).toEqual([...ALL_CODES].sort());
    for (const code of ALL_CODES) expect(flagOf(code)!.shapes.length).toBeGreaterThan(0);
  });

  it('the ~18 emblem flags are marked as such', () => {
    expect(ALL_CODES.filter((c) => flagOf(c)!.emblem).sort()).toEqual([...EMBLEMS].sort());
  });

  it.each(ALL_CODES)('%s: proportions, colours and shapes are sane', (code) => {
    const f = flagOf(code)!;
    expect(f.w / f.h).toBeGreaterThanOrEqual(1); // CH and VA are square, the rest wider
    expect(f.w / f.h).toBeLessThanOrEqual(2);
    expect(f.colours.length).toBeGreaterThan(0);
    for (const c of f.colours) expect(COLOUR_NAMES).toContain(c);
    // The first shape covers the whole flag (a field or the first stripe starts at 0, 0).
    const first = f.shapes[0]!;
    expect(first.t).toBe('r');
    for (const s of f.shapes) {
      const colours = [s.f, 's' in s ? s.s : undefined].filter(Boolean) as string[];
      for (const c of colours) expect(c).toMatch(/^(#[0-9a-f]{6}|none)$/);
      if (s.t === 'p') expect(s.d).toMatch(/^M[-\d.,MLQCZHVhvzlq\s]+$/);
    }
  });

  it('no two flags without an emblem share layout and colours (the hint needs a difference)', () => {
    const seen = new Map<string, string>();
    for (const code of ALL_CODES) {
      const f = flagOf(code)!;
      if (f.emblem) continue;
      const key = `${f.layout}:${f.colours.join(',')}`;
      expect(seen.get(key), `${code} looks like ${seen.get(key)}`).toBeUndefined();
      seen.set(key, code);
    }
  });

  it('the look-alike groups use known codes only', () => {
    for (const group of FLAG_LOOKALIKES) {
      expect(group.length).toBeGreaterThanOrEqual(2);
      for (const c of group) expect(ALL_CODES).toContain(c);
    }
  });

  it.each([
    ['en', en],
    ['nb', nb],
    ['fr', fr],
  ] as const)('every colour name is translated in %s', (_, cat) => {
    expect(Object.keys(cat.colour).sort()).toEqual([...COLOUR_NAMES].sort());
  });
});
