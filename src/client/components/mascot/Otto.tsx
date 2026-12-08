import type { ReactNode } from 'react';

/**
 * Otto the otter, drawn by us (ENH-0022, from the concept the stakeholder picked in TASK-0037,
 * `team/assets/mascot/otto-*.svg`). Plain SVG elements on a 120 x 120 grid: no external images,
 * fonts or inline `style` attributes, so it passes the CSP (`style-src 'self'`).
 *
 * Layering, back to front: outfit `back`, tail, ears, body, feet, arms (behind the
 * neckerchief), neckerchief, head, outfit `neck`, cap (or an outfit `hat`), outfit `side`, face
 * (eyes, mouth), the help paw, then mood extras (sparkles, thought bubble, wave lines) on top.
 * The cap never overlaps the face, so drawing it before the face changes nothing visible.
 */

export type MascotMood = 'idle' | 'cheer' | 'help' | 'wave';

const FUR = '#A86B3C';
const FUR_DARK = '#7A4A26';
const ARM = '#9A6033';
const CREAM = '#EBCDA4';
const INK = '#2B1B10';
const MOUTH = '#3B2416';
const NAVY = '#1F3A68';
const NAVY_DARK = '#14264A';
const GOLD = '#F2C14E';
const SKY = '#7FB3E0';
const CLOUD = '#C9D6E8';

/** An arm as one thick rounded stroke with a paw at its end. */
function Arm({ d, paw, className }: { d: string; paw: [number, number]; className?: string }) {
  return (
    <g className={className}>
      <path d={d} fill="none" stroke={ARM} strokeWidth={9} strokeLinecap="round" />
      <circle cx={paw[0]} cy={paw[1]} r={5.5} fill={FUR_DARK} />
    </g>
  );
}

const ARM_LEFT_DOWN = <Arm d="M37 85 Q29 95 33 104" paw={[33, 104]} />;
const ARM_RIGHT_DOWN = <Arm d="M83 85 Q91 95 87 104" paw={[87, 104]} />;

/** Open eyes with a small white catch-light. `dx`/`dy` shift the gaze. */
function OpenEyes({ dx = 0, dy = 0 }: { dx?: number; dy?: number }) {
  return (
    <g>
      {[49, 71].map((x) => (
        <g key={x}>
          <circle cx={x + dx} cy={47 + dy} r={3.8} fill={INK} />
          <circle cx={x + dx + 1.2} cy={45.7 + dy} r={1.25} fill="#fff" />
        </g>
      ))}
    </g>
  );
}

/** Closed, smiling eyes (upside-down arcs) for cheering. */
const HAPPY_EYES = (
  <path
    d="M44.5 48.5 Q49 42 53.5 48.5 M66.5 48.5 Q71 42 75.5 48.5"
    fill="none"
    stroke={INK}
    strokeWidth={3}
    strokeLinecap="round"
  />
);

const SMILE = (
  <path
    d="M53 62 Q60 69 67 62"
    fill="none"
    stroke={MOUTH}
    strokeWidth={2.6}
    strokeLinecap="round"
  />
);

/** Four-point sparkle centred on (x, y) with radius r. */
function Sparkle({ x, y, r, fill }: { x: number; y: number; r: number; fill: string }) {
  return (
    <path
      d={`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`}
      fill={fill}
    />
  );
}

interface Pose {
  arms: ReactNode;
  /** Drawn on top of the head (a paw on the chin). */
  front?: ReactNode;
  eyes: ReactNode;
  mouth: ReactNode;
  extras?: ReactNode;
}

/** Each mood differs in shape and pose (arms, eyes, mouth, extras), not only in colour. */
export const POSES: Record<MascotMood, Pose> = {
  idle: {
    arms: (
      <>
        {ARM_LEFT_DOWN}
        {ARM_RIGHT_DOWN}
      </>
    ),
    eyes: <OpenEyes />,
    mouth: (
      <path
        d="M54.5 62.5 Q60 67 65.5 62.5"
        fill="none"
        stroke={MOUTH}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
    ),
  },
  cheer: {
    arms: (
      <>
        <Arm d="M36 84 Q24 74 20 58" paw={[20, 56]} className="mascot__arm-left" />
        <Arm d="M84 84 Q96 74 100 58" paw={[100, 56]} className="mascot__arm-right" />
      </>
    ),
    eyes: HAPPY_EYES,
    mouth: (
      <>
        <path d="M52 62 Q60 75 68 62Z" fill="#7A2E2E" />
        <path d="M55.5 66.5 Q60 70.5 64.5 66.5 Q60 64.5 55.5 66.5Z" fill="#E57373" />
      </>
    ),
    extras: (
      <g className="mascot__sparkles">
        <Sparkle x={14} y={28} r={5} fill={GOLD} />
        <Sparkle x={106} y={28} r={5} fill={GOLD} />
        <Sparkle x={10} y={80} r={3.5} fill={SKY} />
        <Sparkle x={110} y={78} r={3} fill={SKY} />
      </g>
    ),
  },
  help: {
    arms: (
      <>
        {ARM_LEFT_DOWN}
        <path
          d="M84 88 Q91 76 77 68"
          fill="none"
          stroke={ARM}
          strokeWidth={9}
          strokeLinecap="round"
        />
      </>
    ),
    front: <circle cx={75} cy={68} r={5.5} fill={FUR_DARK} />,
    eyes: (
      <>
        <OpenEyes dx={1.5} dy={-1.5} />
        <path
          d="M44.5 39.5 Q49 37.5 53.5 39.5 M67 38.5 Q71.5 35.5 76 37.5"
          fill="none"
          stroke={FUR_DARK}
          strokeWidth={2.4}
          strokeLinecap="round"
        />
      </>
    ),
    mouth: (
      <path
        d="M55 65 Q60 67 66 63"
        fill="none"
        stroke={MOUTH}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
    ),
    extras: (
      <g className="mascot__bubble">
        <circle cx={85} cy={37} r={2} fill="#fff" stroke={CLOUD} strokeWidth={1.5} />
        <circle cx={89.5} cy={32.5} r={3.2} fill="#fff" stroke={CLOUD} strokeWidth={1.5} />
        <circle cx={101} cy={18} r={12.5} fill="#fff" stroke={CLOUD} strokeWidth={2} />
        <path
          d="M97 14 Q97 9 101 9 Q105 9 105 13 Q105 16 101 17 L101 19.5"
          fill="none"
          stroke={NAVY}
          strokeWidth={2.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={101} cy={24} r={1.7} fill={NAVY} />
      </g>
    ),
  },
  wave: {
    arms: (
      <>
        {ARM_LEFT_DOWN}
        <g className="mascot__wave-arm">
          <Arm d="M84 84 Q98 76 102 58" paw={[102, 56]} />
          <path
            d="M109 42 Q113 47 109 52 M114 38.5 Q119.5 47 114 55.5"
            fill="none"
            stroke={SKY}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
        </g>
      </>
    ),
    eyes: <OpenEyes />,
    mouth: SMILE,
  },
};

/** The parts every mood shares, behind the arms. */
const BACK = (
  <>
    <path d="M82 102 Q110 108 112 90 Q102 98 84 92Z" fill={FUR_DARK} />
    {[35, 85].map((x) => (
      <g key={x}>
        <circle cx={x} cy={40} r={5.5} fill={FUR} />
        <circle cx={x} cy={40} r={2.5} fill={FUR_DARK} />
      </g>
    ))}
    <ellipse cx={60} cy={90} rx={29} ry={24} fill={FUR} />
    <ellipse cx={60} cy={94} rx={18} ry={16} fill={CREAM} />
    <ellipse cx={47} cy={112} rx={9} ry={5} fill={FUR_DARK} />
    <ellipse cx={73} cy={112} rx={9} ry={5} fill={FUR_DARK} />
  </>
);

/** Neckerchief, head and the shared parts of the face, in front of the arms. */
const HEAD = (
  <>
    <path d="M42 72 Q60 80 78 72 L72 80 L60 90 L48 80Z" fill="#E04F4F" />
    <circle cx={60} cy={78.5} r={3} fill="#B83A3A" />
    <circle cx={60} cy={50} r={27} fill={FUR} />
    <ellipse cx={60} cy={61} rx={15} ry={10.5} fill={CREAM} />
    <circle cx={41} cy={58} r={4.2} fill="#F29B9B" opacity={0.8} />
    <circle cx={79} cy={58} r={4.2} fill="#F29B9B" opacity={0.8} />
    <ellipse cx={60} cy={56} rx={4.8} ry={3.4} fill={MOUTH} />
    <ellipse cx={58.6} cy={54.9} rx={1.4} ry={0.8} fill="#fff" opacity={0.6} />
    <path
      d="M47 59 L35 57 M47 62 L36 64 M73 59 L85 57 M73 62 L84 64"
      fill="none"
      stroke={FUR_DARK}
      strokeWidth={1.4}
      strokeLinecap="round"
    />
    <circle cx={52} cy={60} r={0.9} fill={FUR_DARK} />
    <circle cx={68} cy={60} r={0.9} fill={FUR_DARK} />
  </>
);

/** Captain's cap: white crown, navy band and brim, gold badge. */
const CAP = (
  <>
    <ellipse cx={60} cy={22} rx={21} ry={9} fill="#fff" stroke={CLOUD} strokeWidth={1.5} />
    <rect x={39} y={22} width={42} height={8} rx={3} fill={NAVY} />
    <path d="M44 30 Q60 36 76 30Z" fill={NAVY_DARK} />
    <circle cx={60} cy={25.5} r={3} fill={GOLD} />
  </>
);

// ---- Outfits (ENH-0040) ----

const TEAL = '#1F8A7A';
const RED = '#D63C3C';
const BRASS = '#C9962B';
const BRASS_DARK = '#8A6418';
const PIRATE = '#262626';

/**
 * Where an outfit sits, each slot with one fixed anchor in the drawing order:
 * - `back`: behind Otto's body (the life ring leans on his left side);
 * - `neck`: over the neckerchief, under the chin;
 * - `hat`: replaces the cap on top of the head;
 * - `side`: standing next to Otto on his right.
 *
 * Every slot is drawn BEFORE the eyes, mouth, the help-mood paw and the mood extras, and every
 * outfit stays outside the face (`FACE_BOX`), so Otto's face and mood always read. Outfits have
 * no CSS classes that animate: with reduced motion they add no movement at all.
 */
export type OutfitSlot = 'back' | 'neck' | 'hat' | 'side';

export interface OutfitLayer {
  slot: OutfitSlot;
  /** Bounding box [x1, y1, x2, y2] on the 120 x 120 grid; the unit test checks it vs FACE_BOX. */
  box: readonly [number, number, number, number];
  art: ReactNode;
}

/** Eyes, brows (help mood) and mouth (open cheer mouth) on the 120 x 120 grid. */
export const FACE_BOX = [43, 35, 77, 70] as const;

/** Striped knitted scarf wrapped round the neck, one end hanging down. */
const SCARF = (
  <>
    <path d="M35 73 Q60 85 85 73 L86 81 Q60 93 34 81Z" fill={TEAL} />
    <path
      d="M44 77.5V83.5M52 79V85.5M60 79.5V86M68 79V85.5M76 77.5V83.5"
      stroke="#fff"
      strokeWidth={2.5}
    />
    <path d="M67 83 L76 82 L79 103 L69 104Z" fill={TEAL} />
    <path d="M68 90 L77 89 M69 97 L78 96" stroke="#fff" strokeWidth={2.5} />
    <path
      d="M70.5 104V108M73.5 104V108M76.5 103.5V107.5"
      stroke={TEAL}
      strokeWidth={1.6}
      strokeLinecap="round"
    />
  </>
);

/** Red and white life ring leaning on Otto's left side, behind him. */
const LIFE_RING = (
  <>
    <circle cx={17} cy={97} r={10} fill="none" stroke="#fff" strokeWidth={7} />
    {/* 4 red quarters: dash and gap are each 1/8 of the circumference (2 pi 10). */}
    <circle
      cx={17}
      cy={97}
      r={10}
      fill="none"
      stroke={RED}
      strokeWidth={7}
      strokeDasharray="7.854 7.854"
    />
    <circle cx={17} cy={97} r={13.5} fill="none" stroke="#9CA3AF" strokeWidth={1} />
    <circle cx={17} cy={97} r={6.5} fill="none" stroke="#9CA3AF" strokeWidth={1} />
  </>
);

/** Brass telescope standing on Otto's right, leaning out a little. */
const TELESCOPE = (
  <g transform="rotate(15 103 115)">
    <rect x={100.5} y={103} width={5} height={12} rx={1.5} fill={BRASS_DARK} />
    <rect x={99.5} y={91} width={7} height={13} rx={1.5} fill={BRASS} />
    <rect x={98.5} y={77} width={9} height={15} rx={2} fill={NAVY} />
    <rect x={97.5} y={77} width={11} height={3} rx={1} fill={BRASS} />
    <rect x={98.5} y={90} width={9} height={2.5} rx={1} fill={BRASS_DARK} />
  </g>
);

/** Admiral-style captain's hat: navy half-moon with gold trim and a cockade. */
const CAPTAIN_HAT = (
  <>
    <path
      d="M26 30 Q60 -6 94 30 Q60 22 26 30Z"
      fill={NAVY}
      stroke={GOLD}
      strokeWidth={2}
      strokeLinejoin="round"
    />
    <circle cx={60} cy={16} r={5} fill="#fff" stroke={GOLD} strokeWidth={1.5} />
    <circle cx={60} cy={16} r={2.2} fill={RED} />
  </>
);

/** Black three-cornered pirate hat with gold trim and a small white anchor (no skull). */
const PIRATE_HAT = (
  <>
    <path
      d="M30 31 Q34 9 60 12 Q86 9 90 31 Q75 24 60 28 Q45 24 30 31Z"
      fill={PIRATE}
      stroke={GOLD}
      strokeWidth={1.8}
      strokeLinejoin="round"
    />
    <path
      d="M60 14.5V24.5M56.5 17.5H63.5M55.5 21.5Q60 27 64.5 21.5"
      fill="none"
      stroke="#fff"
      strokeWidth={1.6}
      strokeLinecap="round"
    />
  </>
);

/** Outfit id (from `src/shared/rewards.ts`, kind 'outfit') to its layer. */
export const OUTFITS: Record<string, OutfitLayer> = {
  scarf: { slot: 'neck', box: [34, 73, 86, 108], art: SCARF },
  'life-ring': { slot: 'back', box: [3, 83, 31, 111], art: LIFE_RING },
  telescope: { slot: 'side', box: [96, 75, 120, 117], art: TELESCOPE },
  'captain-hat': { slot: 'hat', box: [25, 11, 95, 31], art: CAPTAIN_HAT },
  'pirate-hat': { slot: 'hat', box: [29, 9, 91, 32], art: PIRATE_HAT },
};

/** The layer for `id` in `slot`, or null (no outfit, unknown id, other slot). */
function layer(id: string | null | undefined, slot: OutfitSlot): ReactNode {
  const outfit = id ? OUTFITS[id] : undefined;
  if (!outfit || outfit.slot !== slot) return null;
  return (
    <g className="mascot__outfit" data-outfit-layer={id}>
      {outfit.art}
    </g>
  );
}

/**
 * The full drawing for one mood (the children of the `<svg>`), optionally with an outfit.
 * Without an outfit (or with an id this build does not know) Otto looks as before ENH-0040.
 */
export function OttoDrawing({ mood, outfit }: { mood: MascotMood; outfit?: string | null }) {
  const pose = POSES[mood];
  const hat = layer(outfit, 'hat');
  return (
    <>
      {layer(outfit, 'back')}
      {BACK}
      {pose.arms}
      {HEAD}
      {layer(outfit, 'neck')}
      {hat ?? CAP}
      {layer(outfit, 'side')}
      <g className="mascot__face">
        {pose.eyes}
        {pose.mouth}
      </g>
      {pose.front}
      {pose.extras}
    </>
  );
}
