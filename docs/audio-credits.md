# Audio credits

Every sound in SkillQuest (ENH-0030) is generated in the browser by our own code with the Web
Audio API: oscillator notes with soft volume envelopes. There are no audio files and nothing is
fetched from other sites.

| Sound | Source | Licence |
|---|---|---|
| Click, right-answer cheer, gentle "next time", level-up fanfare | `src/client/audio/synth.ts` (`SOUNDS`) | Own work, same licence as the code |
| Background music (4-bar pentatonic loop) | `src/client/audio/synth.ts` (`scheduleMusicLoop`) | Own work (original melody), same licence as the code |

Adding a sound file later: own work or CC0 only, at most 30 kB, under `public/audio/`, and add a
row here with its source and licence.
