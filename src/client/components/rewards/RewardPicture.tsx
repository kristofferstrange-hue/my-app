import type { ReactNode } from 'react';
import { OUTFITS, OttoDrawing } from '../mascot/Otto';

/**
 * Pictures for the reward track (ENH-0035): our own inline SVG, so no requests and no CSP
 * change. Nautical stickers on a round sticker background, and medals on a ribbon. Colours are
 * SVG presentation attributes (not inline styles). A locked reward is greyed by CSS
 * (`.reward-picture--locked`); its shape stays visible so kids can see what is coming.
 */
const NAVY = '#1e3a8a';
const SEA = '#0369a1';
const SAND = '#fde68a';
const WHITE = '#ffffff';
const RED = '#dc2626';
const BROWN = '#92400e';

function Sticker({ bg, children }: { bg: string; children: ReactNode }) {
  return (
    <>
      <circle cx="32" cy="32" r="30" fill={WHITE} stroke={NAVY} strokeWidth="2" />
      <circle cx="32" cy="32" r="26" fill={bg} />
      {children}
    </>
  );
}

function Medal({ metal, rim, label }: { metal: string; rim: string; label: string }) {
  return (
    <>
      <path d="M20 2h10l6 22h-10z" fill={RED} />
      <path d="M44 2H34l-6 22h10z" fill={SEA} />
      <circle cx="32" cy="40" r="20" fill={metal} stroke={rim} strokeWidth="3" />
      <circle cx="32" cy="40" r="13" fill="none" stroke={rim} strokeWidth="1.5" />
      <text
        x="32"
        y="46"
        textAnchor="middle"
        fontSize="16"
        fontWeight="700"
        fontFamily="system-ui, sans-serif"
        fill={rim}
      >
        {label}
      </text>
    </>
  );
}

const DRAWINGS: Record<string, ReactNode> = {
  anchor: (
    <Sticker bg="#bfdbfe">
      <g fill="none" stroke={NAVY} strokeWidth="4" strokeLinecap="round">
        <circle cx="32" cy="16" r="4" />
        <path d="M32 20v28M24 27h16M17 38c2 8 8 12 15 12s13-4 15-12" />
      </g>
    </Sticker>
  ),
  shell: (
    <Sticker bg="#fce7f3">
      <path d="M32 14c-12 0-20 10-20 22l20 14 20-14c0-12-8-22-20-22z" fill="#f9a8d4" />
      <g stroke="#be185d" strokeWidth="2.5" strokeLinecap="round">
        <path d="M32 50V16M32 50L20 22M32 50l12-28M32 50L14 32M32 50l18-18" />
      </g>
    </Sticker>
  ),
  lighthouse: (
    <Sticker bg="#bae6fd">
      <path d="M26 22h12l3 28H23z" fill={WHITE} stroke={NAVY} strokeWidth="2" />
      <path d="M25 32h14l1 6H24z" fill={RED} />
      <rect x="27" y="14" width="10" height="8" fill={SAND} stroke={NAVY} strokeWidth="2" />
      <path d="M25 14l7-6 7 6z" fill={RED} />
      <path d="M12 52h40" stroke={SEA} strokeWidth="4" strokeLinecap="round" />
    </Sticker>
  ),
  'bronze-medal': <Medal metal="#d6a36b" rim="#7c4a1e" label="3" />,
  compass: (
    <Sticker bg="#e0f2fe">
      <circle cx="32" cy="32" r="18" fill={WHITE} stroke={NAVY} strokeWidth="3" />
      <path d="M32 16l5 16h-10z" fill={RED} />
      <path d="M32 48l-5-16h10z" fill={NAVY} />
      <circle cx="32" cy="32" r="2.5" fill={NAVY} />
    </Sticker>
  ),
  'ships-wheel': (
    <Sticker bg="#fef3c7">
      <g stroke={BROWN} strokeWidth="4" strokeLinecap="round" fill="none">
        <circle cx="32" cy="32" r="13" />
        <path d="M32 10v44M10 32h44M16.5 16.5l31 31M47.5 16.5l-31 31" />
      </g>
      <circle cx="32" cy="32" r="4" fill={BROWN} />
    </Sticker>
  ),
  'silver-medal': <Medal metal="#d1d5db" rim="#4b5563" label="2" />,
  sailboat: (
    <Sticker bg="#bae6fd">
      <path d="M30 12v30H14z" fill={WHITE} stroke={NAVY} strokeWidth="2" />
      <path d="M34 18v24h14z" fill={RED} />
      <path d="M12 44h40l-6 8H18z" fill={BROWN} />
      <path d="M30 12v32" stroke={NAVY} strokeWidth="2" />
    </Sticker>
  ),
  'treasure-chest': (
    <Sticker bg="#fef9c3">
      <path d="M14 30h36v18H14z" fill={BROWN} />
      <path d="M14 30c0-8 6-12 18-12s18 4 18 12z" fill="#b45309" />
      <path d="M14 30h36M32 18v30" stroke="#facc15" strokeWidth="3" />
      <rect x="28" y="28" width="8" height="8" rx="1" fill="#facc15" />
    </Sticker>
  ),
  'gold-medal': <Medal metal="#facc15" rim="#92400e" label="1" />,
};

export function RewardPicture({
  id,
  label,
  locked = false,
  size = 72,
}: {
  id: string;
  /** Translated reward name: the picture's alt text. */
  label: string;
  locked?: boolean;
  size?: number;
}) {
  const outfit = id in OUTFITS;
  return (
    <svg
      className={`reward-picture${locked ? ' reward-picture--locked' : ''}`}
      viewBox={outfit ? '0 0 120 120' : '0 0 64 64'}
      width={size}
      height={size}
      role="img"
      aria-label={label}
      focusable="false"
      data-outfit={outfit ? id : undefined}
    >
      {outfit ? (
        // ENH-0040: an outfit is shown as Otto wearing it (same art as the mascot, no new files).
        <>
          <circle cx="60" cy="60" r="58" fill="#e0f2fe" stroke={NAVY} strokeWidth="3" />
          <OttoDrawing mood="idle" outfit={id} />
        </>
      ) : (
        (DRAWINGS[id] ?? <circle cx="32" cy="32" r="28" fill="#e5e7eb" />)
      )}
    </svg>
  );
}

/** Ids with a picture (the catalogue test checks every reward has one). */
export const REWARD_PICTURE_IDS = [...Object.keys(DRAWINGS), ...Object.keys(OUTFITS)];
