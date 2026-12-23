/**
 * The volume unrolls from home (docs/adr/0033): the middle handscroll in the open box, or a tag in the index.
 * What was opened rises to the top of the view and widens to it, then the paper is let down from there as a hanging scroll is
 * (docs/adr/0042): the words are uncovered line by line, never cut at the sides. The hasso and tail roller follow the edges.
 * From the box it is the roll itself, in the box's own picture of it, that rises; it becomes the tail roller and goes down with the paper.
 * DetailView plays the keyframes with the Web Animations API (clip-path, transform and opacity only, ADR 0008).
 */

export type Point = [number, number];
/** Four corners in client px, in the order top-left, top-right, bottom-right, bottom-left of the volume they become. */
export type Quad = [Point, Point, Point, Point];
/** picture: the thing that lies there, level, centred on the quad's centre; its style size is its size on screen. */
export interface UnrollOrigin { quad: Quad; picture?: HTMLCanvasElement }
export interface Box { left: number; top: number; width: number; height: number }

/** The whole unroll (ms). Longer than a plain fade: the eye follows a roll across the screen. */
const MOVE_MS = 1150;
/** The volume's first paint takes about this long (ms). The roll lies still in the box meanwhile, or its way up would be skipped. */
const FIRST_PAINT_MS = 120;
export const UNROLL_MS = FIRST_PAINT_MS + MOVE_MS;
/** Frames timed over MOVE_MS, after a still FIRST_PAINT_MS. */
const afterFirstPaint = <T extends Keyframe>(frames: T[]): T[] => frames.length
  ? [{ ...frames[0], offset: 0 }, ...frames.map(frame => ({ ...frame, offset: (FIRST_PAINT_MS + (frame.offset ?? 0) * MOVE_MS) / UNROLL_MS }))]
  : [];
/** Fractions of MOVE_MS at which the origin has risen, level, to the top of the view, and at which it has widened to it there. */
const LEVEL_AT = .32, WIDE_AT = .46;
/** Fraction of MOVE_MS at which the paper is down: the tail roller rests, and the switch bar under it is uncovered in what is left. */
const DOWN_AT = .94;
/** Unitless cubic Bézier controls for the way up, from offset 0 to LEVEL_AT. */
const LEVEL_EASE = 'cubic-bezier(.4,0,.4,1)';
/** Unitless cubic Bézier controls for the paper coming down, from WIDE_AT to DOWN_AT: near an even pace, let down by hand and not dropped. */
const OPEN_EASE = 'cubic-bezier(.35,.1,.5,1)';
/** The most a roll grows on its way up: past this its picture blurs. The tail roller, which is drawn sharp, takes over the widening. */
const ROLL_GROWTH_MAX = 1.6;
/** Fractions of MOVE_MS between which the roll's picture gives way to the tail roller lying in the same place. */
const ROLL_FADE = [.27, LEVEL_AT];
/** Fractions of MOVE_MS between which the words fade in: there by the time the paper that carries them comes down. */
const WORDS_FADE = [.4, .58];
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

/** A band along the top of the view, `width` wide about its middle. */
function topBand(box: Box, width: number, height: number): Quad {
  const left = box.left + (box.width - width) / 2;
  return rectQuad({ left, top: box.top, right: left + width, bottom: box.top + height });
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
  // Never past its own width: a layer animated above 1 is painted at that odd scale, with GPU pipelines nothing has warmed up
  // (0.2 s at the first opening after a browser start, 2026-12-23).
  const scale = Math.min(1, distance(p, r) / Math.max(1, rest.width));
  return `translate(${round(dx)}px, ${round(dy)}px) rotate(${round(angle)}deg) scaleX(${round(scale, 3)})`;
}

const round = (v: number, places = 1) => Number(v.toFixed(places));

/** The roll's picture: from where it lay to the top of the view, turning level and growing evenly; there it gives way to the tail roller. */
function rollFrames(origin: Quad, level: Quad, picture: HTMLCanvasElement, view: Box): Keyframe[] {
  const size = [parseFloat(picture.style.width), parseFloat(picture.style.height)];
  const growth = distance(level[0], level[1]) / distance(origin[0], origin[1]);
  const pose = (cx: number, cy: number, angle: number, sx: number, sy: number) =>
    `translate(${round(cx - view.left - size[0] / 2)}px, ${round(cy - view.top - size[1] / 2)}px) rotate(${round(angle, 2)}deg) scale(${round(sx, 3)}, ${round(sy, 3)})`;
  const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const lying = middle(origin[0], origin[2]), up = pose(...middle(level[3], level[2]), 0, growth, growth); // on the lower edge, where the tail roller lies
  const angle = Math.atan2(origin[1][1] - origin[0][1], origin[1][0] - origin[0][0]) * 180 / Math.PI;
  return [
    { offset: 0, easing: LEVEL_EASE, transform: pose(...lying, angle, 1, 1) },
    { offset: ROLL_FADE[0], opacity: 1 },
    { offset: ROLL_FADE[1], opacity: 0 },
    { offset: LEVEL_AT, opacity: 0, transform: up },
    { offset: 1, opacity: 0, transform: up },
  ];
}

export function unrollKeyframes({ quad: origin, picture }: UnrollOrigin, view: Box, head: Box, tail: Box) {
  const width = distance(origin[0], origin[1]), thick = distance(origin[0], origin[3]);
  const levelWidth = picture ? Math.min(width * ROLL_GROWTH_MAX, view.width) : width;
  const level = topBand(view, levelWidth, thick), wide = topBand(view, view.width, thick);
  // The tail roller lies along the paper's lower edge: the clip leaves it whole, and shows nothing under it.
  const under = tail.height / 2, clipHeight = thick + under, length = tail.top + under - view.top;
  const stages = [
    { quad: picture ? wound(origin) : origin, offset: 0, easing: LEVEL_EASE },
    { quad: level, clip: topBand(view, levelWidth, clipHeight), offset: LEVEL_AT, easing: 'ease-in-out' },
    { quad: wide, clip: topBand(view, view.width, clipHeight), offset: WIDE_AT, easing: OPEN_EASE },
    { quad: topBand(view, view.width, length), clip: topBand(view, view.width, length + under), offset: DOWN_AT, easing: 'linear' },
    { quad: fullQuad(view), offset: 1, easing: 'linear' },
  ];
  const poses = (rest: Box, edge: 'top' | 'bottom') => stages.map(({ quad, offset, easing }) =>
    ({ offset, easing, transform: offset >= DOWN_AT ? 'none' : edgePose(quad, edge, rest) }));
  return {
    clip: afterFirstPaint(stages.map(({ quad, clip = quad, offset, easing }) => ({ offset, easing, clipPath: clipPolygon(clip, view) }))),
    head: afterFirstPaint(poses(head, 'top')),
    tail: afterFirstPaint(poses(tail, 'bottom')),
    roll: afterFirstPaint(picture ? rollFrames(origin, level, picture, view) : []),
    words: afterFirstPaint([{ opacity: 0, offset: 0 }, { opacity: 0, offset: WORDS_FADE[0] }, { opacity: 1, offset: WORDS_FADE[1] }, { opacity: 1, offset: 1 }]),
  };
}

// Home leaves the place the next volume opens from; the volume takes it once, when it mounts.
let pending: UnrollOrigin | null = null;
/** Leave the place the next volume unrolls from (null: it has none and fades in). */
export function setUnrollOrigin(origin: UnrollOrigin | null) { pending = origin; }
/** Take (and clear) the place the volume unrolls from. */
export function takeUnrollOrigin(): UnrollOrigin | null { const origin = pending; pending = null; return origin; }
