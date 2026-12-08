import { describe, expect, it } from 'vitest';
import {
  DAILY_REWARD_XP_CAP,
  OUTFIT_IDS,
  REWARDS,
  canEquip,
  isOutfitId,
  validateEquip,
} from './rewards';

// ENH-0040: Otto outfits on the reward track, and the equip rules the server uses.

describe('Otto outfits on the track', () => {
  it('has 5 outfits, each between stickers and medals (never two outfits in a row)', () => {
    expect(OUTFIT_IDS).toEqual(['scarf', 'life-ring', 'telescope', 'captain-hat', 'pirate-hat']);
    const kinds = REWARDS.map((r) => r.kind);
    kinds.forEach((kind, i) => {
      if (kind === 'outfit') {
        expect(kinds[i - 1]).not.toBe('outfit');
        expect(kinds[i + 1]).not.toBe('outfit');
      }
    });
    expect(kinds.at(-1)).toBe('medal');
  });

  it('the first after about a week of play, the last after several weeks', () => {
    const outfits = REWARDS.filter((r) => r.kind === 'outfit');
    // A week of regular play: at least 2 capped days, at most a week of ~150 XP a day.
    expect(outfits[0]!.threshold).toBeGreaterThanOrEqual(2 * DAILY_REWARD_XP_CAP);
    expect(outfits[0]!.threshold).toBeLessThanOrEqual(7 * 150);
    // Several weeks: more than 2 weeks even at the daily cap every day.
    expect(outfits.at(-1)!.threshold / DAILY_REWARD_XP_CAP).toBeGreaterThan(14);
  });
});

describe('canEquip', () => {
  it('allows no outfit always, and an outfit only from its threshold', () => {
    expect(canEquip(0, null)).toBe(true);
    expect(canEquip(799, 'scarf')).toBe(false);
    expect(canEquip(800, 'scarf')).toBe(true);
    expect(canEquip(7299, 'pirate-hat')).toBe(false);
    expect(canEquip(9000, 'pirate-hat')).toBe(true);
  });

  it('never allows a sticker, a medal or an unknown id', () => {
    expect(canEquip(9000, 'anchor')).toBe(false);
    expect(canEquip(9000, 'gold-medal')).toBe(false);
    expect(canEquip(9000, 'crown')).toBe(false);
    expect(isOutfitId('anchor')).toBe(false);
    expect(isOutfitId(42)).toBe(false);
  });
});

describe('validateEquip (PATCH /api/me/rewards body)', () => {
  it('accepts an outfit id or null', () => {
    expect(validateEquip({ equipped: 'telescope' })).toEqual({
      ok: true,
      value: { equipped: 'telescope' },
    });
    expect(validateEquip({ equipped: null })).toEqual({ ok: true, value: { equipped: null } });
  });

  it('drops other keys (nothing to buy, sell or give away)', () => {
    expect(validateEquip({ equipped: null, rewardXp: 9000, to: 'kari' })).toEqual({
      ok: true,
      value: { equipped: null },
    });
  });

  it.each([
    [{}],
    [{ equipped: 'anchor' }],
    [{ equipped: 'crown' }],
    [{ equipped: 3 }],
    [null],
    ['x'],
  ])('refuses %j', (body) => {
    expect(validateEquip(body)).toEqual({ ok: false, fields: ['equipped'] });
  });
});
