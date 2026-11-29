import type { ReactNode } from 'react';
import { Mascot, type MascotMoodInput } from './Mascot';

export interface MascotGreetingProps {
  /** Default `wave`. */
  mood?: MascotMoodInput;
  /** The line Otto says. Normal text for screen readers; the picture itself is decorative. */
  children: ReactNode;
  /** Extra class for the text line (e.g. the page's own font size). */
  lineClassName?: string;
}

/**
 * Otto with a short speech-bubble line next to him (ENH-0028). One row when there is room,
 * the line below Otto with large text, so nothing overlaps at 375 px with 200% text.
 */
export function MascotGreeting({ mood = 'wave', children, lineClassName }: MascotGreetingProps) {
  return (
    <div className="mascot-greeting" data-testid="mascot-greeting">
      <Mascot mood={mood} size="m" />
      <p className={['mascot-greeting__line', lineClassName].filter(Boolean).join(' ')}>
        {children}
      </p>
    </div>
  );
}
