/**
 * The volume unrolls from what was opened (docs/adr/0033): the middle handscroll in the open box, or the tag that was pressed.
 * Like a container transform, the volume's own outline grows from that place to the whole view, its two rollers start on
 * the place's long edges and travel to their rest, and the words fade in over the second part. Pure geometry and timing here;
 * DetailView runs it with the Web Animations API (clip-path, transform and opacity only, ADR 0008).
 */

export type Point = [number, number];
/** Four corners in client px, in the order top-left, top-right, bottom-right, bottom-left of the volume they become. */
export type Quad = [Point, Point, Point, Point];
export interface Box { left: number; top: number; width: number; height: number }

/** The whole unroll (ms). Longer than a plain fade: the eye follows a roll across the screen. */
export const UNROLL_MS = 620;
/** Material's emphasized easing: a fast start that settles slowly, so the roll leaves the box at once and lands softly. */
export const UNROLL_EASE = 'cubic-bezier(.2,0,0,1)';
/** The words of the volume wait for this share of the unroll (the paper arrives first), then fade in over the rest. */
export const WORDS_FROM = .45;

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
export function clipPolygon(q: Quad, box: Box): string {
  return `polygon(${q.map(([x, y]) => `${round(x - box.left)}px ${round(y - box.top)}px`).join(', ')})`;
}

/** The whole volume as the same four-point polygon, so the browser interpolates corner by corner. */
export const fullQuad = (box: Box): Quad =>
  rectQuad({ left: box.left, top: box.top, right: box.left + box.width, bottom: box.top + box.height });

/**
 * A roller's pose at the start: lying along one long edge of the quad (top edge for the head roller, bottom for the tail),
 * from its rest box. A transform about the roller's centre: move, turn to the edge's angle, stretch to the edge's length.
 */
export function rollerStart(q: Quad, edge: 'top' | 'bottom', rest: Box): string {
  const [p, r] = edge === 'top' ? [q[0], q[1]] : [q[3], q[2]];
  const cx = (p[0] + r[0]) / 2, cy = (p[1] + r[1]) / 2;
  const dx = cx - (rest.left + rest.width / 2), dy = cy - (rest.top + rest.height / 2);
  const angle = Math.atan2(r[1] - p[1], r[0] - p[0]) * 180 / Math.PI;
  const scale = Math.max(.05, Math.hypot(r[0] - p[0], r[1] - p[1]) / Math.max(1, rest.width));
  return `translate(${round(dx)}px, ${round(dy)}px) rotate(${round(angle)}deg) scaleX(${round(scale, 3)})`;
}

const round = (v: number, places = 1) => Number(v.toFixed(places));

// The hand-off: whoever opens a volume leaves the place it opens from; the volume takes it once, when it unrolls.
let pending: Quad | null = null;
/** Leave the place the next volume unrolls from (null: it has none and fades in). */
export function setUnrollOrigin(q: Quad | null) { pending = q; }
/** Take (and clear) the place the volume unrolls from. */
export function takeUnrollOrigin(): Quad | null { const q = pending; pending = null; return q; }
