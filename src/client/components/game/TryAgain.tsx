import { useEffect, useRef, type ReactNode } from 'react';

export interface TryAgainButtonProps {
  /** The game's own button class (e.g. `m-button`), so it looks and wraps as before. */
  className: string;
  /** Sends the same answers again. */
  onClick: () => void;
  /** The label, already translated (the game's `result.retry`). */
  children: ReactNode;
}

/**
 * "Try again" on every game's "could not save" screen (ENH-0056).
 *
 * The pressed "See my result" (or "Try again") button is gone once saving fails, so focus used to
 * fall back to `<body>` and a keyboard or switch user had to Tab through the whole page again.
 * This button takes focus when it mounts. Every game swaps the error screen for its "saving"
 * screen while it sends, so each new failure mounts it again and focus lands here again.
 *
 * Plain `focus()`: the browser's `:focus-visible` heuristics decide whether the ring shows, so a
 * mouse or touch user sees no change, and a keyboard user gets the ring the app already uses.
 * The alert above it (`role="alert"`) is untouched and is still announced once.
 */
export function TryAgainButton({ className, onClick, children }: TryAgainButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <button ref={ref} type="button" className={className} onClick={onClick}>
      {children}
    </button>
  );
}
