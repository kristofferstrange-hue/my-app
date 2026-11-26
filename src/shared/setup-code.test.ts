import { describe, expect, it, vi } from 'vitest';
import {
  SETUP_CODE_ALPHABET,
  SETUP_CODE_LENGTH,
  SETUP_CODE_TTL_MS,
  type RandomFill,
  formatSetupCode,
  generateSetupCode,
  hashSetupCode,
  isWellFormedSetupCode,
  normalizeSetupCode,
  setupCodeExpiry,
} from './setup-code';

const DISPLAY = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

describe('setup code alphabet', () => {
  it('is Crockford base32: 32 distinct symbols without I, L, O, U', () => {
    expect(SETUP_CODE_ALPHABET).toHaveLength(32);
    expect(new Set(SETUP_CODE_ALPHABET).size).toBe(32);
    expect(SETUP_CODE_ALPHABET).not.toMatch(/[ILOU]/);
  });

  it('12 characters of 5 bits are 60 bits', () => {
    expect(SETUP_CODE_LENGTH * Math.log2(SETUP_CODE_ALPHABET.length)).toBe(60);
  });
});

describe('generateSetupCode', () => {
  it('has the form XXXX-XXXX-XXXX', () => {
    for (let i = 0; i < 200; i++) expect(generateSetupCode()).toMatch(DISPLAY);
  });

  it('uses crypto.getRandomValues for 12 bytes', () => {
    const spy = vi.spyOn(crypto, 'getRandomValues');
    generateSetupCode();
    expect(spy).toHaveBeenCalledTimes(1);
    expect((spy.mock.calls[0]?.[0] as Uint8Array).length).toBe(12);
    spy.mockRestore();
  });

  it('maps the low 5 bits of each byte to the alphabet', () => {
    const fill: RandomFill = (bytes) => {
      bytes.set([0, 1, 31, 32, 33, 63, 64, 255, 10, 17, 18, 27]);
      return bytes;
    };
    expect(generateSetupCode(fill)).toBe('01Z0-1Z0Z-AHJV');
  });

  it('spreads evenly over the alphabet and does not repeat (entropy sanity check)', () => {
    const counts = new Map<string, number>();
    const seen = new Set<string>();
    const runs = 2000;
    for (let i = 0; i < runs; i++) {
      const code = generateSetupCode();
      seen.add(code);
      for (const ch of code.replaceAll('-', '')) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
    expect(seen.size).toBe(runs);
    expect(counts.size).toBe(32);
    const expected = (runs * 12) / 32; // 750
    for (const n of counts.values()) {
      expect(n).toBeGreaterThan(expected * 0.75);
      expect(n).toBeLessThan(expected * 1.25);
    }
  });
});

describe('normalizeSetupCode', () => {
  it.each([
    ['7K3M-Q9TX-B2HD', '7K3MQ9TXB2HD'],
    ['7k3m-q9tx-b2hd', '7K3MQ9TXB2HD'],
    ['7k3mq9txb2hd', '7K3MQ9TXB2HD'],
    [' 7K3M Q9TX B2HD ', '7K3MQ9TXB2HD'],
    ['7K3M Q9TX–B2HD', '7K3MQ9TXB2HD'],
    ['oOiL-1234-5678', '001112345678'],
  ])('%j -> %s', (input, expected) => {
    expect(normalizeSetupCode(input)).toBe(expected);
  });

  it.each([
    ['too short', '7K3M-Q9TX-B2H'],
    ['too long', '7K3M-Q9TX-B2HDX'],
    ['U is not Crockford', 'UUUU-UUUU-UUUU'],
    ['other symbols', '7K3M_Q9TX_B2HD'],
    ['empty', ''],
    ['huge', 'A'.repeat(1000)],
  ])('rejects %s', (_name, input) => {
    expect(normalizeSetupCode(input)).toBeNull();
    expect(isWellFormedSetupCode(input)).toBe(false);
  });

  it.each([null, undefined, 123, {}, ['7K3MQ9TXB2HD']])('rejects non-strings (%j)', (input) => {
    expect(normalizeSetupCode(input)).toBeNull();
  });
});

describe('formatSetupCode', () => {
  it('shows any accepted input as XXXX-XXXX-XXXX', () => {
    expect(formatSetupCode('7k3mq9txb2hd')).toBe('7K3M-Q9TX-B2HD');
  });

  it('throws on a malformed code', () => {
    expect(() => formatSetupCode('nope')).toThrow();
  });
});

describe('hashSetupCode', () => {
  it('is lowercase hex sha256 of the upper-case code without dashes', async () => {
    // sha256('7K3MQ9TXB2HD'), computed independently with Node's crypto.createHash.
    const expected = '4da69c4b8a84245d0ac271db87f45cb8ea7ee76d265a1c2eb8efa361a3e882ce';
    expect(await hashSetupCode('7K3M-Q9TX-B2HD')).toBe(expected);
    expect(expected).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is the same for every way of typing the code', async () => {
    const h = await hashSetupCode('7K3M-Q9TX-B2HD');
    expect(await hashSetupCode(' 7k3m q9tx b2hd')).toBe(h);
    expect(await hashSetupCode('7k3mq9txb2hd')).toBe(h);
  });

  it('throws on a malformed code', async () => {
    await expect(hashSetupCode('nope')).rejects.toThrow();
  });
});

describe('setupCodeExpiry', () => {
  it('is 24 hours later, as ISO-8601 UTC', () => {
    expect(SETUP_CODE_TTL_MS).toBe(24 * 60 * 60 * 1000);
    expect(setupCodeExpiry(new Date('2026-11-26T10:00:00.000Z'))).toBe('2026-11-27T10:00:00.000Z');
  });
});
