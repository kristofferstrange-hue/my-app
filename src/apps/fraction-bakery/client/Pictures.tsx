import { Fragment, useId, type ReactNode } from 'react';
import type { Fraction, Shape } from '../logic/fractions';
import {
  BAR_HEIGHT,
  BAR_WIDTH,
  barPieces,
  PIZZA_R,
  PIZZA_SIZE,
  pizzaSlices,
  type Slice,
} from '../logic/geometry';

/**
 * Fraction bakery pictures (ENH-0044): our own inline SVG, no external assets, no inline styles
 * (CSP `style-src 'self'`). Pure from `{n, d}`.
 *
 * Colour is never the only clue: a coloured slice is filled with a striped pattern and has a
 * thick dark outline; a plain slice is light with a thin outline. Each picture is one image
 * with a text alternative ("3 of 8 equal slices are coloured.").
 */

const INK = '#78350f';
const PLAIN = '#fffbeb';
const FILL = '#fbbf24';
const STRIPE = '#b45309';

/** An id that is safe inside `url(#...)`. */
function usePatternId(): string {
  return `fb-hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

function Hatch({ id }: { id: string }) {
  return (
    <defs>
      <pattern
        id={id}
        patternUnits="userSpaceOnUse"
        width="10"
        height="10"
        patternTransform="rotate(45)"
      >
        <rect width="10" height="10" fill={FILL} />
        <rect width="4" height="10" fill={STRIPE} />
      </pattern>
    </defs>
  );
}

/** Plain slices first, so the thick outlines of the coloured ones are drawn on top. */
const paintOrder = <S extends Slice>(slices: S[]) => [
  ...slices.filter((s) => !s.coloured),
  ...slices.filter((s) => s.coloured),
];

function SliceShape({ slice, hatch }: { slice: Slice; hatch: string }) {
  return (
    <path
      d={slice.path}
      fill={slice.coloured ? `url(#${hatch})` : PLAIN}
      stroke={INK}
      strokeWidth={slice.coloured ? 5 : 2}
      strokeLinejoin="round"
      data-coloured={slice.coloured ? 'true' : 'false'}
    />
  );
}

/** The slice number on a white disc, so it reads on stripes too. */
function SliceNumber({ slice, r, size }: { slice: Slice; r: number; size: number }) {
  return (
    <g data-testid="fb-slice-number">
      <circle
        cx={slice.label.x}
        cy={slice.label.y}
        r={r}
        fill="#ffffff"
        stroke={INK}
        strokeWidth="1.5"
      />
      <text
        x={slice.label.x}
        y={slice.label.y}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={size}
        fontWeight="700"
        fill="#1f2937"
      >
        {slice.index + 1}
      </text>
    </g>
  );
}

export interface PictureProps {
  n: number;
  d: number;
  /** The text alternative ("3 of 8 equal slices are coloured."). */
  label: string;
  /** Show the slice numbers 1..d (the wrong-answer explanation). */
  numbered?: boolean;
  className?: string;
}

/** A round pizza cut into `d` equal slices, the first `n` (clockwise from the top) coloured. */
export function Pizza({ n, d, label, numbered = false, className = '' }: PictureProps) {
  const hatch = usePatternId();
  const slices = pizzaSlices(n, d);
  const c = PIZZA_SIZE / 2;
  return (
    <svg
      className={`fb-pic fb-pizza ${className}`.trim()}
      viewBox={`0 0 ${PIZZA_SIZE} ${PIZZA_SIZE}`}
      role="img"
      aria-label={label}
      focusable="false"
      data-shape="pizza"
      data-n={n}
      data-d={d}
    >
      <Hatch id={hatch} />
      <circle cx={c} cy={c} r={PIZZA_R + 4} fill="#fde68a" stroke={INK} strokeWidth="2" />
      {paintOrder(slices).map((s) => (
        <SliceShape key={s.index} slice={s} hatch={hatch} />
      ))}
      {numbered
        ? slices.map((s) => <SliceNumber key={s.index} slice={s} r={12} size={15} />)
        : null}
    </svg>
  );
}

/** A bar cut into `d` equal pieces, the first `n` (from the left) coloured. */
export function Bar({ n, d, label, numbered = false, className = '' }: PictureProps) {
  const hatch = usePatternId();
  const pieces = barPieces(n, d);
  return (
    <svg
      className={`fb-pic fb-bar ${className}`.trim()}
      viewBox={`0 0 ${BAR_WIDTH} ${BAR_HEIGHT}`}
      role="img"
      aria-label={label}
      focusable="false"
      data-shape="bar"
      data-n={n}
      data-d={d}
    >
      <Hatch id={hatch} />
      {paintOrder(pieces).map((s) => (
        <SliceShape key={s.index} slice={s} hatch={hatch} />
      ))}
      {numbered ? pieces.map((s) => <SliceNumber key={s.index} slice={s} r={9} size={12} />) : null}
    </svg>
  );
}

export function Picture({ shape, ...props }: PictureProps & { shape: Shape }) {
  return shape === 'pizza' ? <Pizza {...props} /> : <Bar {...props} />;
}

/**
 * A fraction shown stacked (3 over 8) with its name in the locale ("3 of 8" / "3 av 8" /
 * "3 sur 8"). The digits stay visible text; the image role gives the whole a spoken name.
 */
export function FractionText({
  f,
  label,
  className = '',
}: {
  f: Fraction;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={`fb-frac ${className}`.trim()}
      role="img"
      aria-label={label}
      data-fraction={`${f.n}/${f.d}`}
    >
      <span className="fb-frac__n">{f.n}</span>
      <span className="fb-frac__d">{f.d}</span>
    </span>
  );
}

/** Stands in for a fraction inside a translated sentence until it is drawn stacked. */
export const FRACTION_MARK = '';

/**
 * A translated sentence with `FRACTION_MARK` replaced by `fraction` (any word order). The
 * fraction stays on one line with the punctuation right after it ("3/8 ?" in French, "3/8."),
 * so a "?" never wraps onto a line of its own.
 */
export function withFraction(text: string, fraction: ReactNode): ReactNode {
  const parts = text.split(FRACTION_MARK);
  if (parts.length === 1) return text;
  return parts.map((part, i) => {
    if (i === 0) return <Fragment key={i}>{part}</Fragment>;
    const glued = /^[^ \t\n]*/.exec(part)?.[0] ?? '';
    return (
      <Fragment key={i}>
        <span className="fb-nowrap">
          {fraction}
          {glued}
        </span>
        {part.slice(glued.length)}
      </Fragment>
    );
  });
}
