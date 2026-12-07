import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAudioEngine } from './engine';
import { FakeAudioContext, asAudioContext } from './fake-audio-context';
import {
  MUSIC_BEAT,
  MUSIC_GAIN,
  MUSIC_LOOP_BEATS,
  SOUNDS,
  SOUND_NAMES,
  scheduleMusicLoop,
} from './synth';

let fake: FakeAudioContext;
let factory: ReturnType<typeof vi.fn<() => AudioContext | null>>;
let clock: number;

beforeEach(() => {
  vi.useFakeTimers();
  fake = new FakeAudioContext();
  factory = vi.fn(() => asAudioContext(fake));
  clock = 1000;
});

afterEach(() => {
  vi.useRealTimers();
});

function engine() {
  return createAudioEngine(factory, () => clock);
}

describe('audio engine (ENH-0030)', () => {
  it('creates no AudioContext and plays nothing before the first gesture', () => {
    const e = engine();
    e.setSounds(true);
    e.setMusic(true);
    e.playSound('right');
    expect(factory).not.toHaveBeenCalled();
    expect(e.musicPlaying).toBe(false);
  });

  it('creates and resumes the context on the first gesture, only when something may play', () => {
    const e = engine();
    e.gesture();
    expect(factory).not.toHaveBeenCalled(); // all off: no audio at all
    e.setSounds(true);
    e.gesture();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(fake.resumed).toBe(1);
  });

  it('plays a sound effect after a gesture with Sounds on', () => {
    const e = engine();
    e.setSounds(true);
    e.gesture();
    e.playSound('right');
    expect(fake.oscillators.length).toBeGreaterThan(0);
    expect(fake.oscillators.every((o) => o.dest !== null)).toBe(true);
  });

  it('playSound is a no-op while Sounds is off', () => {
    const e = engine();
    e.setMusic(false);
    e.gesture();
    e.playSound('click');
    e.playSound('wrong');
    expect(fake.oscillators).toHaveLength(0);
  });

  it('playSound is a no-op while the page is hidden', () => {
    const e = engine();
    e.setSounds(true);
    e.gesture();
    e.setHidden(true);
    e.playSound('click');
    expect(fake.oscillators).toHaveLength(0);
  });

  it('drops the same sound twice in a row (StrictMode effects), but not a later one', () => {
    const e = engine();
    e.setSounds(true);
    e.gesture();
    e.playSound('click');
    const once = fake.oscillators.length;
    e.playSound('click');
    expect(fake.oscillators).toHaveLength(once);
    clock += 200;
    e.playSound('click');
    expect(fake.oscillators).toHaveLength(once * 2);
  });

  it('nothing breaks when audio cannot start: no Web Audio, or it throws', () => {
    const none = createAudioEngine(() => null);
    none.setSounds(true);
    none.setMusic(true);
    expect(() => none.gesture()).not.toThrow();
    expect(() => none.playSound('right')).not.toThrow();
    expect(none.musicPlaying).toBe(false);

    const broken = createAudioEngine(() => {
      throw new Error('NotAllowedError');
    });
    broken.setSounds(true);
    expect(() => broken.gesture()).not.toThrow();
    expect(() => broken.playSound('levelUp')).not.toThrow();

    const failing = new FakeAudioContext();
    failing.createOscillator = () => {
      throw new Error('boom');
    };
    const e = createAudioEngine(() => asAudioContext(failing));
    e.setSounds(true);
    e.gesture();
    expect(() => e.playSound('right')).not.toThrow();
  });

  describe('music', () => {
    it('starts on Music on after a gesture, quietly, and stops at once when turned off', () => {
      const e = engine();
      e.setMusic(true);
      expect(e.musicPlaying).toBe(false); // no gesture yet
      e.gesture();
      expect(e.musicPlaying).toBe(true);
      const loopGain = fake.gains[0]!;
      expect(loopGain.values[0]).toBe(MUSIC_GAIN);
      expect(loopGain.connectedTo).toContain(fake.destination);
      expect(fake.oscillators.length).toBeGreaterThan(0);

      e.setMusic(false);
      expect(e.musicPlaying).toBe(false);
      expect(loopGain.disconnected).toBe(true);
    });

    it('stops when the page is hidden and comes back only if it was on', () => {
      const e = engine();
      e.setMusic(true);
      e.gesture();
      e.setHidden(true);
      expect(e.musicPlaying).toBe(false);
      e.setHidden(false);
      expect(e.musicPlaying).toBe(true);

      e.setMusic(false);
      e.setHidden(true);
      e.setHidden(false);
      expect(e.musicPlaying).toBe(false);
    });

    it('keeps scheduling the loop ahead, so it repeats without a gap', () => {
      const e = engine();
      e.setMusic(true);
      e.gesture();
      const loop = MUSIC_LOOP_BEATS * MUSIC_BEAT;
      fake.currentTime = loop; // time passes
      vi.advanceTimersByTime(600);
      const starts = fake.oscillators.map((o) => o.start);
      // The first note of the second pass starts exactly where the first pass ends.
      expect(starts).toContain(0.1 + loop);
      e.setMusic(false);
      const count = fake.oscillators.length;
      fake.currentTime = loop * 3;
      vi.advanceTimersByTime(2000);
      expect(fake.oscillators).toHaveLength(count); // timer stopped
    });
  });
});

describe('synthesised sounds (ENH-0030)', () => {
  const lengthOf = (name: (typeof SOUND_NAMES)[number]) => {
    const ctx = new FakeAudioContext();
    const end = SOUNDS[name](asAudioContext(ctx), ctx.destination as unknown as AudioNode, 0);
    return { end, ctx };
  };

  it('click is at most 100 ms; right, wrong and level-up at most 1.5 s', () => {
    expect(lengthOf('click').end).toBeLessThanOrEqual(0.1);
    for (const name of ['right', 'wrong', 'levelUp'] as const) {
      expect(lengthOf(name).end, name).toBeLessThanOrEqual(1.5);
    }
  });

  it('the wrong-answer sound is soft sine notes that fall, never a buzzer', () => {
    const { ctx } = lengthOf('wrong');
    expect(ctx.oscillators.every((o) => o.type === 'sine')).toBe(true);
    const freqs = ctx.oscillators.map((o) => o.freq);
    expect(freqs[freqs.length - 1]).toBeLessThan(freqs[0]!);
    // Envelope peaks stay soft.
    const peaks = ctx.gains.map((g) => Math.max(...g.values));
    expect(Math.max(...peaks)).toBeLessThanOrEqual(0.1);
  });

  it('the right-answer cheer rises', () => {
    const freqs = lengthOf('right').ctx.oscillators.map((o) => o.freq);
    expect([...freqs].sort((a, b) => a - b)).toEqual(freqs);
  });

  it('music stays quiet (gain <= 0.15) and one pass is 4 bars', () => {
    expect(MUSIC_GAIN).toBeLessThanOrEqual(0.15);
    expect(MUSIC_LOOP_BEATS).toBe(16);
    const ctx = new FakeAudioContext();
    const end = scheduleMusicLoop(asAudioContext(ctx), ctx.destination as unknown as AudioNode, 5);
    expect(end).toBeCloseTo(5 + 16 * MUSIC_BEAT);
    // Every note ends by the time the next pass begins (plus its short release).
    expect(Math.max(...ctx.oscillators.map((o) => o.stop))).toBeLessThanOrEqual(end + 0.05);
  });
});
