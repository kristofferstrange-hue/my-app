import { describe, expect, it } from 'vitest';
import {
  defaultSoundSettings,
  loadSoundSettings,
  saveSoundSettings,
  soundSettingsKey,
  type SettingsStorage,
} from './settings';

function memoryStorage(): SettingsStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

describe('sound settings (ENH-0030)', () => {
  it('defaults: music off; sounds on, or off when the device asks for less motion', () => {
    expect(defaultSoundSettings(false)).toEqual({ music: false, sounds: true });
    expect(defaultSoundSettings(true)).toEqual({ music: false, sounds: false });
    expect(loadSoundSettings(7, memoryStorage(), false)).toEqual({ music: false, sounds: true });
    expect(loadSoundSettings(7, memoryStorage(), true)).toEqual({ music: false, sounds: false });
  });

  it('stores per kid: the key has the user id, and kids never share settings', () => {
    expect(soundSettingsKey(7)).toBe('skillquest.sound.v1.7');
    const storage = memoryStorage();
    saveSoundSettings(7, storage, { music: true, sounds: false });
    expect(storage.data.get('skillquest.sound.v1.7')).toBe('{"music":true,"sounds":false}');
    expect(loadSoundSettings(7, storage, false)).toEqual({ music: true, sounds: false });
    expect(loadSoundSettings(8, storage, false)).toEqual({ music: false, sounds: true });
  });

  it("the kid's own choice wins over reduced motion", () => {
    const storage = memoryStorage();
    saveSoundSettings(3, storage, { music: false, sounds: true });
    expect(loadSoundSettings(3, storage, true)).toEqual({ music: false, sounds: true });
  });

  it('broken, partial, missing or blocked storage falls back to the defaults', () => {
    const storage = memoryStorage();
    storage.data.set(soundSettingsKey(1), '{not json');
    expect(loadSoundSettings(1, storage, false)).toEqual({ music: false, sounds: true });
    storage.data.set(soundSettingsKey(1), '{"music":true,"sounds":"yes"}');
    expect(loadSoundSettings(1, storage, false)).toEqual({ music: true, sounds: true });
    expect(loadSoundSettings(1, null, true)).toEqual({ music: false, sounds: false });
    const blocked: SettingsStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(loadSoundSettings(1, blocked, false)).toEqual({ music: false, sounds: true });
    expect(() => saveSoundSettings(1, blocked, { music: true, sounds: true })).not.toThrow();
  });
});
