/**
 * The flags of World trip (ENH-0050, ADR-0006): drawn from this table by `client/Flag.tsx`, never
 * from image files, so they cost a few KB, need no CSP change and look the same everywhere.
 *
 * A flag is a list of simple shapes in its own coordinate box (`w` x `h`, the real proportions,
 * roughly). Stripes, crosses and fields come from helpers; the ~18 emblems are our own simplified
 * drawings: recognisable at button size, not heraldically exact.
 *
 * `layout`, `colours` and `emblem` are what the difference sentence after a wrong answer uses
 * (`logic/flagHint.ts`): `colours` are the main colours in reading order (stripes top to bottom or
 * left to right; otherwise field first), as names from `COLOUR_NAMES` (i18n `colour.<name>`).
 */
export const COLOUR_NAMES = [
  'red',
  'darkRed',
  'white',
  'blue',
  'lightBlue',
  'green',
  'yellow',
  'black',
  'orange',
] as const;
export type ColourName = (typeof COLOUR_NAMES)[number];

/** `h`/`v`: horizontal/vertical stripes; `nordic`: off-centre cross; `cross`: centred cross. */
export type FlagLayout = 'h' | 'v' | 'nordic' | 'cross' | 'other';

/** A path; `m`: also drawn mirrored around the vertical line x = m. */
export interface PathShape {
  t: 'p';
  d: string;
  f: string;
  s?: string;
  sw?: number;
  m?: number;
}
export type FlagShape =
  | { t: 'r'; x: number; y: number; w: number; h: number; f: string }
  | { t: 'c'; x: number; y: number; r: number; f: string; s?: string; sw?: number }
  | PathShape;

export interface FlagSpec {
  w: number;
  h: number;
  layout: FlagLayout;
  colours: readonly ColourName[];
  emblem: boolean;
  shapes: readonly FlagShape[];
}

// ---- helpers ----

const W = '#ffffff';
const rect = (x: number, y: number, w: number, h: number, f: string): FlagShape => ({
  t: 'r',
  x,
  y,
  w,
  h,
  f,
});
const path = (d: string, f: string, extra: Omit<Partial<PathShape>, 't' | 'd' | 'f'> = {}) =>
  ({ t: 'p', d, f, ...extra }) satisfies PathShape;
const circle = (x: number, y: number, r: number, f: string, s?: string, sw?: number): FlagShape =>
  s ? { t: 'c', x, y, r, f, s, sw } : { t: 'c', x, y, r, f };
const r1 = (n: number) => Math.round(n * 100) / 100;

/** Equal (or weighted) stripes across the whole flag. */
function stripes(
  dir: 'h' | 'v',
  w: number,
  h: number,
  fills: readonly string[],
  weights: readonly number[] = fills.map(() => 1),
): FlagShape[] {
  const total = weights.reduce((a, b) => a + b, 0);
  const len = dir === 'h' ? h : w;
  let at = 0;
  return fills.map((f, i) => {
    const size = (len * weights[i]!) / total;
    const s = dir === 'h' ? rect(0, r1(at), w, r1(size), f) : rect(r1(at), 0, r1(size), h, f);
    at += size;
    return s;
  });
}

/** A cross of bars `bw` wide through (cx, cy). */
const cross = (w: number, h: number, cx: number, cy: number, bw: number, f: string) => [
  rect(cx - bw / 2, 0, bw, h, f),
  rect(0, cy - bw / 2, w, bw, f),
];

/**
 * A star path with `points` points, one pointing up. 5 by default; Slovenia's stars have 6
 * (BUG-0040), drawn as a hexagram (inner radius r / sqrt 3).
 */
export function star(cx: number, cy: number, r: number, points = 5): string {
  const inner = points === 6 ? r / Math.sqrt(3) : r * 0.4;
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? r : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    pts.push(`${r1(cx + rad * Math.cos(a))},${r1(cy + rad * Math.sin(a))}`);
  }
  return `M${pts.join('L')}Z`;
}

/** Moves and scales a path of absolute M/L/Q/C/Z commands (our emblem drawings) by k, then dx/dy. */
function place(d: string, k: number, dx: number, dy: number): string {
  let i = 0;
  return d.replace(/-?\d+(\.\d+)?/g, (n) => String(r1(Number(n) * k + (i++ % 2 === 0 ? dx : dy))));
}

/**
 * Half of a double-headed eagle (the left half; drawn mirrored too), in a 20 x 20 box whose middle
 * is x = 10. Used for Albania, Montenegro and Serbia, so their emblems are recognisably related.
 */
const EAGLE_HALF = [
  // head, neck and beak
  'M9.3,7 L8.2,4.2 Q7.6,2.6 6.2,2.8 L4.8,3.4 L6,3.9 L5.2,4.6 L7,4.4 L7.6,6 L8.8,7.6 Z',
  // wing with feathers
  'M9.4,7.6 L6.5,6.2 L1.5,2.6 L0.6,4.4 L2.2,5.2 L0.2,6.4 L2.4,7.2 L0.4,8.8 L3,9.4 L1.4,11.2 L4.2,11.4 L3.6,13 L7,12.4 L9.4,12.8 Z',
  // body and tail
  'M10,7 L8.8,8 L8.8,14 L7.4,17.4 L8.8,17 L9.2,18.6 L10,17.8 Z',
  // leg
  'M8.9,13 L6.6,14.6 L6.2,15.8 L7.6,15.2 L9.2,14.4 Z',
];

function eagle(cx: number, cy: number, size: number, f: string): FlagShape[] {
  const k = size / 20;
  const dx = cx - 10 * k;
  const dy = cy - 10 * k;
  return EAGLE_HALF.map((d) => path(place(d, k, dx, dy), f, { m: cx }));
}

/** A simple shield outline: flat top, round point at the bottom. */
const shield = (x: number, y: number, w: number, h: number) =>
  `M${x},${y}L${r1(x + w)},${y}L${r1(x + w)},${r1(y + h * 0.6)}Q${r1(x + w)},${r1(y + h)} ${r1(x + w / 2)},${r1(y + h)}Q${x},${r1(y + h)} ${x},${r1(y + h * 0.6)}Z`;

type Pt = readonly [number, number];

/**
 * The `shield` outline as a convex polygon, each curve in `n` straight pieces (chords lie inside
 * the curve, so whatever is clipped to the polygon stays inside the drawn shield).
 */
export function shieldPolygon(x: number, y: number, w: number, h: number, n = 12): Pt[] {
  const quad = (p0: Pt, c: Pt, p2: Pt): Pt[] =>
    Array.from({ length: n }, (_, i) => {
      const t = (i + 1) / n;
      const u = 1 - t;
      return [
        u * u * p0[0] + 2 * u * t * c[0] + t * t * p2[0],
        u * u * p0[1] + 2 * u * t * c[1] + t * t * p2[1],
      ] as const;
    });
  const side = y + h * 0.6;
  return [
    [x, y],
    [x + w, y],
    [x + w, side],
    ...quad([x + w, side], [x + w, y + h], [x + w / 2, y + h]),
    ...quad([x + w / 2, y + h], [x, y + h], [x, side]),
  ];
}

/**
 * The part of polygon `poly` inside the convex polygon `clip` (clockwise on screen), as a path
 * ('' if nothing is left). Sutherland-Hodgman, so the shapes stay plain paths: no `clipPath`,
 * no SVG ids to keep unique when 4 flags are on screen (BUG-0040).
 */
export function clipToConvex(poly: readonly Pt[], clip: readonly Pt[]): string {
  let out: Pt[] = [...poly];
  for (let i = 0; i < clip.length && out.length > 0; i++) {
    const a = clip[i]!;
    const b = clip[(i + 1) % clip.length]!;
    const inside = (p: Pt) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j]!;
      const q = input[(j + 1) % input.length]!;
      const sp = inside(p);
      const sq = inside(q);
      if (sp >= 0) out.push(p);
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq);
        out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      }
    }
  }
  const pts = out
    .map(([px, py]) => `${r1(px)},${r1(py)}`)
    .filter((pt, i, all) => pt !== all[(i + 1) % all.length]);
  return pts.length < 3 ? '' : `M${pts.join('L')}Z`;
}

/** A small three-pointed crown. */
const crown = (x: number, y: number, w: number, h: number) =>
  `M${x},${r1(y + h)}L${x},${r1(y + h * 0.3)}L${r1(x + w * 0.25)},${r1(y + h * 0.6)}L${r1(x + w / 2)},${y}L${r1(x + w * 0.75)},${r1(y + h * 0.6)}L${r1(x + w)},${r1(y + h * 0.3)}L${r1(x + w)},${r1(y + h)}Z`;

const GOLD = '#d4a017';

// ---- the 45 flags ----

const flag = (
  w: number,
  h: number,
  layout: FlagLayout,
  colours: ColourName[],
  shapes: FlagShape[],
  emblem = false,
): FlagSpec => ({ w, h, layout, colours, emblem, shapes });

const hFlag = (w: number, h: number, colours: ColourName[], fills: string[], weights?: number[]) =>
  flag(w, h, 'h', colours, stripes('h', w, h, fills, weights));
const vFlag = (w: number, h: number, colours: ColourName[], fills: string[], weights?: number[]) =>
  flag(w, h, 'v', colours, stripes('v', w, h, fills, weights));

/** Nordic cross: field, then the cross (and an inner cross), centred at x = cx. */
function nordic(
  w: number,
  h: number,
  cx: number,
  colours: ColourName[],
  field: string,
  bars: [string, number][],
): FlagSpec {
  const shapes = [rect(0, 0, w, h, field)];
  for (const [f, bw] of bars) shapes.push(...cross(w, h, cx, h / 2, bw, f));
  return flag(w, h, 'nordic', colours, shapes);
}

/** Union Jack: the red diagonals are counterchanged (offset anticlockwise), drawn as 4 strips. */
const GB_RED = '#c8102e';
const GB: FlagSpec = flag(
  60,
  30,
  'other',
  ['blue', 'white', 'red'],
  [
    rect(0, 0, 60, 30, '#012169'),
    path('M0,0L60,30M60,0L0,30', 'none', { s: W, sw: 6 }),
    path('M30,15L0,0L-0.9,1.8L29.1,16.8Z', GB_RED),
    path('M30,15L60,0L59.1,-1.8L29.1,13.2Z', GB_RED),
    path('M30,15L60,30L60.9,28.2L30.9,13.2Z', GB_RED),
    path('M30,15L0,30L0.9,31.8L30.9,16.8Z', GB_RED),
    ...cross(60, 30, 30, 15, 10, W),
    ...cross(60, 30, 30, 15, 6, GB_RED),
  ],
);

/** Greece: 9 stripes, a blue square with a white cross in the corner. */
const GR: FlagSpec = flag(
  27,
  18,
  'other',
  ['blue', 'white'],
  [
    ...stripes(
      'h',
      27,
      18,
      Array.from({ length: 9 }, (_, i) => (i % 2 === 0 ? '#0d5eaf' : W)),
    ),
    rect(0, 0, 10, 10, '#0d5eaf'),
    rect(4, 0, 2, 10, W),
    rect(0, 4, 10, 2, W),
  ],
);

/** North Macedonia: a yellow sun with 8 rays on red. */
const MK: FlagSpec = flag(
  40,
  20,
  'other',
  ['red', 'yellow'],
  [
    rect(0, 0, 40, 20, '#d20000'),
    path(
      'M20,10L0,8.4L0,11.6ZM20,10L40,8.4L40,11.6ZM20,10L18.4,0L21.6,0ZM20,10L18.4,20L21.6,20ZM20,10L0,0L3,0ZM20,10L40,0L37,0ZM20,10L0,20L3,20ZM20,10L40,20L37,20Z',
      '#ffe600',
    ),
    circle(20, 10, 4, '#d20000'),
    circle(20, 10, 3.3, '#ffe600'),
  ],
  true,
);

/** Bosnia and Herzegovina: blue, a yellow triangle and a line of white stars. */
const BA: FlagSpec = flag(
  40,
  20,
  'other',
  ['blue', 'yellow', 'white'],
  [
    rect(0, 0, 40, 20, '#002395'),
    path('M11.5,0L29,0L29,20Z', '#fecb00'),
    path(
      Array.from({ length: 9 }, (_, i) => star(r1(7.6 + i * 2.2), r1(-0.4 + i * 2.5), 1.15)).join(
        '',
      ),
      W,
    ),
  ],
  true,
);

/** Belarus: red over green, a white band with a red ornament at the flagpole. */
const BY: FlagSpec = flag(
  36,
  18,
  'h',
  ['red', 'green'],
  [
    ...stripes('h', 36, 18, ['#c8313e', '#4aa657'], [2, 1]),
    rect(0, 0, 4, 18, W),
    path(
      Array.from(
        { length: 6 },
        (_, i) =>
          `M2,${r1(0.3 + i * 3)}L3.4,${r1(1.5 + i * 3)}L2,${r1(2.7 + i * 3)}L0.6,${r1(1.5 + i * 3)}Z`,
      ).join(''),
      '#c8313e',
    ),
  ],
  true,
);

/**
 * Croatia: red-white-blue with the red and white chequered shield. BUG-0040: the 5 x 5 chequer
 * fills the shield, its bottom row running down into the round point, and every red field is
 * clipped to the shield outline (one path), then the outline is drawn on top.
 */
function croatia(): FlagSpec {
  const shapes = stripes('h', 40, 20, ['#ff0000', W, '#171796']);
  const s = 1.4;
  const x0 = 20 - 2.5 * s;
  const y0 = 6;
  const h = 8.6;
  const outline = shieldPolygon(x0, y0, 5 * s, h);
  let red = '';
  for (let row = 0; row < 5; row++)
    for (let col = 0; col < 5; col++)
      if ((row + col) % 2 === 0) {
        const [x, y] = [x0 + col * s, y0 + row * s];
        const bottom = row === 4 ? y0 + h : y + s;
        red += clipToConvex(
          [
            [x, y],
            [x + s, y],
            [x + s, bottom],
            [x, bottom],
          ],
          outline,
        );
      }
  shapes.push(path(shield(x0, y0, 5 * s, h), W));
  shapes.push(path(red, '#ff0000'));
  shapes.push(path(shield(x0, y0, 5 * s, h), 'none', { s: '#ff0000', sw: 0.3 }));
  for (let i = 0; i < 5; i++)
    shapes.push(rect(r1(x0 + i * s + 0.1), 4.6, 1.2, 1.3, i % 2 === 0 ? '#0093dd' : '#171796'));
  return flag(40, 20, 'h', ['red', 'white', 'blue'], shapes, true);
}

/** Cyprus: the copper island and two olive branches on white. */
const CY: FlagSpec = flag(
  30,
  20,
  'other',
  ['white', 'orange', 'green'],
  [
    rect(0, 0, 30, 20, W),
    path(
      'M7,10L10,8.2L13.5,8.3L16.5,7.2L19.5,6L23,4L24.2,4.3L21.2,6.6L19.8,8.4L19.6,10L16.5,11.6L13,12.2L9.6,11.8L7.8,11Z',
      '#d57800',
    ),
    path('M9,14.2Q15,18.4 21,14.2', 'none', { s: '#4e5b31', sw: 0.6 }),
    ...[10.5, 12.5, 14.5, 16.5, 18.5].map((x, i) =>
      circle(x, i === 2 ? 16.6 : i % 4 === 0 ? 15.6 : 16.3, 0.7, '#4e5b31'),
    ),
  ],
  true,
);

/** Czechia: white over red, a blue triangle from the flagpole. */
const CZ: FlagSpec = flag(
  30,
  20,
  'other',
  ['white', 'red', 'blue'],
  [...stripes('h', 30, 20, [W, '#d7141a']), path('M0,0L15,10L0,20Z', '#11457e')],
);

/** Liechtenstein: blue over red, a gold crown near the flagpole. */
const LI: FlagSpec = flag(
  25,
  15,
  'h',
  ['blue', 'red'],
  [
    ...stripes('h', 25, 15, ['#002b7f', '#ce1126']),
    path(
      'M3.6,6.4L3.1,3.6L4.6,4.6L5.1,2.9L6,4.3L6.3,2.6L6.6,4.3L7.5,2.9L8,4.6L9.5,3.6L9,6.4Z',
      '#ffd83d',
      { s: '#000000', sw: 0.15 },
    ),
    circle(6.3, 2.1, 0.5, '#ffd83d', '#000000', 0.12),
  ],
  true,
);

/** Malta: white and red, the grey George Cross in the corner. */
const MT: FlagSpec = flag(
  30,
  20,
  'v',
  ['white', 'red'],
  [
    ...stripes('v', 30, 20, [W, '#cf142b']),
    path(
      'M3.4,1.8L4.6,1.8L4.6,3.4L6.2,3.4L6.2,4.6L4.6,4.6L4.6,6.2L3.4,6.2L3.4,4.6L1.8,4.6L1.8,3.4L3.4,3.4Z',
      '#c0c0c0',
      {
        s: '#cf142b',
        sw: 0.3,
      },
    ),
  ],
  true,
);

/**
 * Moldova: blue-yellow-red with the brown eagle (BUG-0040): spread wings with feather tips, a
 * fanned tail, the head turned to the pole side with a gold cross in its beak, and the red and
 * blue shield (yellow aurochs head) on its chest. Wings, body and tail are drawn mirrored.
 */
const MD_BROWN = '#b07e55';
const MD_LINE = { s: '#5c3a1e', sw: 0.18 } as const;
const MD: FlagSpec = flag(
  40,
  20,
  'v',
  ['blue', 'yellow', 'red'],
  [
    ...stripes('v', 40, 20, ['#0046ae', '#ffd200', '#cc092f']),
    // left wing, raised, with four feather tips (mirrored: right wing)
    path(
      'M18.8,6.6L17,5.4L14.4,2.8L13.6,5L14.9,5.5L13.7,7.2L15.2,7.5L14.3,9.2L15.9,9.3L15.5,11.1L17.4,10.5L18.8,10.6Z',
      MD_BROWN,
      { ...MD_LINE, m: 20 },
    ),
    // fanned tail and talons
    path('M20,13L18.8,13.1L17.9,15.8L18.9,15.4L19.3,16.4L20,15.8Z', MD_BROWN, {
      ...MD_LINE,
      m: 20,
    }),
    path('M18.8,12.2L17.4,13.4L17.7,14L18.9,13.2Z', MD_BROWN, { ...MD_LINE, m: 20 }),
    // body
    path('M20,6L18.6,6.5L18.1,9.2L18.6,12.6L20,13.6Z', MD_BROWN, { m: 20 }),
    // neck and head, beak and the cross it holds (not mirrored: the head looks to the pole)
    path('M19.1,6.8L19.2,5Q19.5,3.5 20.6,3.5Q21.5,3.7 21.3,5L20.9,6.8Z', MD_BROWN, MD_LINE),
    path('M19.4,4.1L18.3,4.2Q17.9,4.5 18.3,4.9L18.5,4.6L19.4,4.9Z', '#e8a33d', MD_LINE),
    path(
      'M17.75,1.8L18.25,1.8L18.25,2.7L18.9,2.7L18.9,3.2L18.25,3.2L18.25,5.8L17.75,5.8L17.75,3.2L17.1,3.2L17.1,2.7L17.75,2.7Z',
      '#ffd200',
      { s: '#5c3a1e', sw: 0.12 },
    ),
    circle(20.1, 4.3, 0.22, '#2b1a0e'),
    // the shield on its chest: red over blue, the aurochs head as a yellow disc
    path(shield(18.4, 7.8, 3.2, 4.6), '#cc092f', { s: '#5c3a1e', sw: 0.15 }),
    path('M18.4,10.1L21.6,10.1L21.6,10.56Q21.6,12.4 20,12.4Q18.4,12.4 18.4,10.56Z', '#0046ae'),
    circle(20, 9.6, 0.7, '#ffd200'),
  ],
  true,
);

/** Montenegro: red with a gold border and a gold double-headed eagle. */
const ME: FlagSpec = flag(
  40,
  20,
  'other',
  ['red', 'yellow'],
  [
    rect(0, 0, 40, 20, '#d3ae3b'),
    rect(1, 1, 38, 18, '#c40308'),
    ...eagle(20, 10.4, 14, '#d3ae3b'),
    path(crown(18, 2.6, 4, 2), '#d3ae3b'),
  ],
  true,
);

/** Albania: a black double-headed eagle on red. */
const AL: FlagSpec = flag(
  35,
  25,
  'other',
  ['red', 'black'],
  [rect(0, 0, 35, 25, '#e41e20'), ...eagle(17.5, 12.5, 20, '#000000')],
  true,
);

/** Serbia: red-blue-white with the red shield and white eagle, under a crown, near the pole. */
const RS: FlagSpec = flag(
  30,
  20,
  'h',
  ['red', 'blue', 'white'],
  [
    ...stripes('h', 30, 20, ['#c6363c', '#0c4076', W]),
    path(shield(7.4, 4.6, 7.2, 10.4), '#c6363c', { s: GOLD, sw: 0.4 }),
    ...eagle(11, 9.4, 6.6, W),
    path(crown(9, 2.4, 4, 2.2), GOLD),
  ],
  true,
);

/** Slovakia: white-blue-red with the red shield, white double cross on blue hills. */
const SK: FlagSpec = flag(
  30,
  20,
  'h',
  ['white', 'blue', 'red'],
  [
    ...stripes('h', 30, 20, [W, '#0b4ea2', '#ee1c25']),
    path(shield(5.6, 4, 7.6, 11.6), '#ee1c25', { s: W, sw: 0.5 }),
    path(
      'M9,5.6L9.8,5.6L9.8,7L11.6,7L11.6,7.8L9.8,7.8L9.8,9L12.2,9L12.2,9.8L9.8,9.8L9.8,12.4L9,12.4L9,9.8L6.6,9.8L6.6,9L9,9L9,7.8L7.2,7.8L7.2,7L9,7Z',
      W,
    ),
    path(
      'M6.2,13.2Q7.3,11.4 8.3,12.6Q9.4,10.9 10.5,12.6Q11.5,11.4 12.6,13.2Q11.4,15.3 9.4,15.4Q7.4,15.3 6.2,13.2Z',
      '#0b4ea2',
    ),
  ],
  true,
);

/** Slovenia: white-blue-red with the small blue shield: white Triglav and three yellow stars. */
const SI: FlagSpec = flag(
  40,
  20,
  'h',
  ['white', 'blue', 'red'],
  [
    ...stripes('h', 40, 20, [W, '#005da4', '#ed1c24']),
    path(shield(8.2, 3.4, 5, 6.2), '#005da4', { s: '#ed1c24', sw: 0.35 }),
    path('M8.4,7.4L9.6,5.9L10.2,6.6L10.7,5L11.2,6.6L11.8,5.9L13,7.4L13,8L8.4,8Z', W),
    path(star(9.6, 4.3, 0.45, 6) + star(11.8, 4.3, 0.45, 6) + star(10.7, 4.8, 0.45, 6), '#ffdd00'),
  ],
  true,
);

/** Spain: red-yellow-red (1:2:1), the shield with crown and two pillars near the pole. */
const ES: FlagSpec = flag(
  30,
  20,
  'h',
  ['red', 'yellow', 'red'],
  [
    ...stripes('h', 30, 20, ['#aa151b', '#f1bf00', '#aa151b'], [1, 2, 1]),
    rect(5.6, 7.2, 1.1, 5.4, '#e8e8e8'),
    rect(13.3, 7.2, 1.1, 5.4, '#e8e8e8'),
    rect(5.3, 9, 1.7, 0.7, '#aa151b'),
    rect(13, 9, 1.7, 0.7, '#aa151b'),
    path(shield(7.4, 7.4, 5.2, 6), '#aa151b', { s: '#7a5c00', sw: 0.2 }),
    rect(10, 7.4, 2.6, 3, W),
    rect(10.5, 7.4, 0.5, 3, '#f1bf00'),
    rect(11.5, 7.4, 0.5, 3, '#f1bf00'),
    path(crown(8.2, 5.4, 3.6, 1.8), '#f1bf00', { s: '#7a5c00', sw: 0.15 }),
  ],
  true,
);

/** Portugal: green and red (2:3), the yellow sphere and the shield on the line. */
const PT: FlagSpec = flag(
  30,
  20,
  'v',
  ['green', 'red'],
  [
    ...stripes('v', 30, 20, ['#046a38', '#da291c'], [2, 3]),
    circle(12, 10, 4, 'none', '#ffe900', 0.8),
    path('M8,10L16,10M12,6L12,14', 'none', { s: '#ffe900', sw: 0.4 }),
    path(shield(10, 7.6, 4, 4.8), '#da291c'),
    path(shield(10.6, 8.2, 2.8, 3.6), W),
    path(
      'M11.65,8.5h0.7v0.8h-0.7zM11.65,9.6h0.7v0.8h-0.7zM11.65,10.7h0.7v0.8h-0.7zM10.9,9.6h0.6v0.8h-0.6zM12.5,9.6h0.6v0.8h-0.6z',
      '#002395',
    ),
  ],
  true,
);

/** Andorra: blue-yellow-red (8:9:8) with the shield in the middle. */
const AD: FlagSpec = flag(
  50,
  35,
  'v',
  ['blue', 'yellow', 'red'],
  [
    ...stripes('v', 50, 35, ['#10069f', '#fedf00', '#d50032'], [8, 9, 8]),
    path(shield(20.5, 12, 9, 11), '#fedf00', { s: '#b07e00', sw: 0.5 }),
    path('M25,12L25,23M20.5,17.5L29.5,17.5', 'none', { s: '#b07e00', sw: 0.4 }),
    path('M22.2,16.5L22.2,14.6L22.9,13.2L23.6,14.6L23.6,16.5Z', '#d50032'),
    path('M25.9,12.4h0.8v4.8h-0.8zM27.5,12.4h0.8v4.8h-0.8z', '#d50032'),
    path('M21.4,17.9h0.7v3h-0.7zM22.8,17.9h0.7v4.2h-0.7zM24.1,17.9h0.6v4.4h-0.6z', '#d50032'),
    path('M25.6,18.6h3v1.2h-3zM25.8,20.6h2.6v1.2h-2.6z', '#d50032'),
  ],
  true,
);

/** San Marino: white over light blue, the shield with three towers, crown and wreath. */
const SM: FlagSpec = flag(
  24,
  18,
  'h',
  ['white', 'lightBlue'],
  [
    ...stripes('h', 24, 18, [W, '#5eb6e4']),
    path('M8,7.5Q7.4,13.4 12,15.2Q16.6,13.4 16,7.5', 'none', { s: '#4e8f2e', sw: 0.7 }),
    path(shield(9.4, 6.4, 5.2, 7), '#5eb6e4', { s: GOLD, sw: 0.35 }),
    path('M9.6,11.6Q12,9.4 14.4,11.6L14.4,12.4L9.6,12.4Z', '#4e8f2e'),
    path('M10.1,9h0.8v2.6h-0.8zM11.6,8.2h0.8v2.8h-0.8zM13.1,9h0.8v2.6h-0.8z', W),
    path(crown(10.2, 4.4, 3.6, 1.8), GOLD),
  ],
  true,
);

/** Vatican: yellow and white, the crossed keys (gold and silver) under the tiara. */
const VA: FlagSpec = flag(
  20,
  20,
  'v',
  ['yellow', 'white'],
  [
    ...stripes('v', 20, 20, ['#ffe000', W]),
    path('M11.6,15.6L18.2,8.6', 'none', { s: '#d4a017', sw: 0.7 }),
    path('M18.4,15.6L11.8,8.6', 'none', { s: '#a0a0a0', sw: 0.7 }),
    // Each key is one colour: the gold one's ring at the bottom left, the silver one's at the right.
    circle(11.6, 15.6, 0.9, 'none', '#d4a017', 0.5),
    circle(18.4, 15.6, 0.9, 'none', '#a0a0a0', 0.5),
    path('M13.4,8.6Q13.4,4 15,3.6Q16.6,4 16.6,8.6Z', W, { s: '#d4a017', sw: 0.35 }),
    path('M13.5,5.6L16.5,5.6M13.4,7.2L16.6,7.2', 'none', { s: '#d4a017', sw: 0.35 }),
  ],
  true,
);

export const FLAGS: Readonly<Record<string, FlagSpec>> = {
  AL,
  AD,
  AT: hFlag(30, 20, ['red', 'white', 'red'], ['#c8102e', W, '#c8102e']),
  BY,
  BE: vFlag(30, 26, ['black', 'yellow', 'red'], ['#000000', '#fae042', '#ed2939']),
  BA,
  BG: hFlag(25, 15, ['white', 'green', 'red'], [W, '#00966e', '#d62612']),
  HR: croatia(),
  CY,
  CZ,
  DK: nordic(37, 28, 14, ['red', 'white'], '#c8102e', [[W, 4]]),
  EE: hFlag(33, 21, ['blue', 'black', 'white'], ['#0072ce', '#000000', W]),
  FI: nordic(18, 11, 6.5, ['white', 'blue'], W, [['#002f6c', 3]]),
  FR: vFlag(30, 20, ['blue', 'white', 'red'], ['#0055a4', W, '#ef4135']),
  DE: hFlag(25, 15, ['black', 'red', 'yellow'], ['#000000', '#dd0000', '#ffce00']),
  GR,
  HU: hFlag(30, 15, ['red', 'white', 'green'], ['#ce2939', W, '#477050']),
  IS: nordic(25, 18, 9, ['blue', 'white', 'red'], '#02529c', [
    [W, 4],
    ['#dc1e35', 2],
  ]),
  IE: vFlag(30, 15, ['green', 'white', 'orange'], ['#169b62', W, '#ff883e']),
  IT: vFlag(30, 20, ['green', 'white', 'red'], ['#009246', W, '#ce2b37']),
  LV: hFlag(20, 10, ['darkRed', 'white', 'darkRed'], ['#9e3039', W, '#9e3039'], [2, 1, 2]),
  LI,
  LT: hFlag(25, 15, ['yellow', 'green', 'red'], ['#fdb913', '#006a44', '#c1272d']),
  LU: hFlag(25, 15, ['red', 'white', 'lightBlue'], ['#ea141d', W, '#51adda']),
  MT,
  MD,
  MC: hFlag(25, 20, ['red', 'white'], ['#ce1126', W]),
  ME,
  NL: hFlag(30, 20, ['red', 'white', 'blue'], ['#ae1c28', W, '#21468b']),
  MK,
  NO: nordic(22, 16, 8, ['red', 'white', 'blue'], '#ba0c2f', [
    [W, 4],
    ['#00205b', 2],
  ]),
  PL: hFlag(16, 10, ['white', 'red'], [W, '#dc143c']),
  PT,
  RO: vFlag(30, 20, ['blue', 'yellow', 'red'], ['#002b7f', '#fcd116', '#ce1126']),
  RU: hFlag(30, 20, ['white', 'blue', 'red'], [W, '#0039a6', '#d52b1e']),
  SM,
  RS,
  SK,
  SI,
  ES,
  SE: nordic(16, 10, 6, ['blue', 'yellow'], '#006aa7', [['#fecc02', 2]]),
  CH: flag(
    32,
    32,
    'cross',
    ['red', 'white'],
    [rect(0, 0, 32, 32, '#da291c'), rect(13, 6, 6, 20, W), rect(6, 13, 20, 6, W)],
  ),
  UA: hFlag(30, 20, ['blue', 'yellow'], ['#0057b7', '#ffd700']),
  GB,
  VA,
};

/** The flag of `code`, or undefined. */
export const flagOf = (code: string): FlagSpec | undefined => FLAGS[code];
