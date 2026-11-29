import type { ReactNode } from 'react';

/**
 * Otto the otter, drawn by us (ENH-0022, from the concept the stakeholder picked in TASK-0037,
 * `team/assets/mascot/otto-*.svg`). Plain SVG elements on a 120 x 120 grid: no external images,
 * fonts or inline `style` attributes, so it passes the CSP (`style-src 'self'`).
 *
 * Layering, back to front: tail, ears, body, feet, arms (behind the neckerchief), neckerchief,
 * head, face, cap, then mood extras (sparkles, thought bubble, wave lines) on top.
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

/** The full drawing for one mood (the children of the `<svg>`). */
export function OttoDrawing({ mood }: { mood: MascotMood }) {
  const pose = POSES[mood];
  return (
    <>
      {BACK}
      {pose.arms}
      {HEAD}
      {pose.eyes}
      {pose.mouth}
      {pose.front}
      {CAP}
      {pose.extras}
    </>
  );
}
