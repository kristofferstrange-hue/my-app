import { usePrefersReducedMotion } from '../mascot';
import './game.css';

export interface StreakCounterProps {
  /** Already translated text, e.g. "3 in a row!" / "3 på rad!". */
  label: string;
  /** Changes with each new answer, so the pop plays again (no animation with reduced motion). */
  count: number;
  className?: string;
}

/**
 * "3 in a row!" next to the answer feedback (ENH-0012). Small and inline, so it fits on the
 * feedback line without pushing the buttons below it down. The flame is decorative; the text
 * says it all. Put it inside the game's live region to have it read with the feedback.
 */
export function StreakCounter({ label, count, className }: StreakCounterProps) {
  const reduced = usePrefersReducedMotion();
  const classes = ['game-streak', reduced ? null : 'game-streak--animate', className]
    .filter(Boolean)
    .join(' ');
  return (
    <span key={count} className={classes} data-count={count} data-testid="game-streak">
      <svg className="game-streak__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path
          d="M12 2c1 3.5-1.5 5-1.5 7.5 0 1.4 1 2.5 2.3 2.5 1.6 0 2.4-1.3 2.2-3.2C17.5 10.5 19 13 19 15.5 19 19.1 15.9 22 12 22s-7-2.9-7-6.5C5 10.5 10 8 12 2z"
          fill="#f97316"
        />
        <path
          d="M12 14c.6 1.6 2.5 2.3 2.5 4.2A2.5 2.5 0 0 1 9.5 18c0-1.6 1.7-2.4 2.5-4z"
          fill="#fde047"
        />
      </svg>
      <span>{label}</span>
    </span>
  );
}
