/**
 * Otto, the SkillQuest mascot (ENH-0022). Import from here, also in learning apps:
 * `import { Mascot } from '../../../client/components/mascot';`
 */
export {
  MASCOT_MOODS,
  MASCOT_SIZES,
  Mascot,
  resolveMood,
  resolveSize,
  usePrefersReducedMotion,
  type MascotMood,
  type MascotMoodInput,
  type MascotProps,
  type MascotSize,
} from './Mascot';
export { MascotGreeting, type MascotGreetingProps } from './MascotGreeting';
export { OttoOutfitContext, SetOttoOutfitContext, useOttoOutfit, useSetOttoOutfit } from './outfit';
export { OUTFITS, FACE_BOX, type OutfitLayer, type OutfitSlot } from './Otto';
export {
  GameMascot,
  REACTION_LINES,
  reactionLineNo,
  reactionMood,
  useMascotReaction,
  type GameMascotProps,
} from './GameMascot';
