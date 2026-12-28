/**
 * A kid's sound settings (ENH-0030): Music and Sounds, stored per kid per device in
 * `localStorage` under a key with their user id and the date of their account. No server change:
 * another device starts with the defaults.
 */
export interface SoundSettings {
  music: boolean;
  sounds: boolean;
}

/** Minimal storage interface (`localStorage`), injectable for tests. */
export type SettingsStorage = Pick<Storage, 'getItem' | 'setItem'> &
  Partial<Pick<Storage, 'removeItem'>>;

/**
 * Whose settings: the user id and `createdAt` (ISO) from `MeUser`. The id alone is not enough:
 * SQLite gives a deleted kid's id to the next new kid (BUG-0046). Without a (valid) `createdAt`
 * the v1 key is used.
 */
export interface SoundUser {
  id: number;
  createdAt?: string;
}

const V1_PREFIX = 'skillquest.sound.v1.';
const V2_PREFIX = 'skillquest.sound.v2.';

/**
 * Accounts made before this moment may have a choice under the v1 key (user id only), which is
 * moved to their v2 key. It must not be earlier than the production release with the v2 key.
 */
export const KEY_V2_RELEASE = Date.UTC(2027, 0, 1);

export function soundSettingsKey({ id, createdAt }: SoundUser): string {
  const created = Date.parse(createdAt ?? '');
  return Number.isNaN(created) ? `${V1_PREFIX}${id}` : `${V2_PREFIX}${id}.${created}`;
}

/**
 * The stored text for this user. A v1 value left on the device is moved to the v2 key if it can
 * be this user's own, and dropped if it is from an earlier kid with the same id.
 */
function readStored(user: SoundUser, storage: SettingsStorage): string | null {
  const key = soundSettingsKey(user);
  const v1Key = `${V1_PREFIX}${user.id}`;
  const stored = storage.getItem(key);
  if (key === v1Key) return stored;
  const old = storage.getItem(v1Key);
  if (old === null) return stored;
  const own = stored === null && Date.parse(user.createdAt!) < KEY_V2_RELEASE;
  try {
    if (own) storage.setItem(key, old);
    storage.removeItem?.(v1Key); // only after the copy is stored
  } catch {
    // full storage: the old value stays and is read again next time
  }
  return own ? old : stored;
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
  user: SoundUser,
  storage: SettingsStorage | null,
  reducedMotion: boolean,
): SoundSettings {
  const fallback = defaultSoundSettings(reducedMotion);
  try {
    const raw = storage && readStored(user, storage);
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
  user: SoundUser,
  storage: SettingsStorage | null,
  settings: SoundSettings,
): void {
  try {
    storage?.setItem(soundSettingsKey(user), JSON.stringify(settings));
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
