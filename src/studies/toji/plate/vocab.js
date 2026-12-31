// The drawing vocabulary of a makie plate's ground: water, sand, stones, shell and the moon in picture view (doha.js draws the shores).
// What stands on the lid is not drawn here: it comes from pictures (reliefs.js, docs/adr/0035).
// Pure geometry. A plate is a flat picture 720 × 460 units: x runs right, z runs down toward the viewer.
// Every builder returns parts; a part is plain data (polygons and polylines), baked into relief by bake.js.
//
// Part: {id, kind, group, order, layer, mat, reach, thick, bias, attach?, anchor:[x,z], fills:[{d, soft, crisp}], lines:[{d, w, amp}]}
//   layer 0 is the ground itself (it swells); layers 1–3 are the parts that stand on it or lie over it
//   thick       how far the part's body stands off its own plane when it is awake, in units
//   bias        a small offset along the part's normal so overlapping members of one tree do not share a plane
//   attach      a part that rides on another group's plane (the bird on its pine)
//   soft  0..1  shishiai swell: blurred into a slope that sinks into the ground
//   crisp 0..1  takamaki edge: a raised plane with a defined border
//   lines       tsukegaki: fine raised line work

/** The painted field's half size (lid.js, docs/adr/0029). */
export const PLATE = LID.picture;
import {MAT} from './mat.js';
import {LID} from './lid.js';
export {MAT};
export const KIND = {still: 0, tier: 1, pine: 2, rock: 3, hill: 4, water: 5, mist: 6, bird: 7, drift: 8};

/**
 * The line a part stands on, at x: straight across the picture (foot), or footLine's points, left to right, for what runs into the picture as a bridge does.
 * @param {{foot: number, footLine?: number[][]}} part @param {number} x
 */
export function footAt({foot, footLine}, x) {
  if (!footLine) return foot;
  const next = footLine.findIndex(q => q[0] > x);
  if (next === 0) return footLine[0][1];
  if (next < 0) return footLine[footLine.length - 1][1];
  const [[x0, z0], [x1, z1]] = [footLine[next - 1], footLine[next]];
  return z0 + (z1 - z0) * (x - x0) / (x1 - x0);
}

/** Deterministic noise in 0..1 so a plate bakes the same on every device. */
export function rand(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const lerp = (a, b, t) => a + (b - a) * t;
const quad = (a, c, b, n = 10) => Array.from({length: n + 1}, (_, i) => {
  const t = i / n, u = 1 - t;
  return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
});
/**
 * How a floating part goes with the water: `to` is one way of its course (plate units), done in `seconds`. sinks: it goes down the course, sinks into
 * the lacquer at its end and comes up again at its start; without it, to and fro. turn: radians it turns either way; rise: how far it comes up to the hand.
 * @typedef {{to: [number, number], seconds: number, sinks?: boolean, turn: number, rise: number}} Flow
 */
/**
 * @typedef {{
 *   id: string,
 *   kind: number,
 *   group: string,
 *   order: number,
 *   layer: number,
 *   mat: number,
 *   reach: number,
 *   thick: number,
 *   bias: number,
 *   anchor: number[],
 *   fills: {d: number[][], soft: number, crisp: number}[],
 *   lines: {d: number[][], w: number, amp: number}[],
 *   attach?: string,
 *   on?: string,
 *   motionWith?: string,
 *   rigidGroup?: boolean,
 *   scene?: string,
 *   footLine?: number[][],
 *   flow?: Flow,
 * }} Part
 */

/** @returns {Part} */
export function basePart(id, kind, layer, mat, anchor, extra = {}) {
  return {id, kind, group: id, order: 0, layer, mat, reach: 4, thick: 0, bias: 0, anchor, fills: [], lines: [], ...extra};
}
const part = (id, kind, layer, mat, anchor, extra = {}) => basePart(id, kind, layer, mat, anchor, {thick: 24, ...extra});

/** An organic closed outline. */
export function blob(cx, cz, rx, rz, seed, wobble = .1, n = 44) {
  const r = rand(seed), a = r() * 6.283, b = r() * 6.283, k1 = 2 + Math.floor(r() * 3), k2 = 5 + Math.floor(r() * 3);
  return Array.from({length: n}, (_, i) => {
    const t = i / n * 6.283, s = 1 + wobble * Math.sin(t * k1 + a) + wobble * .5 * Math.sin(t * k2 + b);
    return [cx + Math.cos(t) * rx * s, cz + Math.sin(t) * rz * s];
  });
}

/** A stream: a band that widens as it nears the viewer, with togidashi flow lines inside. */
export function stream(id, points, widths, layer = 0) {
  if (points.length < 2) throw new Error(`stream(${id}): points must have at least 2 points`);
  if (widths.length !== points.length) throw new Error(`stream(${id}): widths length (${widths.length}) must equal points length (${points.length})`);
  const n = 64, centre = [], left = [], right = [];
  const at = t => {
    const f = t * (points.length - 1), i = Math.min(points.length - 2, Math.floor(f)), u = f - i;
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)];
    // Catmull–Rom keeps the bends round.
    const c = k => .5 * (2 * p1[k] + (p2[k] - p0[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * u * u * u);
    return [c(0), c(1), lerp(widths[i], widths[i + 1], u)];
  };
  for (let i = 0; i <= n; i++) centre.push(at(i / n));
  const normal = i => {
    const a = centre[Math.max(0, i - 1)], b = centre[Math.min(n, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  };
  for (let i = 0; i <= n; i++) { const [x, z, w] = centre[i], [nx, nz] = normal(i); left.push([x + nx * w, z + nz * w]); right.push([x - nx * w, z - nz * w]); }
  const p = part(id, KIND.water, layer, MAT.water, [centre[n >> 1][0], centre[n >> 1][1]]);
  p.fills.push({d: [...left, ...right.reverse()], soft: 0, crisp: .12});
  for (const [offset, from, to] of [[-.62, 0, 1], [-.22, .08, .94], [.2, .02, .86], [.6, .12, 1], [0, .3, .7]]) {
    const line = [];
    for (let i = Math.round(from * n); i <= Math.round(to * n); i++) {
      const [x, z, w] = centre[i], [nx, nz] = normal(i), sway = Math.sin(i * .42 + offset * 9) * .12;
      line.push([x + nx * w * (offset + sway), z + nz * w * (offset + sway)]);
    }
    p.lines.push({d: line, w: .8, amp: 1});
  }
  return [p];
}

/** The moon, or its image in still water: a disc of shell and two or three broken strokes of cut silver beneath it. */
export function moon(id, cx, cz, radius, {ripples = 3} = {}) {
  const disc = part(id, KIND.still, 0, MAT.aogai, [cx, cz]);
  disc.fills.push({d: blob(cx, cz, radius, radius, 2, 0, 40), soft: 0, crisp: 1});
  if (!ripples) return [disc];
  const wake = part(`${id}-wake`, KIND.still, 0, MAT.kirigin, [cx, cz + radius * 2], {reach: .5});
  for (let i = 0; i < ripples; i++) {
    const z = cz + radius * (1.5 + i * .62), half = radius * (.95 - i * .22), h = Math.max(1.4, radius * .1), dx = (i % 2 ? -1 : 1) * radius * .22;
    wake.fills.push({d: [[cx + dx - half, z - h], [cx + dx + half, z - h], [cx + dx + half * .8, z + h], [cx + dx - half * .8, z + h]], soft: 0, crisp: 1});
  }
  return [disc, wake];
}
/** A fox's trail in cut silver: `points` are [x, z] along its way, the prints falling left and right of the line. */
export function pawPrints(id, points, {size = 4.6} = {}) {
  const p = part(id, KIND.still, 0, MAT.kirigin, points[0], {reach: .5});
  points.forEach(([x, z], i) => {
    const [nx, nz] = points[Math.min(i + 1, points.length - 1)], [px, pz] = points[Math.max(i - 1, 0)], a = Math.atan2(nz - pz, nx - px);
    const side = i % 2 ? 1 : -1, ox = x - Math.sin(a) * side * size * .9, oz = z + Math.cos(a) * side * size * .9;
    p.fills.push({d: blob(ox, oz, size, size * .8, 3, .04, 14), soft: 0, crisp: 1});
    for (const t of [-.6, 0, .6]) p.fills.push({d: blob(ox + Math.cos(a + t) * size * 1.7, oz + Math.sin(a + t) * size * 1.7, size * .42, size * .42, 1, 0, 8), soft: 0, crisp: 1});
  });
  return [p];
}

/** A few petals of shell, used sparingly. */
export function shell(id, spots, layer = 0) {
  if (!spots.length) throw new Error(`shell(${id}): spots must not be empty`);
  const p = part(id, KIND.still, layer, MAT.aogai, spots[0].slice(0, 2));
  for (const [x, z, s, seed] of spots) p.fills.push({d: blob(x, z, s, s * .62, seed, .16, 12), soft: 0, crisp: .5});
  return [p];
}

/** A still pond: a closed shore and widely spaced horizontal glints, never a flowing ribbon. */
export function pond(id, cx, cz, rx, rz, seed, {reflection = null} = {}) {
  const p = part(id, KIND.water, 0, MAT.water, [cx, cz]);
  const shore = blob(cx, cz, rx, rz, seed, .055, 80);
  p.fills.push({d: shore, soft: 0, crisp: .08});
  p.lines.push({d: [...shore, shore[0]], w: .65, amp: .5});
  for (let i = 0; i < 5; i++) {
    const z = cz + (i - 2) * rz * .28, half = rx * (.5 + .14 * Math.sin(i * 2 + seed));
    p.lines.push({d: [[cx - half, z], [cx + half * .7, z]], w: .6, amp: .45});
  }
  if (!reflection) return [p];
  const {x, z, width, height} = reflection;
  const image = part(`${id}-reflection`, KIND.still, 0, MAT.nashijiLight, [x, z]);
  // Broken, inverted eaves read as a reflection without painting a second solid pavilion.
  for (let i = 0; i < 3; i++) {
    const half = width * (1 - i * .22), top = z + i * height / 3;
    image.fills.push({d: [[x - half, top], [x + half, top], [x + half * .5, top + height * .19], [x - half * .5, top + height * .19]], soft: .12, crisp: .08});
    image.lines.push({d: [[x - half * .8, top + 4], [x + half * .6, top + 4]], w: 1, amp: .5});
  }
  return [p, image];
}

/**
 * A moon-viewing deck of bamboo: a floor, so it is inlaid flat in the lid, never stood up like a screen.
 * Its slats run toward the water; the moon it waits for is drawn in the pond (see moon).
 */
export function moonDeck(id, x0, x1, zBack, zFront) {
  const p = part(id, KIND.still, 0, MAT.gold, [(x0 + x1) / 2, zFront]);
  p.fills.push({d: [[x0, zBack], [x1, zBack], [x1, zFront], [x0, zFront]], soft: 0, crisp: .7});
  for (let x = x0 + 5; x < x1 - 2; x += 6) p.lines.push({d: [[x, zBack + 1], [x, zFront - 1]], w: .8, amp: 1});
  for (const z of [zBack + 1.5, zFront - 1.5]) p.lines.push({d: [[x0, z], [x1, z]], w: 1.4, amp: 1});
  return [p];
}

/** Inlaid stepping stones stay in the ground; each broad oval is separated by exposed lacquer. */
export function steppingStones(id, points) {
  if (!points.length) throw new Error(`steppingStones(${id}): points must not be empty`);
  const p = part(id, KIND.still, 0, MAT.kirigin, points[0].slice(0, 2));
  points.forEach(([x, z, r], i) => p.fills.push({d: blob(x, z, r, r * .65, i + 3, .09, 16), soft: .2, crisp: .55}));
  return [p];
}

/**
 * White sand is a ground field; raking is engraved line work, never a row of raised bars. The rake goes over it `teeth` furrows at a time,
 * `pitch` apart, leaves `rest` of it smooth, and bows by `sag` toward the back; `amp`: how deep it went (all but the counts in plate units).
 * A fan instead sets the back-to-front width ratio with `fan`, with `pitch` measured at the front.
 * @param {string} id @param {number} x0 @param {number} x1 @param {number} zBack @param {number} zFront
 * @param {{rake: {teeth: number, pitch: number, rest: number, sag: number, amp: number} | {fan: number, pitch: number, amp: number}, mat?: number, backInset?: number, crisp?: number}} options
 */
export function sandGarden(id, x0, x1, zBack, zFront, {rake, mat = MAT.silver, backInset = 12, crisp = .12}) {
  const centre = (x0 + x1) / 2;
  const p = part(id, KIND.still, 0, mat, [centre, (zBack + zFront) / 2]);
  p.fills.push({d: [[x0 + backInset, zBack], [x1 - backInset, zBack], [x1, zFront], [x0, zFront]], soft: .08, crisp});
  const {pitch, amp} = rake;
  const rakeBack = zBack + 6, rakeFront = zFront - 4; // Keep the rounded stroke tips inside the sand.
  if ('fan' in rake) {
    const {fan} = rake;
    const half = Math.min((x1 - x0) / 2, ((x1 - x0) / 2 - backInset) / fan);
    for (let i = 1; (i + 1) * pitch <= half; i++) {
      const reach = pitch * (i + .65 + .2 * Math.sin(i * 2));
      const depth = amp * (.82 + .18 * Math.cos(i * 2));
      for (const side of [-1, 1]) {
        p.lines.push({d: [[centre + side * reach * fan, rakeBack], [centre + side * reach, rakeFront]], w: pitch * .16, amp: depth});
      }
    }
    return [p];
  }
  const {teeth, rest, sag} = rake;
  const pass = teeth * pitch + rest;
  for (let i = 0, z = rakeBack; z < rakeFront; z = rakeBack + Math.floor(++i / teeth) * pass + i % teeth * pitch) {
    if (z - sag < zBack + 3) continue;
    const inset = backInset + 3 - backInset * (z - zBack) / (zFront - zBack);
    p.lines.push({d: quad([x0 + inset, z], [centre, z - 2 * sag], [x1 - inset, z], 24), w: pitch * .42, amp});
  }
  return [p];
}

/** A point on one bank of a stream() (same Catmull-Rom as stream) with its tangent: [x, z, tx, tz]. side is -1 or 1. */
export function streamEdge(points, widths, t, side) {
  const at = u => {
    const f = u * (points.length - 1), i = Math.min(points.length - 2, Math.floor(f)), v = f - i;
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)];
    const c = k => .5 * (2 * p1[k] + (p2[k] - p0[k]) * v + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * v * v + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * v * v * v);
    return [c(0), c(1), lerp(widths[i], widths[i + 1], v)];
  };
  const a = at(Math.max(0, t - .01)), b = at(Math.min(1, t + .01)), q = at(t), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
  return [q[0] - tz * q[2] * side, q[1] + tx * q[2] * side, tx, tz];
}
