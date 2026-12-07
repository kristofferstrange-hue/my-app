/**
 * A kid's sound settings (ENH-0030): Music and Sounds, stored per kid per device in
 * `localStorage` under a key with their user id. No server change: another device starts with
 * the defaults.
 */
export interface SoundSettings {
  music: boolean;
  sounds: boolean;
}

/** Minimal storage interface (`localStorage`), injectable for tests. */
export type SettingsStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const SOUND_SETTINGS_PREFIX = 'skillquest.sound.v1.';

export function soundSettingsKey(userId: number | string): string {
  return `${SOUND_SETTINGS_PREFIX}${userId}`;
}

/**
 * Defaults: music off; sound effects on, unless the device asks for less motion (our only
 * hint that the kid wants a calmer page; there is no "reduce sound" setting in browsers).
 */
export function defaultSoundSettings(reducedMotion: boolean): SoundSettings {
  return { music: false, sounds: !reducedMotion };
}

/** The stored settings, or the defaults. A missing, broken or blocked store gives the defaults. */
export function loadSoundSettings(
  userId: number | string,
  storage: SettingsStorage | null,
  reducedMotion: boolean,
): SoundSettings {
  const fallback = defaultSoundSettings(reducedMotion);
  try {
    const raw = storage?.getItem(soundSettingsKey(userId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Record<keyof SoundSettings, unknown>>;
    return {
      music: typeof parsed.music === 'boolean' ? parsed.music : fallback.music,
      sounds: typeof parsed.sounds === 'boolean' ? parsed.sounds : fallback.sounds,
    };
  } catch {
    return fallback;
  }
}

/** Stores the settings; fails quietly (private mode, full storage): they just aren't kept. */
export function saveSoundSettings(
  userId: number | string,
  storage: SettingsStorage | null,
  settings: SoundSettings,
): void {
  try {
    storage?.setItem(soundSettingsKey(userId), JSON.stringify(settings));
  } catch {
    // not kept, nothing else to do
  }
}

/** `localStorage`, or null where it is missing or blocked. */
export function browserStorage(): SettingsStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}
