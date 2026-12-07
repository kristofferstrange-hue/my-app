/**
 * Every SkillQuest sound, synthesised in the browser with the Web Audio API (ENH-0030).
 * No audio files, nothing fetched: a few oscillator notes with soft gain envelopes.
 * All of it is our own work (see docs/audio-credits.md).
 */

export const SOUND_NAMES = ['click', 'right', 'wrong', 'levelUp'] as const;
export type SoundName = (typeof SOUND_NAMES)[number];

/** Note frequencies (Hz), equal temperament, A4 = 440. */
const N = {
  C3: 130.81,
  G3: 196.0,
  A3: 220.0,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  G4: 392.0,
  A4: 440.0,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  G5: 783.99,
  A5: 880.0,
  C6: 1046.5,
} as const;

/**
 * One note: an oscillator through its own gain envelope (quick soft attack, smooth decay),
 * so there is never a click or a harsh edge. Returns when the note has fully ended.
 */
export function playNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  start: number,
  duration: number,
  { type = 'sine', peak = 0.1 }: { type?: OscillatorType; peak?: number } = {},
): number {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  env.gain.setValueAtTime(0.0001, start);
  env.gain.linearRampToValueAtTime(peak, start + Math.min(0.02, duration / 4));
  env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(env);
  env.connect(dest);
  osc.start(start);
  const end = start + duration + 0.02;
  osc.stop(end);
  return end;
}

/**
 * The sound effects. Each schedules its notes from `t` and returns the time it ends, so tests
 * can check the length limits (click <= 100 ms, the others <= 1.5 s).
 */
export const SOUNDS: Record<
  SoundName,
  (ctx: BaseAudioContext, dest: AudioNode, t: number) => number
> = {
  // A short, soft tick.
  click: (ctx, dest, t) => playNote(ctx, dest, N.A5, t, 0.06, { type: 'triangle', peak: 0.06 }),
  // A happy rising arpeggio.
  right: (ctx, dest, t) => {
    const notes = [N.C5, N.E5, N.G5];
    notes.forEach((f, i) => playNote(ctx, dest, f, t + i * 0.1, 0.18, { type: 'triangle' }));
    return playNote(ctx, dest, N.C6, t + 0.3, 0.5, { type: 'triangle', peak: 0.1 });
  },
  // Gentle and kind: two soft, low notes falling a little. Sine only, never a buzzer.
  wrong: (ctx, dest, t) => {
    playNote(ctx, dest, N.E4, t, 0.3, { peak: 0.08 });
    return playNote(ctx, dest, N.C4, t + 0.25, 0.5, { peak: 0.07 });
  },
  // A small fanfare, ending on a chord.
  levelUp: (ctx, dest, t) => {
    const run = [N.G4, N.C5, N.E5, N.G5];
    run.forEach((f, i) => playNote(ctx, dest, f, t + i * 0.12, 0.2, { type: 'triangle' }));
    let end = t;
    for (const f of [N.C5, N.E5, N.G5, N.C6]) {
      end = playNote(ctx, dest, f, t + 0.5, 0.8, { type: 'triangle', peak: 0.06 });
    }
    return end;
  },
};

/** Music volume (the whole loop goes through one gain node). The AC say at most 0.15. */
export const MUSIC_GAIN = 0.12;
/** One beat of the music loop, in seconds (75 bpm). */
export const MUSIC_BEAT = 0.8;

/**
 * The music loop: 4 bars of 4 beats in C major pentatonic, a calm melody over a soft bass.
 * `[melody note or null (rest), length in beats]`. Original, written for SkillQuest.
 */
const MELODY: readonly (readonly [number | null, number])[] = [
  [N.E4, 1],
  [N.G4, 1],
  [N.A4, 2],
  [N.G4, 1],
  [N.E4, 1],
  [N.D4, 2],
  [N.C4, 1],
  [N.D4, 1],
  [N.E4, 1],
  [N.G4, 1],
  [N.E4, 3],
  [null, 1],
];
const BASS: readonly number[] = [N.C3, N.A3, N.G3, N.C3]; // one per bar

/** Beats in one loop (16). */
export const MUSIC_LOOP_BEATS = MELODY.reduce((sum, [, beats]) => sum + beats, 0);

/**
 * Schedules one pass of the loop from `t`. The next pass starts exactly at the returned time,
 * so the loop repeats without a gap.
 */
export function scheduleMusicLoop(ctx: BaseAudioContext, dest: AudioNode, t: number): number {
  let beat = 0;
  for (const [freq, beats] of MELODY) {
    if (freq !== null) {
      playNote(ctx, dest, freq, t + beat * MUSIC_BEAT, beats * MUSIC_BEAT * 0.95, { peak: 0.5 });
    }
    beat += beats;
  }
  BASS.forEach((freq, bar) =>
    playNote(ctx, dest, freq, t + bar * 4 * MUSIC_BEAT, 4 * MUSIC_BEAT * 0.95, { peak: 0.35 }),
  );
  return t + MUSIC_LOOP_BEATS * MUSIC_BEAT;
}
