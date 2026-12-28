import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { audio as defaultEngine, type AudioEngine } from './engine';
import {
  browserStorage,
  loadSoundSettings,
  prefersReducedMotion,
  saveSoundSettings,
  type SettingsStorage,
  type SoundSettings,
  type SoundUser,
} from './settings';

export interface SoundSettingsApi extends SoundSettings {
  setMusic: (on: boolean) => void;
  setSounds: (on: boolean) => void;
}

const SoundContext = createContext<SoundSettingsApi | null>(null);

const sameUser = (a: SoundUser | null, b: SoundUser | null) =>
  a?.id === b?.id && a?.createdAt === b?.createdAt;

/**
 * The signed-in kid's sound settings (ENH-0030), `{ music, sounds }` in `localStorage` under a
 * key with their user id and account date (BUG-0046). `user` null (signed out) gives everything
 * off and nothing stored. Another kid signing in on the same device gets their own settings or
 * the defaults.
 */
export function useSoundSettings(
  user: SoundUser | null,
  storage: SettingsStorage | null = browserStorage(),
): SoundSettingsApi {
  const read = (who: SoundUser | null): SoundSettings =>
    who === null
      ? { music: false, sounds: false }
      : loadSoundSettings(who, storage, prefersReducedMotion());
  const [state, setState] = useState(() => ({ user, settings: read(user) }));
  let current = state;
  if (!sameUser(state.user, user)) {
    // Another kid (or signed out): load their settings during render, no flash of the old ones.
    current = { user, settings: read(user) };
    setState(current);
  }

  const change = useCallback(
    (patch: Partial<SoundSettings>) =>
      setState((prev) => {
        if (prev.user === null) return prev;
        const settings = { ...prev.settings, ...patch };
        saveSoundSettings(prev.user, storage, settings);
        return { ...prev, settings };
      }),
    [storage],
  );
  const setMusic = useCallback((on: boolean) => change({ music: on }), [change]);
  const setSounds = useCallback((on: boolean) => change({ sounds: on }), [change]);

  const { music, sounds } = current.settings;
  return useMemo(
    () => ({ music, sounds, setMusic, setSounds }),
    [music, sounds, setMusic, setSounds],
  );
}

/** What a tap on this element sounds like: a click for buttons and button-like links. */
const CLICKABLE = 'button:not(:disabled), a.button, [role="button"]';
/** Events that count as a user gesture for audio (touch activates on pointerup/touchend). */
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'] as const;

/**
 * Connects the kid's settings to the sound engine (ENH-0030) and plays the click for every
 * button tap, platform-wide, so no app needs code for it. Music stops at once when it is turned
 * off, on sign-out (`userId` null) and while the page is hidden; it comes back on return only
 * if it was on. Nothing plays before the first tap or key press on the page.
 */
export function SoundProvider({
  userId,
  createdAt,
  children,
  engine = defaultEngine,
  storage,
}: {
  userId: number | null;
  /** The user's `createdAt` from `MeUser`; always pass it for a signed-in user (BUG-0046). */
  createdAt?: string;
  children: ReactNode;
  engine?: AudioEngine;
  storage?: SettingsStorage | null;
}) {
  const stored = useSoundSettings(
    userId === null ? null : { id: userId, createdAt },
    storage === undefined ? browserStorage() : storage,
  );
  const { music, sounds } = stored;
  // The engine hears a switch at once, in the same tap: turning Sounds off makes no click,
  // turning it on does, and Music starts inside the gesture (autoplay rules).
  const settings = useMemo<SoundSettingsApi>(
    () => ({
      music,
      sounds,
      setMusic: (on) => {
        engine.setMusic(on);
        stored.setMusic(on);
      },
      setSounds: (on) => {
        engine.setSounds(on);
        stored.setSounds(on);
      },
    }),
    [engine, music, sounds, stored],
  );

  useEffect(() => {
    engine.setSounds(sounds);
    engine.setMusic(music);
  }, [engine, music, sounds]);

  // Signed out or unmounted: silence.
  useEffect(
    () => () => {
      engine.setMusic(false);
    },
    [engine],
  );

  useEffect(() => {
    const onGesture = () => engine.gesture();
    const onClick = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest(CLICKABLE)) engine.playSound('click');
    };
    const onVisibility = () => engine.setHidden(document.visibilityState === 'hidden');
    onVisibility();
    // Capture: the gesture is seen before any handler that wants to play a sound.
    for (const type of GESTURES) document.addEventListener(type, onGesture, true);
    // Bubble, after React's own handlers: a tap that just turned Sounds off makes no click.
    document.addEventListener('click', onClick);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      for (const type of GESTURES) document.removeEventListener(type, onGesture, true);
      document.removeEventListener('click', onClick);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [engine]);

  return <SoundContext.Provider value={settings}>{children}</SoundContext.Provider>;
}

/** The current kid's sound settings, or null outside a `SoundProvider` (e.g. unit tests). */
export function useSounds(): SoundSettingsApi | null {
  return useContext(SoundContext);
}
