/**
 * Sounds and music (ENH-0030), all synthesised with Web Audio: no files, nothing fetched.
 * Apps never create audio themselves; the shared mascot reaction and level badge play the
 * cheer, the gentle "next time" and the level-up sounds, and `SoundProvider` the clicks.
 */
export { audio, createAudioEngine, playSound, type AudioEngine } from './engine';
export { SOUND_NAMES, type SoundName } from './synth';
export { SoundProvider, useSoundSettings, useSounds, type SoundSettingsApi } from './SoundProvider';
export { type SoundSettings } from './settings';
