// The box of a makie plate: lid top (a shallow dome), chamfer, sides, silver rim, body, interior with its tray and scrolls,
// ring fittings, as one vertex list (BOX_VERTEX). What lies inside is drawn by contents.js.
// three-renderer.js slices it by material id (three-pack.js sliceBox). Plate units; see docs/archive/2026-12-21-MAKIE_THREE_PLAN.md.
import {normalize} from '../geometry.js';
import {SCROLL, TRAY, drawPapers, drawScrolls, layScrolls} from './contents.js';
import {LID} from './lid.js';
import {VERTEX_FLOATS, VERTEX_OFFSET} from './mesh-geometry.js';

/** The box and its cords add material and part ids to the unpacked geometry, and how much of the light round about does not reach a point (0 outside). */
export const BOX_VERTEX = Object.freeze({
  position: VERTEX_OFFSET.x, normal: VERTEX_OFFSET.nx, uv: VERTEX_OFFSET.u,
  mat: VERTEX_FLOATS, part: VERTEX_FLOATS + 1, shut: VERTEX_FLOATS + 2, stride: VERTEX_FLOATS + 3,
});

/** The box's two upright parts, half sizes and heights: the lid's skirt and the body (their walls below, and the shadow they lay: ground-shadow.js). */
export const BOX_WALLS = Object.freeze({
  lid: Object.freeze({halfW: 372.6, halfH: 242.6, top: 0, foot: -37.5}),
  body: Object.freeze({halfW: 365, halfH: 235, top: -37.5, foot: -94}),
});

/** The body's inside, from its mouth to its floor: half sizes and heights. */
export const BOX_INSIDE = Object.freeze({halfW: 357, halfH: 227, top: -40, floor: -88});

/** The paper the box stands on lies just under its foot. */
export const PAPER_Y = BOX_WALLS.body.foot - .5;

/** Where each cord leaves its ring: on the two sides of the body that face the viewer. `out` points away from the wall. */
export const FITTINGS = [{anchor: [40, -72, 239], out: [0, 1]}, {anchor: [369, -72, -30], out: [1, 0]}];

/**
 * The handscrolls lying in the body (the box's own frame), back to front. study.js reads the middle one to hand the volume the place on screen
 * it unrolls from (docs/adr/0033), and cuts its picture out of the box's (docs/adr/0036).
 */
export const ROLLS = layScrolls(BOX_INSIDE);
/** The roll the volume is taken from: the middle one. */
export const MIDDLE_ROLL = (ROLLS.length - 1) / 2;
/** The middle one's outline, for its picture: its paper with all that stands off it, and the ends of its rod. */
export const ROLL_OUTLINE = Object.freeze({
  ...ROLLS[MIDDLE_ROLL], lift: SCROLL.lift, rodRadius: SCROLL.rod.flare,
  rod: ROLLS[MIDDLE_ROLL].paper.map((x, i) => x + (i ? 1 : -1) * (SCROLL.rod.out + 1.4)),
});
/** The part channel tells lid, body and contents apart. The roll handed to the reader can be left out of the picture, or the others, by theirs. */
export const PART = Object.freeze({lid: 0, body: 1, inside: 2, middleRoll: 3, otherRolls: 4});
/** Which rolls a frame draws: all, all but the middle one, or of the rolls only that. */
export const ROLLS_SHOWN = Object.freeze({all: 0, taken: 1, alone: 2});

/**
 * Target cell size (plate units) for the lid top dome mesh; gives 40×26 cells over LID.rim (740×480),
 * 1/3 of the original 120×78 density in each axis, cutting 2×2 quad overdraw on integrated GPUs while
 * keeping triangles near-square. Visual accuracy is preserved per-pixel in three-pack.js (analytical
 * dome normal, world position, shadow coord and orthographic height-field parallax).
 */
const LID_CELL_SPAN = 18.5;
export const LID_TOP_CELLS = Object.freeze({
  x: Math.round(2 * LID.rim.halfW / LID_CELL_SPAN),
  z: Math.round(2 * LID.rim.halfH / LID_CELL_SPAN),
});

/** The box: lid top (a shallow dome), chamfer, sides, silver rim, body, interior with its tray and scrolls, and ring fittings. */
export function buildBox() {
  const out = [];
  const v = (p, n, uv, mat, part, open = 1) => {
    const at = out.length;
    for (let i = 0; i < BOX_VERTEX.normal - BOX_VERTEX.position; i++) out[at + BOX_VERTEX.position + i] = p[i];
    for (let i = 0; i < BOX_VERTEX.uv - BOX_VERTEX.normal; i++) out[at + BOX_VERTEX.normal + i] = n[i];
    for (let i = 0; i < BOX_VERTEX.mat - BOX_VERTEX.uv; i++) out[at + BOX_VERTEX.uv + i] = uv[i];
    out[at + BOX_VERTEX.mat] = mat;
    out[at + BOX_VERTEX.part] = part;
    out[at + BOX_VERTEX.shut] = 1 - open;
  };
  const {halfW: RX, halfH: RZ} = LID.rim, H = LID.dome;
  const dome = (x, z) => H * (1 - (x / RX) ** 2) * (1 - (z / RZ) ** 2);
  const {x: NX, z: NZ} = LID_TOP_CELLS;
  const top = (i, j) => {
    const x = -RX + 2 * RX * i / NX, z = -RZ + 2 * RZ * j / NZ;
    const n = normalize([H * 2 * x / RX ** 2 * (1 - (z / RZ) ** 2), 1, H * 2 * z / RZ ** 2 * (1 - (x / RX) ** 2)]);
    return [[x, dome(x, z), z], n, [x, z]];
  };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const t = top(i + a, j + b); v(t[0], t[1], t[2], 0, 0); }
  const lidTop = out.length / BOX_VERTEX.stride;
  // Four trapezoids between an upper and a lower rectangular ring. ka/kb: 0 = normal up, 1 = normal outward.
  const band = (a, b, mat, part, ka, kb, sign = 1, ox = 0) => {
    const corners = r => [[ox - r.hx, r.y, -r.hz], [ox + r.hx, r.y, -r.hz], [ox + r.hx, r.y, r.hz], [ox - r.hx, r.y, r.hz]];
    const A = corners(a), B = corners(b), dirs = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
    let run = 0;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, d = dirs[i].map(x => x * sign), length = Math.hypot(A[j][0] - A[i][0], A[j][2] - A[i][2]);
      const na = normalize([d[0] * ka, 1 - ka, d[2] * ka]), nb = normalize([d[0] * kb, 1 - kb, d[2] * kb]);
      const quad = [[A[i], na, [run, a.y]], [A[j], na, [run + length, a.y]], [B[j], nb, [run + length, b.y]], [B[i], nb, [run, b.y]]];
      for (const k of [0, 1, 2, 0, 2, 3]) v(quad[k][0], quad[k][1], quad[k][2], mat, part);
      run += length;
    }
  };
  const {lid, body} = BOX_WALLS, skirt = {hx: lid.halfW, hz: lid.halfH}, wall = {hx: body.halfW, hz: body.halfH};
  band({hx: RX, hz: RZ, y: 0}, {...skirt, y: -3}, 26, 0, .12, .88);
  band({...skirt, y: -3}, {...skirt, y: -33}, 20, 0, 1, 1);
  band({hx: 373.5, hz: 243.5, y: -33}, {hx: 373.5, hz: 243.5, y: lid.foot}, 21, 0, 1, 1);
  band({...skirt, y: -33}, {hx: 373.5, hz: 243.5, y: -33}, 21, 0, 0, 0);
  band({hx: 373.5, hz: 243.5, y: lid.foot}, {...wall, y: body.top}, 21, 0, 0, 0);
  band({...wall, y: body.top}, {...wall, y: body.foot}, 20, 1, 1, 1);
  const inside = {hx: BOX_INSIDE.halfW, hz: BOX_INSIDE.halfH};
  band({...wall, y: BOX_INSIDE.top}, {...inside, y: BOX_INSIDE.top}, 21, 1, 0, 0);
  band({...inside, y: BOX_INSIDE.top}, {...inside, y: BOX_INSIDE.floor}, 22, 2, 1, 1, -1);
  const flat = (hx, hz, y, mat, part, ox = 0) => { const q = [[ox - hx, y, -hz], [ox + hx, y, -hz], [ox + hx, y, hz], [ox - hx, y, hz]]; for (const k of [0, 1, 2, 0, 2, 3]) v(q[k], [0, 1, 0], [q[k][0], q[k][2]], mat, part); };
  flat(inside.hx, inside.hz, BOX_INSIDE.floor, 22, 2);
  // Kakego: a shallow tray resting in the left of the box, with its own silver rim.
  const {x: TX, inW, inH} = TRAY, rim = {hx: TRAY.halfW, hz: TRAY.halfH}, well = {hx: inW, hz: inH};
  band({...rim, y: TRAY.top}, {...rim, y: TRAY.foot}, 22, 2, 1, 1, 1, TX);
  band({...rim, y: TRAY.top}, {...well, y: TRAY.top}, 21, 2, 0, 0, 1, TX);
  band({...well, y: TRAY.top}, {...well, y: TRAY.floor}, 28, 2, 1, 1, -1, TX);
  flat(inW, inH, TRAY.floor, 28, 2, TX);
  drawPapers(v, PART.inside);
  drawScrolls(v, ROLLS, BOX_INSIDE, i => i === MIDDLE_ROLL ? PART.middleRoll : PART.otherRolls);
  // Himo-kanagu: a domed seat and a ring on each side that faces the viewer. Local axes: u along the wall, w outward.
  for (const {anchor: [ax, , az], out: [ox, oz]} of FITTINGS) {
    const at = (u, vy, w) => [ax - oz * u + ox * (w - 4), vy, az + ox * u + oz * (w - 4)], dir = (u, vy, w) => normalize([-oz * u + ox * w, vy, ox * u + oz * w]);
    const cy = -58, rings = [[0, 4.5], [5, 4], [9, 2.4], [13, .4]], S = 20;
    for (let i = 0; i < S; i++) for (let k = 0; k < rings.length - 1; k++) {
      const a0 = i / S * 6.2832, a1 = (i + 1) / S * 6.2832, [r0, w0] = rings[k], [r1, w1] = rings[k + 1];
      const pt = (a, r, w) => [at(Math.cos(a) * r, cy + Math.sin(a) * r, w), dir(Math.cos(a) * (w0 - w1), Math.sin(a) * (w0 - w1), r1 - r0), [Math.cos(a) * r, Math.sin(a) * r]];
      const q = [pt(a0, r0, w0), pt(a1, r0, w0), pt(a1, r1, w1), pt(a0, r1, w1)];
      for (const j of [0, 1, 2, 0, 2, 3]) v(q[j][0], q[j][1], q[j][2], 24, 1);
    }
    // The ring: a small torus hanging from the seat.
    const R = 7, T = 1.5, M = 18, N = 8;
    for (let i = 0; i < M; i++) for (let k = 0; k < N; k++) {
      const pt = (ai, ak) => { const a = ai / M * 6.2832, b = ak / N * 6.2832, c = Math.cos(b), s = Math.sin(b); return [at(Math.cos(a) * (R + c * T), cy - R + Math.sin(a) * (R + c * T), 5 + s * T), dir(Math.cos(a) * c, Math.sin(a) * c, s), [a * R, b * T]]; };
      const q = [pt(i, k), pt(i + 1, k), pt(i + 1, k + 1), pt(i, k + 1)];
      for (const j of [0, 1, 2, 0, 2, 3]) v(q[j][0], q[j][1], q[j][2], 24, 1);
    }
  }
  return {data: new Float32Array(out), lidTop, total: out.length / BOX_VERTEX.stride};
}
