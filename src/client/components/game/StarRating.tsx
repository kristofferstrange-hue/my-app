import './game.css';

export interface StarRatingProps {
  /** Stars earned, 0..max. Out-of-range values are clamped. */
  stars: number;
  /** Default 3. */
  max?: number;
  /** Already translated accessible text, e.g. "2 of 3 stars". Read once, as one image. */
  label: string;
  className?: string;
}

/** A filled star (earned) or an outline (not earned). The shape differs, not only the colour. */
function Star({ filled }: { filled: boolean }) {
  return (
    <svg
      className={`game-star game-star--${filled ? 'on' : 'off'}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * 0 to `max` stars for a round (ENH-0012). One `role="img"` with the label, so screen readers
 * announce it once ("2 of 3 stars"), never each star.
 */
export function StarRating({ stars, max = 3, label, className }: StarRatingProps) {
  const earned = Math.max(0, Math.min(max, Math.floor(Number.isFinite(stars) ? stars : 0)));
  return (
    <div
      className={['game-stars', className].filter(Boolean).join(' ')}
      role="img"
      aria-label={label}
      data-stars={earned}
      data-testid="game-stars"
    >
      {Array.from({ length: max }, (_, i) => (
        <Star key={i} filled={i < earned} />
      ))}
    </div>
  );
}
