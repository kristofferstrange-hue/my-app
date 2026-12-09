import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { OttoDrawing, type MascotMood } from './Otto';
import { useOttoOutfit } from './outfit';
import './mascot.css';

export type { MascotMood } from './Otto';

/** The four moods (ENH-0022). cheer = success, help = mistakes or errors, wave = greetings. */
export const MASCOT_MOODS = [
  'idle',
  'cheer',
  'help',
  'wave',
] as const satisfies readonly MascotMood[];

/** Friendly aliases matching the concept files (`otto-happy.svg`, `otto-think.svg`). */
const MOOD_ALIASES = { happy: 'cheer', think: 'help' } as const satisfies Record<
  string,
  MascotMood
>;

export type MascotMoodInput = MascotMood | keyof typeof MOOD_ALIASES;

/** Named sizes in CSS px. Any number from 48 to 160 also works and stays crisp. */
export const MASCOT_SIZES = { s: 48, m: 96, l: 160 } as const;

export type MascotSize = keyof typeof MASCOT_SIZES | number;

export function resolveMood(mood: MascotMoodInput): MascotMood {
  return mood in MOOD_ALIASES
    ? MOOD_ALIASES[mood as keyof typeof MOOD_ALIASES]
    : (mood as MascotMood);
}

export function resolveSize(size: MascotSize): number {
  return typeof size === 'number' ? size : MASCOT_SIZES[size];
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia(REDUCED_MOTION).matches
  );
}

/** True while the user asks for reduced motion (OS or browser setting); follows live changes. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
}

export interface MascotProps {
  /** Default `idle`. A change plays a short, gentle animation (none with reduced motion). */
  mood?: MascotMoodInput;
  /** `s` 48 px, `m` 96 px (default), `l` 160 px, or a number of CSS px. Always square. */
  size?: MascotSize;
  /**
   * Accessible name. Default: decorative (`aria-hidden`), right when text next to it says the
   * same thing. `true` = the translated name for the mood ("Otto waving"); a string = your own
   * (already translated) text.
   */
  label?: boolean | string;
  /** Set to false for a still picture. Reduced motion always wins. */
  animate?: boolean;
  /**
   * Otto outfit id (ENH-0040), or null for none. Default: the signed-in kid's choice from
   * `OttoOutfitContext` (none while signed out). The outfit never animates on its own.
   */
  outfit?: string | null;
  className?: string;
}

/**
 * Otto, the SkillQuest mascot (ENH-0022): an inline SVG, so no requests and no CSP changes.
 *
 * ```tsx
 * <Mascot mood="wave" size="m" />                // decorative, next to a text line
 * <Mascot mood={right ? 'cheer' : 'help'} label /> // announced as "Otto cheering"
 * ```
 */
export function Mascot({
  mood = 'idle',
  size = 'm',
  label,
  animate = true,
  outfit,
  className,
}: MascotProps) {
  const { t } = useTranslation('mascot');
  const chosen = useOttoOutfit();
  const worn = outfit === undefined ? chosen : outfit;
  const reduced = usePrefersReducedMotion();
  const resolved = resolveMood(mood);
  const px = resolveSize(size);
  const name = typeof label === 'string' ? label : label ? t(`label.${resolved}`) : null;
  const classes = ['mascot', animate && !reduced ? 'mascot--animate' : null, className]
    .filter(Boolean)
    .join(' ');

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      width={px}
      height={px}
      className={classes}
      data-mood={resolved}
      data-outfit={worn ?? undefined}
      focusable="false"
      {...(name ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true })}
    >
      {/* `key` remounts the pose on a mood change, so the CSS animation plays again. */}
      <g key={resolved} className="mascot__pose">
        <OttoDrawing mood={resolved} outfit={worn} />
      </g>
    </svg>
  );
}
