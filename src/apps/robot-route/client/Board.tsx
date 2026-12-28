import { useLayoutEffect, useRef } from 'react';
import { usePrefersReducedMotion } from '../../../client/components/mascot';
import { placeInList, type Grid, type Pose, type Run } from '../logic/simulate';

/** One square of the grid, in SVG units. */
const CELL = 40;
/** The robot takes one step in this time (also the pause between two steps). */
export const STEP_MS = 300;
/** How far the robot nudges into a rock or edge, as a share of a square. */
const BUMP = 0.28;

type Place = { x: number; y: number; angle: number };

const placeOf = ({ cell, dir }: Pose, size: number): Place => ({
  x: (cell % size) * CELL + CELL / 2,
  y: Math.floor(cell / size) * CELL + CELL / 2,
  angle: dir * 90,
});

const transformOf = ({ x, y, angle }: Place) =>
  `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angle.toFixed(1)})`;

const ease = (t: number) => t * t * (3 - 2 * t);

/** Between two places at `t` (0..1); a quarter turn always goes the short way round. */
function between(from: Place, to: Place, t: number): Place {
  const turn = ((to.angle - from.angle + 540) % 360) - 180;
  const e = ease(t);
  return {
    x: from.x + (to.x - from.x) * e,
    y: from.y + (to.y - from.y) * e,
    angle: from.angle + turn * e,
  };
}

/** Out towards the obstacle and back again. */
function nudge(at: Place, t: number): Place {
  const out = Math.sin(Math.PI * t) * BUMP * CELL;
  const rad = (at.angle * Math.PI) / 180;
  return { ...at, x: at.x + Math.sin(rad) * out, y: at.y - Math.cos(rad) * out };
}

/**
 * The robot, seen from above, with its eyes and yellow lamp in front. It moves by its SVG
 * `transform` attribute (no inline styles, CSP): with `glide` from the last pose to this one in
 * one step's time, otherwise (and with reduced motion) at once.
 */
function Robot({
  pose,
  size,
  glide,
  bump,
  happy,
  frame,
}: {
  pose: Pose;
  size: number;
  glide: boolean;
  bump: boolean;
  happy: boolean;
  /** Changes with every step, so a bump (same pose) moves too. */
  frame: number;
}) {
  const ref = useRef<SVGGElement>(null);
  const last = useRef<Place | null>(null);
  const { cell, dir } = pose;
  const target = transformOf(placeOf(pose, size));

  useLayoutEffect(() => {
    const g = ref.current;
    const to = placeOf({ cell, dir }, size);
    const from = last.current;
    last.current = to;
    if (!g || !glide || !from) return;
    const at = (t: number) => (bump ? nudge(to, t) : between(from, to, t));
    g.setAttribute('transform', transformOf(at(0)));
    let raf = 0;
    let began: number | null = null;
    const draw = (now: number) => {
      began ??= now;
      const t = Math.min(1, (now - began) / (STEP_MS * 0.9));
      g.setAttribute('transform', transformOf(at(t)));
      if (t < 1) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      g.setAttribute('transform', transformOf(to));
    };
  }, [cell, dir, size, glide, bump, frame]);

  return (
    <g ref={ref} transform={target} data-testid="rr-robot" data-at={`${cell}:${dir}`}>
      <g className={happy ? 'rr-robot rr-robot--happy' : 'rr-robot'}>
        <path d="M-6 -13L0 -19L6 -13z" fill="#facc15" stroke="#854d0e" strokeWidth="1.5" />
        <rect x="-15" y="-8" width="5" height="17" rx="2.5" fill="#1e293b" />
        <rect x="10" y="-8" width="5" height="17" rx="2.5" fill="#1e293b" />
        <rect
          x="-11"
          y="-13"
          width="22"
          height="25"
          rx="6"
          fill="#38bdf8"
          stroke="#0c4a6e"
          strokeWidth="2"
        />
        <circle cx="-4.5" cy="-6.5" r="3.4" fill="#ffffff" stroke="#0c4a6e" />
        <circle cx="4.5" cy="-6.5" r="3.4" fill="#ffffff" stroke="#0c4a6e" />
        <circle cx="-4.5" cy="-7.5" r="1.6" fill="#0f172a" />
        <circle cx="4.5" cy="-7.5" r="1.6" fill="#0f172a" />
        <path
          d="M-5 3Q0 7 5 3"
          fill="none"
          stroke="#0c4a6e"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

function Rock({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} data-testid="rr-rock">
      <path
        d="M-14 11L-15 1L-8 -9L2 -13L11 -7L15 3L13 11z"
        fill="#78716c"
        stroke="#292524"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M-8 -3L0 -8L5 -3" fill="none" stroke="#d6d3d1" strokeWidth="2.5" />
    </g>
  );
}

function Flag({ x, y, won }: { x: number; y: number; won: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`} data-testid="rr-flag">
      <rect x="-17" y="-17" width="34" height="34" rx="7" fill="#bbf7d0" stroke="#15803d" />
      <g className={won ? 'rr-flag rr-flag--won' : 'rr-flag'}>
        <path d="M-7 14V-14" stroke="#14532d" strokeWidth="3" strokeLinecap="round" />
        <path d="M-6 -13L13 -7L-6 0z" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.5" />
      </g>
    </g>
  );
}

/** Little stars that fly out from the flag. Only drawn with motion allowed. */
function Sparkles({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} data-testid="rr-sparkles">
      {[0, 60, 120, 180, 240, 300].map((angle) => (
        <g key={angle} transform={`rotate(${angle})`}>
          <path
            className="rr-sparkle"
            d="M0 -20l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z"
            fill="#facc15"
            stroke="#a16207"
          />
        </g>
      ))}
    </g>
  );
}

/** The squares the robot has moved to, each with the number of the list step that did it. */
function Trail({
  grid,
  run,
  upTo,
  length,
}: {
  grid: Grid;
  run: Run;
  upTo: number;
  length: number;
}) {
  const places = run.path.slice(0, upTo + 1).map((p) => placeOf(p, grid.size));
  const marks = new Map<number, number>();
  for (let i = 1; i <= upTo; i++) {
    if (run.path[i]!.cell !== run.path[i - 1]!.cell) {
      marks.set(run.path[i]!.cell, placeInList(i, length).step);
    }
  }
  return (
    <g data-testid="rr-trail">
      <polyline
        points={places.map((p) => `${p.x},${p.y}`).join(' ')}
        fill="none"
        stroke="#7c3aed"
        strokeWidth="4"
        strokeDasharray="1 7"
        strokeLinecap="round"
      />
      {[...marks].map(([cell, step]) => {
        const { x, y } = placeOf({ cell, dir: 0 }, grid.size);
        return (
          <g key={cell} transform={`translate(${x} ${y})`} data-testid="rr-mark" data-cell={cell}>
            <circle r="9.5" fill="#ede9fe" stroke="#6d28d9" strokeWidth="1.5" />
            <text className="rr-mark" textAnchor="middle" y="4.5">
              {step}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export interface BoardProps {
  grid: Grid;
  pose: Pose;
  /** The run on screen (its trail), how many of its steps have been done, and the list's length. */
  trail?: { run: Run; upTo: number; length: number };
  /** The robot is running: it glides to `pose`. */
  running?: boolean;
  bump?: boolean;
  solved?: boolean;
}

/**
 * The grid: robot, flag, rocks and the numbered trail. Decorative for screen readers: the game
 * describes the same grid in words next to it.
 */
export function Board({ grid, pose, trail, running, bump, solved }: BoardProps) {
  const reduced = usePrefersReducedMotion();
  const { size, start, goal, rocks } = grid;
  const side = size * CELL;
  const flag = placeOf({ cell: goal, dir: 0 }, size);
  const home = placeOf(start, size);
  const party = Boolean(solved) && !reduced;
  return (
    <svg
      className="rr-board"
      viewBox={`-3 -3 ${side + 6} ${side + 6}`}
      aria-hidden="true"
      focusable="false"
      data-testid="rr-board"
      data-size={size}
      data-start={`${start.cell}:${start.dir}`}
      data-goal={goal}
      data-rocks={rocks.join(',')}
    >
      <rect x="-2" y="-2" width={side + 4} height={side + 4} rx="6" fill="#0369a1" />
      {Array.from({ length: size * size }, (_, c) => (
        <rect
          key={c}
          x={(c % size) * CELL + 1}
          y={Math.floor(c / size) * CELL + 1}
          width={CELL - 2}
          height={CELL - 2}
          rx="4"
          fill={(c + Math.floor(c / size) * (size + 1)) % 2 ? '#e0f2fe' : '#f0f9ff'}
        />
      ))}
      {/* Where the robot starts, so the kid can follow the trail after a run. */}
      <circle
        cx={home.x}
        cy={home.y}
        r="16"
        fill="none"
        stroke="#0369a1"
        strokeWidth="2"
        strokeDasharray="4 3"
      />
      {rocks.map((c) => {
        const { x, y } = placeOf({ cell: c, dir: 0 }, size);
        return <Rock key={c} x={x} y={y} />;
      })}
      <Flag x={flag.x} y={flag.y} won={party} />
      {trail ? <Trail grid={grid} {...trail} /> : null}
      <Robot
        pose={pose}
        size={size}
        glide={Boolean(running) && !reduced && (trail?.upTo ?? 0) > 0}
        bump={Boolean(bump)}
        happy={party}
        frame={trail?.upTo ?? 0}
      />
      {party ? <Sparkles x={flag.x} y={flag.y} /> : null}
    </svg>
  );
}
