import { describe, expect, it } from 'vitest';
import { minutesToWait } from './LoginPage';

describe('minutesToWait (ENH-0003)', () => {
  it('rounds retryAfter seconds up to whole minutes, at least 1', () => {
    expect(minutesToWait({ retryAfter: 900 })).toBe(15);
    expect(minutesToWait({ retryAfter: 899 })).toBe(15);
    expect(minutesToWait({ retryAfter: 61 })).toBe(2);
    expect(minutesToWait({ retryAfter: 60 })).toBe(1);
    expect(minutesToWait({ retryAfter: 1 })).toBe(1);
  });

  it('returns null when retryAfter is missing or not a positive number', () => {
    for (const details of [undefined, null, {}, { retryAfter: '900' }, { retryAfter: 0 }, 'x']) {
      expect(minutesToWait(details)).toBeNull();
    }
    expect(minutesToWait({ retryAfter: Number.NaN })).toBeNull();
  });
});
