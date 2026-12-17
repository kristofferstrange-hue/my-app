/**
 * Shared game UI (ENH-0012). Import from here, also in learning apps:
 * `import { LevelBadge, StarRating, StreakCounter } from '../../../client/components/game';`
 * Every label is passed in already translated (from the app's own i18n namespace), so a game
 * keeps its own wording. Animations respect `prefers-reduced-motion`.
 */
export { LevelBadge, type LevelBadgeProps } from './LevelBadge';
export { StarRating, type StarRatingProps } from './StarRating';
export { StreakCounter, type StreakCounterProps } from './StreakCounter';
export { TooFastNote, tooFastCount, type TooFastNoteProps } from './TooFastNote';
export { BackToMenu, type BackToMenuProps } from './BackToMenu';
export { WhyRegion, focusExplanation, useAnswerFocus, type WhyRegionProps } from './GotIt';
export { TryAgainButton, type TryAgainButtonProps } from './TryAgain';
