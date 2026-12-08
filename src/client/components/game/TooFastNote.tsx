import { useTranslation } from 'react-i18next';

export interface TooFastNoteProps {
  /** Right answers in the round (the server's count, e.g. `data.last`). */
  correct: number;
  /** Right answers that counted for stars, XP and levels (the server's, e.g. `data.lastCounted`). */
  counted: number;
}

/** Right answers that were too fast to count. Never negative; 0 when either number is missing. */
export function tooFastCount(correct: unknown, counted: unknown): number {
  if (typeof correct !== 'number' || typeof counted !== 'number') return 0;
  return Math.max(0, Math.floor(correct) - Math.floor(counted));
}

/**
 * ENH-0037: "N answers were too fast to count. Look carefully before you tap!" on a game's
 * result screen, so "10 of 10" next to 0 stars makes sense. Put it after the title and before the
 * stars; it is a plain paragraph, read in that order. Renders nothing when every right answer
 * counted. Unlike the other game pieces it translates itself (platform `apps` namespace), so
 * every game says the same thing with no strings of its own. The client never recounts: both
 * numbers come from the server's saved result.
 */
export function TooFastNote({ correct, counted }: TooFastNoteProps) {
  const { t } = useTranslation('apps');
  const n = tooFastCount(correct, counted);
  if (n === 0) return null;
  return (
    <p className="game-too-fast" data-testid="game-too-fast" data-count={n}>
      {t('result.tooFast', { count: n })}
    </p>
  );
}
