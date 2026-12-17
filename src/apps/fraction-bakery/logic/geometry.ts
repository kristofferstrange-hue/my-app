/**
 * Pizza and bar geometry for Fraction bakery (ENH-0044). Pure: the SVG components draw what
 * these return, so the tests can check that the d slices are equal and n of them are coloured.
 *
 * The first n slices are the coloured ones: clockwise from 12 o'clock on a pizza, left to right
 * on a bar, so the kid can count them in order (1, 2, 3 ...).
 */

/** Pizza viewBox is 0 0 PIZZA_SIZE PIZZA_SIZE. */
export const PIZZA_SIZE = 200;
export const PIZZA_R = 92;
/** Where the slice numbers sit, as a part of the radius. */
export const PIZZA_LABEL_AT = 0.68;

/** Bar viewBox is 0 0 BAR_WIDTH BAR_HEIGHT. */
export const BAR_WIDTH = 240;
export const BAR_HEIGHT = 60;
const BAR_PAD = 4;

export interface Slice {
  /** 0-based. */
  index: number;
  coloured: boolean;
  /** SVG path (pizza) or rect (bar). */
  path: string;
  /** Where its number goes. */
  label: { x: number; y: number };
}

export interface PizzaSlice extends Slice {
  /** Degrees clockwise from 12 o'clock. */
  from: number;
  to: number;
}

export interface BarPiece extends Slice {
  x: number;
  y: number;
  width: number;
  height: number;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** The point at `deg` degrees clockwise from 12 o'clock on a circle of radius `r`. */
function at(deg: number, r: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  const c = PIZZA_SIZE / 2;
  return { x: round(c + r * Math.sin(rad)), y: round(c - r * Math.cos(rad)) };
}

/** `d` equal wedges; the first `n` coloured. */
export function pizzaSlices(n: number, d: number): PizzaSlice[] {
  const step = 360 / d;
  const c = PIZZA_SIZE / 2;
  return Array.from({ length: d }, (_, i) => {
    const from = i * step;
    const to = from + step;
    const a = at(from, PIZZA_R);
    const b = at(to, PIZZA_R);
    const large = step > 180 ? 1 : 0;
    return {
      index: i,
      coloured: i < n,
      from: round(from),
      to: round(to),
      path: `M${c} ${c}L${a.x} ${a.y}A${PIZZA_R} ${PIZZA_R} 0 ${large} 1 ${b.x} ${b.y}Z`,
      label: at(from + step / 2, PIZZA_R * PIZZA_LABEL_AT),
    };
  });
}

/** `d` equal pieces side by side; the first `n` coloured. */
export function barPieces(n: number, d: number, height = BAR_HEIGHT): BarPiece[] {
  const width = (BAR_WIDTH - 2 * BAR_PAD) / d;
  const h = height - 2 * BAR_PAD;
  return Array.from({ length: d }, (_, i) => {
    const x = round(BAR_PAD + i * width);
    return {
      index: i,
      coloured: i < n,
      x,
      y: BAR_PAD,
      width: round(width),
      height: h,
      path: `M${x} ${BAR_PAD}h${round(width)}v${h}h${round(-width)}Z`,
      label: { x: round(x + width / 2), y: round(BAR_PAD + h / 2) },
    };
  });
}

/** A straight line (the thin cut lines of ENH-0048). */
export interface CutLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * The new lines when every one of `d` pizza slices is cut into `k` (ENH-0048): from the centre
 * to the rim at every step of 360 / (d * k) degrees that is not already a slice edge.
 */
export function pizzaCutLines(d: number, k: number): CutLine[] {
  const c = PIZZA_SIZE / 2;
  const step = 360 / (d * k);
  return Array.from({ length: d * k }, (_, i) => i)
    .filter((i) => i % k !== 0)
    .map((i) => {
      const p = at(i * step, PIZZA_R);
      return { x1: c, y1: c, x2: p.x, y2: p.y };
    });
}

/** The new lines when every one of `d` bar pieces is cut into `k`: upright, inside the bar. */
export function barCutLines(d: number, k: number, height = BAR_HEIGHT): CutLine[] {
  const width = (BAR_WIDTH - 2 * BAR_PAD) / (d * k);
  return Array.from({ length: d * k }, (_, i) => i)
    .filter((i) => i % k !== 0)
    .map((i) => {
      const x = round(BAR_PAD + i * width);
      return { x1: x, y1: BAR_PAD, x2: x, y2: height - BAR_PAD };
    });
}

/** ENH-0049: the 100-square chocolate bar, viewBox 0 0 HUNDRED_SIZE HUNDRED_SIZE. */
export const HUNDRED_SIZE = 210;
const HUNDRED_PAD = 5;
/** One square of the 10 x 10 bar. */
export const SQUARE = (HUNDRED_SIZE - 2 * HUNDRED_PAD) / 10;

export interface Square extends Slice {
  /** 0-based column (a tenth) and row. */
  column: number;
  row: number;
}

/**
 * ENH-0049: 100 equal squares, 10 columns of 10. The first `h` are coloured column by column
 * from the left and top to bottom, so every whole column is a tenth (0.4 = 4 columns = 40
 * squares) and a part column shows the hundredths (0.75 = 7 columns and 5 squares).
 */
export function hundredSquares(h: number): Square[] {
  return Array.from({ length: 100 }, (_, i) => {
    const column = Math.floor(i / 10);
    const row = i % 10;
    const x = round(HUNDRED_PAD + column * SQUARE);
    const y = round(HUNDRED_PAD + row * SQUARE);
    return {
      index: i,
      coloured: i < h,
      column,
      row,
      path: `M${x} ${y}h${SQUARE}v${SQUARE}h${-SQUARE}Z`,
      label: { x: round(x + SQUARE / 2), y: round(y + SQUARE / 2) },
    };
  });
}

/** ENH-0049: the 9 lines between the columns (tenths), drawn a little thicker. */
export function tenthLines(): CutLine[] {
  return Array.from({ length: 9 }, (_, i) => {
    const x = round(HUNDRED_PAD + (i + 1) * SQUARE);
    return { x1: x, y1: HUNDRED_PAD, x2: x, y2: HUNDRED_SIZE - HUNDRED_PAD };
  });
}

/**
 * ENH-0049: the outline around the first `h` squares (whole columns, then the top `h % 10` of the
 * next column), drawn thick so the coloured part does not rely on colour alone.
 */
export function hundredOutline(h: number): string {
  const p = HUNDRED_PAD;
  const end = HUNDRED_SIZE - HUNDRED_PAD;
  const full = Math.floor(h / 10);
  const rest = h % 10;
  const x = (c: number) => round(p + c * SQUARE);
  if (rest === 0) return `M${p} ${p}H${x(full)}V${end}H${p}Z`;
  const y = round(p + rest * SQUARE);
  return `M${p} ${p}H${x(full + 1)}V${y}H${x(full)}V${end}H${p}Z`;
}
