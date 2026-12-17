import { Fragment, useId, type ReactNode } from 'react';
import type { Fraction, Shape } from '../logic/fractions';
import {
  BAR_HEIGHT,
  BAR_WIDTH,
  barCutLines,
  barPieces,
  type CutLine,
  HUNDRED_SIZE,
  hundredOutline,
  hundredSquares,
  PIZZA_R,
  PIZZA_SIZE,
  pizzaCutLines,
  pizzaSlices,
  type Slice,
  tenthLines,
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

/**
 * The thin lines that cut every slice into k (ENH-0048). They draw in one after another (CSS
 * `fb-cut`), or are simply there with `prefers-reduced-motion`.
 */
function CutLines({ lines }: { lines: CutLine[] }) {
  return (
    <g className="fb-cuts">
      {lines.map((l, i) => (
        <line
          key={i}
          className={`fb-cut fb-cut--${Math.min(i, 9)}`}
          x1={l.x1}
          y1={l.y1}
          x2={l.x2}
          y2={l.y2}
          stroke={INK}
          strokeWidth="2"
          strokeLinecap="round"
          data-testid="fb-cut-line"
        />
      ))}
    </g>
  );
}

export interface PictureProps {
  n: number;
  d: number;
  /**
   * ENH-0048: n/d drawn as (n / cut)/(d / cut) with every slice cut into `cut` by thin lines,
   * so it is visibly the same amount as the coarser picture next to it. Default 1 (no cuts).
   */
  cut?: number;
  /** The text alternative ("3 of 8 equal slices are coloured."). */
  label: string;
  /** Show the slice numbers 1..d (the wrong-answer explanation). */
  numbered?: boolean;
  className?: string;
}

/** A round pizza cut into `d` equal slices, the first `n` (clockwise from the top) coloured. */
export function Pizza({ n, d, cut = 1, label, numbered = false, className = '' }: PictureProps) {
  const hatch = usePatternId();
  const slices = pizzaSlices(n / cut, d / cut);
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
      data-cut={cut}
    >
      <Hatch id={hatch} />
      <circle cx={c} cy={c} r={PIZZA_R + 4} fill="#fde68a" stroke={INK} strokeWidth="2" />
      {paintOrder(slices).map((s) => (
        <SliceShape key={s.index} slice={s} hatch={hatch} />
      ))}
      {cut > 1 ? <CutLines lines={pizzaCutLines(d / cut, cut)} /> : null}
      {numbered
        ? slices.map((s) => <SliceNumber key={s.index} slice={s} r={12} size={15} />)
        : null}
    </svg>
  );
}

/** A bar cut into `d` equal pieces, the first `n` (from the left) coloured. */
export function Bar({ n, d, cut = 1, label, numbered = false, className = '' }: PictureProps) {
  const hatch = usePatternId();
  const pieces = barPieces(n / cut, d / cut);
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
      data-cut={cut}
    >
      <Hatch id={hatch} />
      {paintOrder(pieces).map((s) => (
        <SliceShape key={s.index} slice={s} hatch={hatch} />
      ))}
      {cut > 1 ? <CutLines lines={barCutLines(d / cut, cut)} /> : null}
      {numbered ? pieces.map((s) => <SliceNumber key={s.index} slice={s} r={9} size={12} />) : null}
    </svg>
  );
}

/**
 * ENH-0049: the 10 x 10 chocolate bar with `h` of its 100 squares coloured, column by column
 * (a column is a tenth). Coloured squares are striped and the coloured part has a thick outline;
 * the lines between columns are a little thicker than the ones between squares.
 */
export function HundredBar({
  h,
  label,
  className = '',
}: {
  h: number;
  label: string;
  className?: string;
}) {
  const hatch = usePatternId();
  const squares = hundredSquares(h);
  return (
    <svg
      className={`fb-pic fb-hundred ${className}`.trim()}
      viewBox={`0 0 ${HUNDRED_SIZE} ${HUNDRED_SIZE}`}
      role="img"
      aria-label={label}
      focusable="false"
      data-shape="hundred"
      data-h={h}
      data-testid="fb-hundred"
    >
      <Hatch id={hatch} />
      {squares.map((s) => (
        <path
          key={s.index}
          d={s.path}
          fill={s.coloured ? `url(#${hatch})` : PLAIN}
          stroke={INK}
          strokeWidth="0.75"
          data-coloured={s.coloured ? 'true' : 'false'}
        />
      ))}
      {tenthLines().map((l, i) => (
        <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={INK} strokeWidth="1.75" />
      ))}
      <rect
        x="5"
        y="5"
        width={HUNDRED_SIZE - 10}
        height={HUNDRED_SIZE - 10}
        fill="none"
        stroke={INK}
        strokeWidth="2.5"
      />
      <path
        d={hundredOutline(h)}
        fill="none"
        stroke={INK}
        strokeWidth="5"
        strokeLinejoin="round"
        data-testid="fb-hundred-outline"
      />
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

/**
 * ENH-0048: a stacked fraction whose top or bottom may be a missing-number box ("?/8") or a
 * product ("2 × 2" over "4 × 2"). `label` is the spoken name of the whole.
 */
export function StackedText({
  top,
  bottom,
  label,
  className = '',
}: {
  top: string;
  bottom: string;
  /** Without a label it is part of a bigger image (the equation line) and has no role. */
  label?: string;
  className?: string;
}) {
  const part = (text: string, where: 'n' | 'd') => (
    <span
      className={`fb-frac__${where}${text === '?' ? ' fb-frac__blank' : ''}`}
      data-testid={text === '?' ? 'fb-blank' : undefined}
    >
      {text}
    </span>
  );
  return (
    <span
      className={`fb-frac ${className}`.trim()}
      role={label ? 'img' : undefined}
      aria-label={label}
      data-fraction={`${top}/${bottom}`}
    >
      {part(top, 'n')}
      {part(bottom, 'd')}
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
