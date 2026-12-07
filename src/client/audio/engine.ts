import { MUSIC_GAIN, SOUNDS, scheduleMusicLoop, type SoundName } from './synth';

/**
 * The sound engine (ENH-0030). One per page (`audio` below), driven by `SoundProvider`.
 *
 * Rules it enforces, whatever the callers do:
 * - No `AudioContext` and no sound before the first user gesture (browser autoplay rules);
 *   `gesture()` is called from the page's pointer/key listeners.
 * - `playSound` is a no-op while Sounds is off, the page is hidden, or audio can't start.
 * - Music plays only while Music is on, a gesture has happened and the page is visible.
 * - Any Web Audio failure (old browser, blocked) is swallowed: the game never breaks.
 */
export interface AudioEngine {
  /** A user gesture happened: audio may start now. */
  gesture(): void;
  setSounds(on: boolean): void;
  setMusic(on: boolean): void;
  setHidden(hidden: boolean): void;
  playSound(name: SoundName): void;
  /** For tests and the UI: whether the music loop is running now. */
  readonly musicPlaying: boolean;
}

export type ContextFactory = () => AudioContext | null;

/** The browser's `AudioContext` (or the old webkit one), or null when there is none. */
export const browserContext: ContextFactory = () => {
  const w = globalThis as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  return Ctor ? new Ctor() : null;
};

/** Same sound again within this many ms is dropped (React StrictMode runs effects twice). */
const DEDUPE_MS = 80;
/** The music is scheduled this far ahead (seconds), checked every `TICK_MS`. */
const LOOKAHEAD = 2;
const TICK_MS = 500;

export function createAudioEngine(
  createContext: ContextFactory = browserContext,
  now: () => number = () => Date.now(),
): AudioEngine {
  let ctx: AudioContext | null = null;
  let failed = false;
  let unlocked = false;
  let soundsOn = false;
  let musicOn = false;
  let hidden = false;
  const lastPlayed = new Map<SoundName, number>();
  type Music = { gain: GainNode; next: number; timer?: ReturnType<typeof setInterval> };
  let music: Music | null = null;

  function context(): AudioContext | null {
    if (failed || !unlocked) return null;
    try {
      if (!ctx) ctx = createContext();
      if (!ctx) {
        failed = true;
        return null;
      }
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      return ctx;
    } catch {
      failed = true;
      ctx = null;
      return null;
    }
  }

  function startMusic() {
    const c = context();
    if (!c) return;
    try {
      const gain = c.createGain();
      gain.gain.setValueAtTime(MUSIC_GAIN, c.currentTime);
      gain.connect(c.destination);
      const state: Music = { gain, next: c.currentTime + 0.1 };
      const fill = () => {
        try {
          while (state.next < c.currentTime + LOOKAHEAD) {
            state.next = scheduleMusicLoop(c, gain, state.next);
          }
        } catch {
          stopMusic();
        }
      };
      state.timer = setInterval(fill, TICK_MS);
      music = state;
      fill();
    } catch {
      music = null;
    }
  }

  function stopMusic() {
    if (!music) return;
    clearInterval(music.timer);
    try {
      // Disconnecting the loop's gain silences every note already scheduled, at once.
      music.gain.disconnect();
    } catch {
      // nothing to do
    }
    music = null;
  }

  function updateMusic() {
    const want = musicOn && unlocked && !hidden;
    if (want && !music) startMusic();
    else if (!want && music) stopMusic();
  }

  return {
    gesture() {
      unlocked = true;
      // Create/resume the context inside the gesture, but only when something may play.
      if (soundsOn || musicOn) context();
      updateMusic();
    },
    setSounds(on) {
      soundsOn = on;
    },
    setMusic(on) {
      musicOn = on;
      updateMusic();
    },
    setHidden(h) {
      hidden = h;
      updateMusic();
    },
    playSound(name) {
      if (!soundsOn || hidden) return;
      const c = context();
      if (!c) return;
      const t = now();
      const last = lastPlayed.get(name);
      if (last !== undefined && t - last < DEDUPE_MS) return;
      lastPlayed.set(name, t);
      try {
        SOUNDS[name](c, c.destination, c.currentTime + 0.01);
      } catch {
        // Audio failed: the game shows every result in text and icons anyway.
      }
    },
    get musicPlaying() {
      return music !== null;
    },
  };
}

/** The page's engine. */
export const audio: AudioEngine = createAudioEngine();

/**
 * Plays a sound effect if the kid has Sounds on. Safe to call anywhere, any time: before the
 * first tap, with Sounds off or without Web Audio it does nothing. Apps use the shared mascot
 * reaction and level badge instead of calling this directly.
 */
export function playSound(name: SoundName): void {
  audio.playSound(name);
}
