import { describe, expect, it } from 'vitest';
import {
  defaultSoundSettings,
  KEY_V2_RELEASE,
  loadSoundSettings,
  saveSoundSettings,
  soundSettingsKey,
  type SettingsStorage,
  type SoundUser,
} from './settings';

function memoryStorage(): SettingsStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

/** A kid from before the v2 key, and one from after it. */
const OLD = '2026-12-01T10:00:00.000Z';
const NEW = '2030-01-01T10:00:00.000Z';
const kid = (id: number, createdAt = NEW): SoundUser => ({ id, createdAt });

describe('sound settings (ENH-0030)', () => {
  it('defaults: music off; sounds on, or off when the device asks for less motion', () => {
    expect(defaultSoundSettings(false)).toEqual({ music: false, sounds: true });
    expect(defaultSoundSettings(true)).toEqual({ music: false, sounds: false });
    expect(loadSoundSettings(kid(7), memoryStorage(), false)).toEqual({
      music: false,
      sounds: true,
    });
    expect(loadSoundSettings(kid(7), memoryStorage(), true)).toEqual({
      music: false,
      sounds: false,
    });
  });

  it('stores per kid: the key has the user id and account date, and kids never share settings', () => {
    expect(soundSettingsKey(kid(7))).toBe(`skillquest.sound.v2.7.${Date.parse(NEW)}`);
    const storage = memoryStorage();
    saveSoundSettings(kid(7), storage, { music: true, sounds: false });
    expect(storage.data.get(soundSettingsKey(kid(7)))).toBe('{"music":true,"sounds":false}');
    expect(loadSoundSettings(kid(7), storage, false)).toEqual({ music: true, sounds: false });
    expect(loadSoundSettings(kid(8), storage, false)).toEqual({ music: false, sounds: true });
  });

  it("the kid's own choice wins over reduced motion", () => {
    const storage = memoryStorage();
    saveSoundSettings(kid(3), storage, { music: false, sounds: true });
    expect(loadSoundSettings(kid(3), storage, true)).toEqual({ music: false, sounds: true });
  });

  it('broken, partial, missing or blocked storage falls back to the defaults', () => {
    const storage = memoryStorage();
    storage.data.set(soundSettingsKey(kid(1)), '{not json');
    expect(loadSoundSettings(kid(1), storage, false)).toEqual({ music: false, sounds: true });
    storage.data.set(soundSettingsKey(kid(1)), '{"music":true,"sounds":"yes"}');
    expect(loadSoundSettings(kid(1), storage, false)).toEqual({ music: true, sounds: true });
    expect(loadSoundSettings(kid(1), null, true)).toEqual({ music: false, sounds: false });
    const blocked: SettingsStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(loadSoundSettings(kid(1), blocked, false)).toEqual({ music: false, sounds: true });
    expect(() => saveSoundSettings(kid(1), blocked, { music: true, sounds: true })).not.toThrow();
  });
});

describe('a user id that is used again (BUG-0046)', () => {
  const V1 = 'skillquest.sound.v1.7';
  const CHOICE = '{"music":true,"sounds":false}';
  const DEFAULTS = { music: false, sounds: true };

  it('a new kid with a deleted kid’s id gets the defaults, whichever key was left', () => {
    const storage = memoryStorage();
    saveSoundSettings(kid(7, OLD), storage, { music: true, sounds: false });
    storage.data.set(V1, CHOICE);
    expect(loadSoundSettings(kid(7, NEW), storage, false)).toEqual(DEFAULTS);
    expect(storage.data.has(V1)).toBe(false);
  });

  it('a kid from before the v2 key keeps their choice; it is moved once', () => {
    const storage = memoryStorage();
    storage.data.set(V1, CHOICE);
    storage.data.set('skillquest.sound.v1.8', CHOICE); // another kid: left alone
    const old = kid(7, OLD);
    expect(loadSoundSettings(old, storage, false)).toEqual({ music: true, sounds: false });
    expect([...storage.data.keys()]).toEqual(['skillquest.sound.v1.8', soundSettingsKey(old)]);
    expect(loadSoundSettings(old, storage, false)).toEqual({ music: true, sounds: false });
  });

  it('a choice already under the v2 key wins over a left v1 key', () => {
    const storage = memoryStorage();
    const old = kid(7, OLD);
    saveSoundSettings(old, storage, { music: false, sounds: true });
    storage.data.set(V1, CHOICE);
    expect(loadSoundSettings(old, storage, false)).toEqual({ music: false, sounds: true });
    expect(storage.data.has(V1)).toBe(false);
  });

  it('only accounts made before the release date move', () => {
    for (const [ms, moved] of [
      [KEY_V2_RELEASE - 1, true],
      [KEY_V2_RELEASE, false],
    ] as const) {
      const storage = memoryStorage();
      storage.data.set(V1, CHOICE);
      const user = kid(7, new Date(ms).toISOString());
      expect(loadSoundSettings(user, storage, false).music).toBe(moved);
    }
  });

  it('full storage: the old choice is still used, and not lost', () => {
    const storage = memoryStorage();
    storage.data.set(V1, CHOICE);
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    expect(loadSoundSettings(kid(7, OLD), storage, false)).toEqual({ music: true, sounds: false });
    expect(storage.data.get(V1)).toBe(CHOICE);
  });
});
