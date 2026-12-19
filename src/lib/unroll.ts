/**
 * The volume unrolls from home (docs/adr/0033): the middle handscroll in the open box, or a tag in the index.
 * The volume straightens as a band, then opens into the whole view. The hasso and tail roller follow its edges.
 * From the box the band is the roll itself, in the box's own picture of it; the paper opens from behind the roll, which becomes the tail.
 * DetailView plays the keyframes with the Web Animations API (clip-path, transform and opacity only, ADR 0008).
 */

export type Point = [number, number];
/** Four corners in client px, in the order top-left, top-right, bottom-right, bottom-left of the volume they become. */
export type Quad = [Point, Point, Point, Point];
/** picture: the thing that lies there, level, centred on the quad's centre; its style size is its size on screen. */
export interface UnrollOrigin { quad: Quad; picture?: HTMLCanvasElement }
export interface Box { left: number; top: number; width: number; height: number }

/** The whole unroll (ms). Longer than a plain fade: the eye follows a roll across the screen. */
export const UNROLL_MS = 780;
/** Fraction of UNROLL_MS at which the origin has leveled. */
const LEVEL_AT = .38;
/** Unitless cubic Bézier controls for the origin-to-band phase, from offset 0 to LEVEL_AT. */
const LEVEL_EASE = 'cubic-bezier(.35,0,.45,1)';
/** Unitless cubic Bézier controls for the band-to-view phase, from LEVEL_AT to the end: a slow start, so the band is seen to open. */
const OPEN_EASE = 'cubic-bezier(.5,0,.2,1)';
/** Fraction of the origin-to-view width difference covered by LEVEL_AT, so rectangular tags also move. */
const LEVEL_WIDTH_SHARE = .5;
/** Fraction of the way from the origin's centre to the view's centre the band travels while it levels: the roll leaves the box. */
const LEVEL_LIFT_SHARE = .6;
/** The most a roll grows while it comes up out of the box: past this its picture blurs and it turns into a log on a wide view. */
const ROLL_GROWTH_MAX = 1.6;
/** Fractions of UNROLL_MS between which the roll's picture gives way to the tail roller, before the stretch to the view's width shows. */
const ROLL_FADE = [.54, .68];
/** Fraction of UNROLL_MS at which the words begin to fade in, after the band has leveled at LEVEL_AT. */
const WORDS_FROM = .5;
export const VOLUME_FADE_MS = 220;

/** A rectangle as a quad (a pressed tag, a button). */
export const rectQuad = (r: { left: number; top: number; right: number; bottom: number }): Quad =>
  [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]];

/**
 * A roll seen from above as a quad: the axis from its left end to its right end and the half width across it. The side of the
 * outline nearer the top of the screen becomes the volume's top edge, the end further left its left edge.
 */
export function rollQuad(axis: [Point, Point], halfWidth: number): Quad {
  let [a, b] = axis;
  if (b[0] < a[0]) [a, b] = [b, a];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  // The unit normal across the axis that points up the screen (negative y).
  let nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
  if (ny > 0) { nx = -nx; ny = -ny; }
  const off = (p: Point, s: number): Point => [p[0] + nx * halfWidth * s, p[1] + ny * halfWidth * s];
  return [off(a, 1), off(b, 1), off(b, -1), off(a, -1)];
}

/** The quad as a clip-path polygon in the volume's own px (box is the volume's client rect). */
function clipPolygon(q: Quad, box: Box): string {
  return `polygon(${q.map(([x, y]) => `${round(x - box.left)}px ${round(y - box.top)}px`).join(', ')})`;
}

/** The whole volume as the same four-point polygon, so the browser interpolates corner by corner. */
const fullQuad = (box: Box): Quad =>
  rectQuad({ left: box.left, top: box.top, right: box.left + box.width, bottom: box.top + box.height });

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** The quad's long middle line: paper still wound up inside the roll. */
const wound = ([a, b, c, d]: Quad): Quad => {
  const left: Point = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], right: Point = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
  return [left, right, right, left];
};

/** The straightened roll keeps the origin's thickness. It is lifted from the thing that opened it toward the middle of the view. */
function levelBand(q: Quad, box: Box, growthMax = Infinity): Quad {
  const width = distance(q[0], q[1]);
  const halfWidth = Math.min(width + (box.width - width) * LEVEL_WIDTH_SHARE, width * growthMax) / 2;
  const halfHeight = distance(q[0], q[3]) / 2;
  const lift = (from: number, to: number) => from + (to - from) * LEVEL_LIFT_SHARE;
  const x = lift((q[0][0] + q[2][0]) / 2, box.left + box.width / 2), y = lift((q[0][1] + q[2][1]) / 2, box.top + box.height / 2);
  return rectQuad({ left: x - halfWidth, top: y - halfHeight, right: x + halfWidth, bottom: y + halfHeight });
}

/**
 * A fitting lies along a long edge of the quad: the hasso at the top and the roller at the bottom.
 * Transform its rest box about its centre: move, turn to the edge's angle, stretch to the edge's length.
 */
function edgePose(q: Quad, edge: 'top' | 'bottom', rest: Box): string {
  const [p, r] = edge === 'top' ? [q[0], q[1]] : [q[3], q[2]];
  const cx = (p[0] + r[0]) / 2, cy = (p[1] + r[1]) / 2;
  const dx = cx - (rest.left + rest.width / 2), dy = cy - (rest.top + rest.height / 2);
  const angle = Math.atan2(r[1] - p[1], r[0] - p[0]) * 180 / Math.PI;
  const scale = distance(p, r) / Math.max(1, rest.width);
  return `translate(${round(dx)}px, ${round(dy)}px) rotate(${round(angle)}deg) scaleX(${round(scale, 3)})`;
}

const round = (v: number, places = 1) => Number(v.toFixed(places));

/** The roll's picture: from where it lay, growing evenly as it levels, then down the paper's lower edge to the tail roller's place and size. */
function rollFrames(origin: Quad, level: Quad, picture: HTMLCanvasElement, view: Box, tail: Box): Keyframe[] {
  const size = [parseFloat(picture.style.width), parseFloat(picture.style.height)];
  const width = distance(origin[0], origin[1]), growth = distance(level[0], level[1]) / width;
  const pose = (cx: number, cy: number, angle: number, sx: number, sy: number) =>
    `translate(${round(cx - view.left - size[0] / 2)}px, ${round(cy - view.top - size[1] / 2)}px) rotate(${round(angle, 2)}deg) scale(${round(sx, 3)}, ${round(sy, 3)})`;
  const centre = (q: Quad): Point => [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2];
  const angle = Math.atan2(origin[1][1] - origin[0][1], origin[1][0] - origin[0][0]) * 180 / Math.PI;
  return [
    { offset: 0, easing: LEVEL_EASE, transform: pose(...centre(origin), angle, 1, 1) },
    { offset: LEVEL_AT, easing: OPEN_EASE, transform: pose(...centre(level), 0, growth, growth) },
    { offset: ROLL_FADE[0], opacity: 1 },
    { offset: ROLL_FADE[1], opacity: 0 },
    { offset: 1, opacity: 0, transform: pose(tail.left + tail.width / 2, tail.top + tail.height / 2, 0, tail.width / width, tail.height / size[1]) },
  ];
}

export function unrollKeyframes({ quad: origin, picture }: UnrollOrigin, view: Box, head: Box, tail: Box) {
  const level = levelBand(origin, view, picture ? ROLL_GROWTH_MAX : undefined);
  const stages = [
    { quad: picture ? wound(origin) : origin, offset: 0, easing: LEVEL_EASE },
    { quad: picture ? wound(level) : level, offset: LEVEL_AT, easing: OPEN_EASE },
    { quad: fullQuad(view), offset: 1, easing: 'linear' },
  ];
  const poses = (rest: Box, edge: 'top' | 'bottom') => stages.map(({ quad, offset, easing }) =>
    ({ offset, easing, transform: offset === 1 ? 'none' : edgePose(quad, edge, rest) }));
  return {
    clip: stages.map(({ quad, offset, easing }) => ({ offset, easing, clipPath: clipPolygon(quad, view) })),
    head: poses(head, 'top'),
    tail: poses(tail, 'bottom'),
    roll: picture ? rollFrames(origin, level, picture, view, tail) : [],
    words: [{ opacity: 0, offset: 0 }, { opacity: 0, offset: WORDS_FROM, easing: 'ease-out' }, { opacity: 1, offset: 1 }],
  };
}

// Home leaves the place the next volume opens from; the volume takes it once, when it mounts.
let pending: UnrollOrigin | null = null;
/** Leave the place the next volume unrolls from (null: it has none and fades in). */
export function setUnrollOrigin(origin: UnrollOrigin | null) { pending = origin; }
/** Take (and clear) the place the volume unrolls from. */
export function takeUnrollOrigin(): UnrollOrigin | null { const origin = pending; pending = null; return origin; }
