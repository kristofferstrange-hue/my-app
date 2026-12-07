import { useEffect } from 'react';
import { playSound } from '../../audio';
import { usePrefersReducedMotion } from '../mascot';
import './game.css';

export interface LevelBadgeProps {
  /** Already translated, e.g. "Level 3" / "Nivå 3". */
  level: string;
  /** Already translated total XP, e.g. "240 XP". Leave out for the level alone. */
  xp?: string;
  /** A level-up moment: plays a short pop (never with reduced motion). */
  animate?: boolean;
  className?: string;
}

/**
 * The player's level and total XP as a badge (ENH-0012). Read as one phrase, "Level 3, 240 XP":
 * the comma is for screen readers only.
 */
export function LevelBadge({ level, xp, animate = false, className }: LevelBadgeProps) {
  const reduced = usePrefersReducedMotion();
  // ENH-0030: the level-up moment cheers too (with Sounds on; motion settings don't matter).
  useEffect(() => {
    if (animate) playSound('levelUp');
  }, [animate]);
  const pop = animate && !reduced;
  const classes = ['game-level-badge', pop ? 'game-level-badge--animate' : null, className]
    .filter(Boolean)
    .join(' ');
  return (
    <p className={classes} data-testid="game-level-badge">
      <span className="game-level-badge__level">{level}</span>
      {xp ? (
        <>
          <span className="game-sr-only">, </span>
          <span className="game-level-badge__xp">{xp}</span>
        </>
      ) : null}
    </p>
  );
}
