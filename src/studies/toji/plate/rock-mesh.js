// Lobed rock: the rock of takamaki-e rockwork (docs/plans/2026-12-06-rocks-v4.md §2, §5; ADR 0032 when the pilot ward passes).
// A cluster is a handful of lobes, each a silhouette seen from the front and laid flat on the lid like the pines: its foot toward
// the viewer (+z), its top away (-z). A lobe is a sheet laid over what is under it (the lid, or the lobes before it), never a level
// slab and never a dome (plan §5.2, M7a-M7e): thin at its foot, thickening up the picture (user 2026-12-09; or toward the way written as its
// `lean`), and ending in a rolled edge that stands a little above the face just inside it. Where it lies over a lobe behind, it
// follows that lobe's shape, so the edge of the one behind shows as a soft step on its face. A later lobe is always over the
// earlier ones, so the seam between two is the shade under the nearer one's roll (light, not paint). Holes are sunk in a lobe
// inside a raised rim and floored with flat gold or blue shell; cut gold lies in small uneven groups on the face, clear of the roll.
// Everything a cluster is (outlines, order, lean, holes, cut gold) is written by hand in the ward's file; only the surface is computed here.
// Pure geometry. Returns one plate part per cluster (`mesh` + `fills`), named rock-<id> like the crags it replaces.
import {MAT} from './mat.js';
import {KIND, basePart} from './vocab.js';
import {KIRI_TILE, ROCK_FOOTPRINT, outlines, polyArea, simplify} from './rock-common.js';

/**
 * The drawing constants of a lobe, in lid units. M-numbers are the measurements of plan §5.1. 2026-12-10, the user's brief: a lobe is a
 * sheet of built-up lacquer, not a pillow. Its face is low and nearly flat; its height changes at ridges, at the steps where one sheet
 * lies on another, at its edge and in a few swells; its edge falls in unequal widths and slopes, here steep, there slow, here with a
 * ridge of piled lacquer. No two sheets share one thickness or one profile; the highest point is never kept at the middle.
 * Each "…Spread" is how far the value wanders round the outline or over the face (a share of it, both ways).
 */
export const LOBE = Object.freeze({
  /** The edge's width as a share of the lobe's width (M6, M7c: about 5%), and its least, so a small lobe still shows one at 3x. */
  lipShare: .09, lipMin: 1.4, lipSpread: .6,
  /** The shape of the fall at the edge: the exponent of 1 - (1 - t)^k; 1.3 is a slow ramp to the lid, 4 a near wall. */
  fallSoft: 1.1, fallSteep: 2.6,
  /** A sheet's thickness as a share of its width (M7a: 6-8% on the photograph), its least, and how much it differs from sheet to sheet. */
  thickShare: .045, thickMin: 1, thickSpread: .35,
  /** The face's lean (rise across the sheet, as a share of its thickness) and one swell off its middle (height share, radius share of width). */
  tilt: .35, swell: .3, swellRadius: .3,
  /** The ridge of piled lacquer on parts of the edge: its height as a share of the thickness, its width in edge widths; it stands
   * only where the outline's own wave is up (about a third of the outline). */
  ridge: .3, ridgeWidth: .8,
  /** Where a sheet lies over one drawn before it, the step it keeps: its own thickness less this share of what is under it, never under floorShare of it. */
  over: .8, floorShare: .25,
  /** The seam where a sheet lies on one drawn before it (kakiwari, a line left bare): a groove cut into the sheet under it just
   * outside the upper one's outline, its width (lid units: the least line the home view shows at 3x) and its greatest depth, never
   * below the share of what it is cut into. The rocks read by these lines, not by their light (plan §5.2, Fable 2026-12-10). */
  grooveWidth: 1, grooveDepth: .6, grooveShare: .6,
  /** The outline's own wave: how far it moves in and out (share of the lobe's width) and its wavelength (lid units): the cloud-head notches. */
  wave: .045, waveLength: 9,
  /** The wavelength (lid units) of the slow change of the edge round the outline and of the face. */
  drift: 14,
  /** How far the whole form sinks below the lid, so no edge stands free of the ground. */
  sink: .3,
  /** A hole's floor below the face, and the least it stays above what the lobe lies on (so the floor is never under it). */
  holeDepth: .45, holeFloorMin: .15,
  /** The lip round a hole (M4): its width and height over the face; how far its edge wanders round (share of the radius). */
  rimWidth: 1.1, rimHeight: .35, holeWave: .18,
  /** The slope of a hole's side, as the width over which it falls. */
  holeSide: .7,
  /** A cut-gold square is laid only where the face is this flat (the y of its normal) and clear of the edge (plan §5.2). */
  flatEnough: .985,
  /** How far in from the outline cut gold begins, in edge widths (the widest edge is 1 + lipSpread). */
  kiriClear: 2,
});
/** The grid: `step` samples the roll (lipMin is a little over two steps); faces that are one plane are meshed in blocks of `block` cells. */
const STEP = .5, BLOCK = 4;
/** How many points a written outline is rounded into, per written point (a closed Catmull-Rom curve through the points). */
const ROUND = 3;
/** How far two samples of one plane may differ from it and still be meshed as one block (lid units). The faces lean and swell
 * slowly (LOBE.drift), so a block on a face is within a few hundredths of its plane. */
const PLANE_TOL = .02;
const BODY = {olive: MAT.rockOlive, gold: MAT.rockGold, silver: MAT.rockSilver};
const FLOOR = {gold: MAT.hyomonGold, aogai: MAT.aogai};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** A quarter round: 0 at the edge, rising steeply, level at 1. */
const roll = t => t >= 1 ? 1 : t <= 0 ? 0 : Math.sqrt(1 - (1 - t) * (1 - t));
/** A seeded number in [0, 1). */
const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/**
 * A slow field in [-1, 1] over the lid: three waves of one length in three seeded directions. `seed` keeps lobes and uses apart.
 * @param {number} seed @param {number} len @param {number} x @param {number} z
 */
function drift(seed, len, x, z) { return driftField(seed, len)(x, z); }
/**
 * The same field as a function of (x, z), its waves reckoned once: what the height field calls per sample.
 * @param {number} seed @param {number} len @returns {(x: number, z: number) => number}
 */
function driftField(seed, len) {
  const w = [0, 1, 2].map(k => {
    const a = 2 * Math.PI * hash(seed, k), f = 2 * Math.PI / (len * (.8 + .4 * hash(seed, k + 3)));
    return [Math.cos(a) * f, Math.sin(a) * f, 2 * Math.PI * hash(seed, k + 7)];
  });
  return (x, z) => (Math.sin(x * w[0][0] + z * w[0][1] + w[0][2]) + Math.sin(x * w[1][0] + z * w[1][1] + w[1][2]) + Math.sin(x * w[2][0] + z * w[2][1] + w[2][2])) / 3;
}
/** A written outline given its cloud-head notches: each point moved along the outline's normal by a seeded wave. */
function notched(d, amp, seed) {
  const n = d.length;
  return d.map(([x, z], i) => {
    const [ax, az] = d[(i + n - 1) % n], [bx, bz] = d[(i + 1) % n], l = Math.hypot(bx - ax, bz - az) || 1;
    const m = amp * drift(seed, LOBE.waveLength, x, z);
    return [x + (bz - az) / l * m, z - (bx - ax) / l * m];
  });
}

/** The written outline rounded: a closed Catmull-Rom curve through its points. */
function rounded(d) {
  const n = d.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = d[(i + n - 1) % n], p1 = d[i], p2 = d[(i + 1) % n], p3 = d[(i + 2) % n];
    for (let k = 0; k < ROUND; k++) {
      const t = k / ROUND, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(a => .5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t3)));
    }
  }
  return out;
}
/** An outline's segments packed for inside(): per segment its start, its run and the inverse of its squared length. */
function segments(d) {
  const n = d.length, g = new Float64Array(n * 5);
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = d[j][0], az = d[j][1], dx = d[i][0] - ax, dz = d[i][1] - az, l2 = dx * dx + dz * dz;
    g.set([ax, az, dx, dz, l2 > 1e-12 ? 1 / l2 : 0], i * 5);
  }
  return g;
}
/** How far (x, z) lies inside a closed outline (its segments()): positive inside, negative outside. */
function inside(g, x, z) {
  let best = Infinity, odd = false;
  for (let k = 0; k < g.length; k += 5) {
    const ax = g[k], az = g[k + 1], dx = g[k + 2], dz = g[k + 3], px = x - ax, pz = z - az;
    const t = clamp((px * dx + pz * dz) * g[k + 4], 0, 1), ex = px - t * dx, ez = pz - t * dz, e2 = ex * ex + ez * ez;
    if (e2 < best) best = e2;
    if ((az > z) !== (az + dz > z) && x < ax + (z - az) / dz * dx) odd = !odd;
  }
  best = Math.sqrt(best);
  return odd ? best : -best;
}

/** spec.scale (default 1) enlarges a cluster's plan (outlines, holes, the places of the cut gold), never its heights or its lip. */
function scaled(spec) {
  const k = spec.scale ?? 1, xz = ([x, z]) => [x * k, z * k];
  if (k === 1) return spec;
  return {...spec, lobes: spec.lobes.map(l => ({...l, d: l.d.map(xz), hole: l.hole && {...l.hole, at: xz(l.hole.at), r: xz(l.hole.r)}, kiri: l.kiri?.map(g => ({...g, at: xz(g.at)}))}))};
}

/**
 * The lobes of a cluster as fields, far to near. Each: its outline (the written one given its notches, then rounded), its bounds,
 * its edge width and thickness, the way its face leans, its swell, its hole, and the seed of its own wandering.
 */
function lobeFields(spec, cx, cz) {
  return spec.lobes.map((l, k) => {
    const seed = k * 13.7 + cx * .37 + cz * .11;
    const raw = l.d.map(([x, z]) => [x + cx, z + cz]), w0 = Math.max(...raw.map(p => p[0])) - Math.min(...raw.map(p => p[0]));
    const d = rounded(notched(raw, LOBE.wave * w0, seed));
    const xs = d.map(p => p[0]), zs = d.map(p => p[1]), box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    const w = box[2] - box[0], mx = (box[0] + box[2]) / 2, mz = (box[1] + box[3]) / 2;
    // The face leans along the lobe's lean, turned a little either way so no two lean alike; a lobe that names none leans a seeded
    // way. (The user's "厚的應該是往上", 2026-12-09, is read as up off the lacquer, not up the picture: Fable 2026-12-10, reading 甲.)
    const la = 2 * Math.PI * hash(seed, 6), lean = l.lean ?? [Math.cos(la), Math.sin(la)], turn = (hash(seed, 1) - .5) * 1.6, ll = Math.hypot(lean[0], lean[1]);
    const ux = (lean[0] * Math.cos(turn) - lean[1] * Math.sin(turn)) / ll, uz = (lean[0] * Math.sin(turn) + lean[1] * Math.cos(turn)) / ll;
    const half = Math.max(...d.map(p => Math.abs((p[0] - mx) * ux + (p[1] - mz) * uz)), 1e-6);
    const sx = mx + (hash(seed, 2) - .5) * .6 * w, sz = mz + (hash(seed, 3) - .5) * .6 * (box[3] - box[1]);
    const hole = l.hole && {x: l.hole.at[0] + cx, z: l.hole.at[1] + cz, rx: l.hole.r[0], rz: l.hole.r[1], c: Math.cos(l.hole.turn ?? 0), s: Math.sin(l.hole.turn ?? 0), mat: FLOOR[l.hole.fill]};
    if (l.hole && !hole.mat) throw new Error(`rock: unknown hole fill ${l.hole.fill}`);
    if (hole) hole.wander = driftField(hole.x * 3.1 + hole.z, Math.min(hole.rx, hole.rz) * 1.4);
    return {d, seg: segments(d), box, seed, lipAt: driftField(seed + 1, LOBE.drift), fallAt: driftField(seed + 2, LOBE.drift),
      ridgeAt: driftField(seed + 3, LOBE.drift), rimAt: driftField(seed + 5, LOBE.rimWidth * 4), lip: Math.max(LOBE.lipMin, LOBE.lipShare * w),
      thick: Math.max(LOBE.thickMin, LOBE.thickShare * w) * (1 + LOBE.thickSpread * (2 * hash(seed, 4) - 1)),
      mx, mz, ux, uz, half, sx, sz, sr: LOBE.swellRadius * w, hole, mat: BODY[l.mat ?? spec.body], kiri: l.kiri ?? []};
  });
}
/** How far (x, z) is outside a hole's edge (negative inside), in units: the ellipse's own measure times its smaller radius, its edge wandering. */
function holeOut(h, x, z) {
  const u = (x - h.x) * h.c + (z - h.z) * h.s, v = -(x - h.x) * h.s + (z - h.z) * h.c, r = Math.min(h.rx, h.rz);
  return (Math.hypot(u / h.rx, v / h.rz) - 1) * r - LOBE.holeWave * r * h.wander(x, z);
}
/** The widest a lobe's edge (its fall and its ridge) reaches in from the outline, in its own edge widths. */
// (the ridge is a bell of ridgeWidth edge widths each way; at 1.5 of them it is down to a tenth of its height)
const EDGE_REACH = (1 + LOBE.lipSpread) * (1 + 1.5 * LOBE.ridgeWidth);
/**
 * One lobe's height at (x, z) laid over `under` (the height of what it lies on, never under the lid), given how far inside its
 * outline the point is (0 outside it), and whether the point is on its hole's floor.
 * @returns {[number, boolean]}
 */
function lobeHeight(l, s, x, z, under) {
  if (s <= 0) return [0, false];
  // The edge: its width and its steepness wander round the outline, so it falls here as a wall, there as a slow ramp. Deeper in
  // than the widest edge reaches, neither matters (the slow fields are only reckoned near an outline: the build's time).
  const near = s < l.lip * EDGE_REACH;
  const lip = near ? l.lip * (1 + LOBE.lipSpread * l.lipAt(x, z)) : l.lip;
  const k = near ? LOBE.fallSoft + (LOBE.fallSteep - LOBE.fallSoft) * (.5 + .5 * l.fallAt(x, z)) : 1;
  const fall = near ? 1 - Math.pow(1 - clamp(s / lip, 0, 1), k) : 1;
  // The face: low and nearly flat, leaning one way, with one swell off its middle.
  const along = ((x - l.mx) * l.ux + (z - l.mz) * l.uz) / l.half, sw = Math.hypot(x - l.sx, z - l.sz) / l.sr;
  const face = l.thick * (1 + LOBE.tilt * along + LOBE.swell * Math.exp(-sw * sw));
  // Over a sheet drawn before it a sheet keeps a step of its own, thinner where what it covers stands higher.
  const base = Math.max(face - LOBE.over * (under - LOBE.sink), face * LOBE.floorShare);
  // A ridge of piled lacquer just in from the edge, only on the stretches where its own wave is up.
  const rg = near ? clamp(1.5 * l.ridgeAt(x, z), 0, 1) : 0, q = (s - lip) / (LOBE.ridgeWidth * lip);
  let rise = base * fall + LOBE.ridge * l.thick * rg * Math.exp(-q * q), floor = false;
  if (l.hole) {
    const o = holeOut(l.hole, x, z);
    if (o < 0) { const kk = roll(-o / LOBE.holeSide); rise -= Math.max(0, Math.min(LOBE.holeDepth, rise - LOBE.holeFloorMin)) * kk; floor = kk >= 1; }
    else if (o < LOBE.rimWidth) rise += LOBE.rimHeight * (.6 + .4 * l.rimAt(x, z)) * Math.sin(Math.PI * o / LOBE.rimWidth) * fall;
  }
  return [under + rise, floor];
}

/**
 * A ward's lobed rocks: its ROCKS table ({id, x, z, ...spec} per cluster). The part id is `rock-<id>`: the tests, the clip probe
 * and the doha measure find a ward's rocks by that prefix (crag-mesh.js writes the same one until every ward is moved).
 * @param {Array<{id: string, x: number, z: number} & Record<string, any>>} rocks
 */
export const rocks = rocks => rocks.flatMap(({id, x, z, ...spec}) => meshRock(`rock-${id}`, x, z, spec));
/** The same clusters as composition steps (compose.js), one per cluster. */
export const rockSteps = list => list.map(rock => () => rocks([rock]));

/**
 * A cluster of lobes. spec:
 *   body   'olive' | 'gold' | 'silver': the powder of its lobes (one leads a cluster)
 *   lobes  [{d: [[dx, dz]...], mat?, lean?: [dx, dz], hole?: {at: [dx, dz], r: [rx, rz], turn?, fill: 'gold' | 'aogai'},
 *            kiri?: [{at: [dx, dz], cols, rows, turn?, drop?: number[]}]}]
 *          far to near: a later lobe lies over an earlier one. d is the lobe's own outline, written point by point and rounded
 *          here. lean is the way the lobe's face rises (default: a seeded way). kiri is a small group of cut-gold squares on
 *          that lobe's face; drop lists the squares of the group left out (row * cols + col), so a group is uneven. A side cluster
 *          (a few lobes set apart) is written in the same list.
 *   scale  enlarges the plan
 */
export function meshRock(id, cx, cz, spec0) {
  if (typeof id !== 'string' || !id) throw new Error(`meshRock: invalid id ${id}`);
  if (![cx, cz].every(Number.isFinite) || !spec0.lobes?.length || !BODY[spec0.body]) throw new Error(`meshRock(${id}): invalid parameters`);
  const lobes = lobeFields(scaled(spec0), cx, cz);
  const pad = STEP * 2, x0 = Math.min(...lobes.map(l => l.box[0])) - pad, z0 = Math.min(...lobes.map(l => l.box[1])) - pad;
  const nx = Math.ceil((Math.max(...lobes.map(l => l.box[2])) + pad - x0) / (STEP * BLOCK)) * BLOCK, nz = Math.ceil((Math.max(...lobes.map(l => l.box[3])) + pad - z0) / (STEP * BLOCK)) * BLOCK;
  const W = nx + 1, hs = new Float32Array(W * (nz + 1)), who = new Uint8Array(W * (nz + 1)), floored = new Uint8Array(W * (nz + 1));
  const X = i => x0 + i * STEP, Z = j => z0 + j * STEP;
  // Each lobe is laid over the surface as it stood before it (`was`), so it follows what it covers. The inside distance changes by
  // no more than the distance moved, so a block whose corners are all deeper inside than the roll and its hollow (or farther outside)
  // by the block's half diagonal needs no distance at all: only the blocks on an outline are measured.
  const side = STEP * BLOCK, far = side * Math.SQRT1_2 + 1e-6;
  lobes.forEach((l, k) => {
    const was = hs.slice(), clear = l.lip * EDGE_REACH; // past the widest fall and its ridge the height no longer depends on s
    const bi0 = Math.max(0, Math.floor((l.box[0] - x0) / side)), bi1 = Math.min(nx / BLOCK, Math.ceil((l.box[2] - x0) / side)), bj0 = Math.max(0, Math.floor((l.box[1] - z0) / side)), bj1 = Math.min(nz / BLOCK, Math.ceil((l.box[3] - z0) / side));
    const cw = bi1 - bi0 + 1, corner = new Float32Array(cw * (bj1 - bj0 + 1));
    for (let bj = bj0; bj <= bj1; bj++) for (let bi = bi0; bi <= bi1; bi++) corner[(bj - bj0) * cw + bi - bi0] = inside(l.seg, X(bi * BLOCK), Z(bj * BLOCK));
    for (let bj = bj0; bj < bj1; bj++) for (let bi = bi0; bi < bi1; bi++) {
      const c = (bj - bj0) * cw + bi - bi0, q = [corner[c], corner[c + 1], corner[c + cw], corner[c + cw + 1]];
      if (Math.max(...q) < -far - LOBE.grooveWidth) continue;
      const deep = Math.min(...q) > clear + far;
      for (let j = bj * BLOCK; j <= (bj + 1) * BLOCK; j++) for (let i = bi * BLOCK; i <= (bi + 1) * BLOCK; i++) {
        const n = j * W + i, sd = deep ? clear : inside(l.seg, X(i), Z(j));
        if (sd <= 0) {
          // Just outside the outline, over a sheet drawn before: the seam's groove, deepest at the outline.
          const lift = was[n] - LOBE.sink;
          if (sd > -LOBE.grooveWidth && lift > 0) { const t = 1 + sd / LOBE.grooveWidth; hs[n] = Math.min(hs[n], was[n] - Math.min(LOBE.grooveDepth, LOBE.grooveShare * lift) * t * t); }
          continue;
        }
        const [h, fl] = lobeHeight(l, sd, X(i), Z(j), Math.max(was[n], LOBE.sink));
        if (h > hs[n]) { hs[n] = h; who[n] = k; floored[n] = fl ? 1 : 0; }
      }
    }
  });
  const H = (i, j) => hs[clamp(j, 0, nz) * W + clamp(i, 0, nx)];
  // Each sample's normal once, from its neighbours' heights; every vertex on that sample reads it.
  const normals = new Float32Array(W * (nz + 1) * 3);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const gx = -(H(i + 1, j) - H(i - 1, j)) / (2 * STEP), gz = -(H(i, j + 1) - H(i, j - 1)) / (2 * STEP), r = 1 / Math.sqrt(gx * gx + 1 + gz * gz), n = (j * W + i) * 3;
    normals[n] = gx * r; normals[n + 1] = r; normals[n + 2] = gz * r;
  }
  const nrm = (i, j) => { const n = (clamp(j, 0, nz) * W + clamp(i, 0, nx)) * 3; return [normals[n], normals[n + 1], normals[n + 2]]; };
  const out = new Map();
  const quad = (mat, i0, j0, n) => {
    const list = out.get(mat) ?? out.set(mat, []).get(mat);
    // Diagonal along the more level pair, so a seam is cut cleanly.
    const flip = Math.abs(H(i0, j0) - H(i0 + n, j0 + n)) > Math.abs(H(i0 + n, j0) - H(i0, j0 + n));
    const i1 = i0 + n, j1 = j0 + n, put = (a, b) => { const k = (b * W + a) * 3; list.push(X(a), hs[b * W + a] - LOBE.sink, Z(b), normals[k], normals[k + 1], normals[k + 2], X(a), Z(b)); };
    if (flip) { put(i0, j0); put(i0, j1); put(i1, j0); put(i1, j0); put(i0, j1); put(i1, j1); }
    else { put(i0, j0); put(i1, j1); put(i1, j0); put(i0, j0); put(i0, j1); put(i1, j1); }
  };
  for (let j = 0; j < nz; j += BLOCK) for (let i = 0; i < nx; i += BLOCK) {
    // A block that is one plane of one lobe (or one hole's floor), one ring of samples round it included so its normals are that
    // plane's too and its edges meet the cells beside it without a crack, is two triangles; anything else is meshed cell by cell.
    const k0 = j * W + i, h0 = hs[k0], gx = H(i + 1, j) - h0, gz = H(i, j + 1) - h0;
    let level = h0 > 0;
    for (let b = -1; b <= BLOCK + 1 && level; b++) for (let a = -1; a <= BLOCK + 1 && level; a++) {
      const k = clamp(j + b, 0, nz) * W + clamp(i + a, 0, nx);
      level = Math.abs(hs[k] - (h0 + gx * (clamp(i + a, 0, nx) - i) + gz * (clamp(j + b, 0, nz) - j))) < PLANE_TOL && who[k] === who[k0] && floored[k] === floored[k0];
    }
    const matAt = (a, b) => { const k = Math.min(b, nz) * W + Math.min(a, nx); return floored[k] ? lobes[who[k]].hole.mat : lobes[who[k]].mat; };
    if (level) { quad(matAt(i, j), i, j, BLOCK); continue; }
    for (let b = 0; b < BLOCK; b++) for (let a = 0; a < BLOCK; a++) {
      const ci = i + a, cj = j + b, hmax = Math.max(H(ci, cj), H(ci + 1, cj), H(ci, cj + 1), H(ci + 1, cj + 1));
      if (hmax <= 0) continue;
      // The cell takes the material of its highest corner: a roll belongs to the lobe that rolls, a hole's floor only where all four corners are floor.
      const c00 = cj * W + ci, c10 = c00 + 1, c01 = c00 + W, c11 = c01 + 1;
      let kk = c00;
      for (const c of [c10, c01, c11]) if (hs[c] > hs[kk]) kk = c;
      quad(floored[c00] && floored[c10] && floored[c01] && floored[c11] ? lobes[who[kk]].hole.mat : lobes[who[kk]].mat, ci, cj, 1);
    }
  }
  // Cut gold: each square a thin plate on a lobe's face, following its slope. A square that would reach the roll, a rim, a hole or
  // another lobe is left out.
  const at = (x, z) => {
    const fi = clamp((x - x0) / STEP, 0, nx), fj = clamp((z - z0) / STEP, 0, nz), i = Math.min(Math.floor(fi), nx - 1), j = Math.min(Math.floor(fj), nz - 1), u = fi - i, v = fj - j;
    const r = Math.round(fi), q = Math.round(fj), n = q * W + r;
    return {h: H(i, j) * (1 - u) * (1 - v) + H(i + 1, j) * u * (1 - v) + H(i, j + 1) * (1 - u) * v + H(i + 1, j + 1) * u * v, n: nrm(r, q), k: who[n], f: floored[n]};
  };
  const tileV = [], T = KIRI_TILE.size, half = T / 2;
  lobes.forEach((l, li) => { for (const g of l.kiri) {
    const gx = cx + g.at[0], gz = cz + g.at[1], c = Math.cos(g.turn ?? KIRI_TILE.turn), s = Math.sin(g.turn ?? KIRI_TILE.turn);
    for (let r = 0; r < g.rows; r++) for (let q = 0; q < g.cols; q++) {
      if (g.drop?.includes(r * g.cols + q)) continue;
      const lx = (q - (g.cols - 1) / 2) * KIRI_TILE.pitch, lz = (r - (g.rows - 1) / 2) * KIRI_TILE.pitch, x = gx + c * lx - s * lz, z = gz + s * lx + c * lz;
      const co = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => [x + (c * a - s * b) * half, z + (s * a + c * b) * half]);
      const ok = [[x, z], ...co].every(([px, pz]) => { const p = at(px, pz); return p.k === li && !p.f && p.n[1] >= LOBE.flatEnough && inside(l.seg, px, pz) > l.lip * LOBE.kiriClear && !(l.hole && holeOut(l.hole, px, pz) < LOBE.rimWidth); });
      if (!ok) continue;
      const ys = co.map(([px, pz]) => at(px, pz).h - LOBE.sink + KIRI_TILE.lift);
      for (const k of [0, 1, 2, 0, 2, 3]) tileV.push(co[k][0], ys[k], co[k][1], 0, 1, 0, co[k][0], co[k][1]);
    }
  } });
  const mesh = [...out.entries()].map(([mat, vertices]) => ({mat, vertices}));
  if (tileV.length) mesh.push({mat: MAT.kirikane, vertices: tileV});
  const loops = outlines(hs, x0, z0, nx, nz, STEP).map(l => simplify(l, ROCK_FOOTPRINT.tol)).sort((a, b) => polyArea(b) - polyArea(a));
  const fills = loops.map(d => ({d, soft: ROCK_FOOTPRINT.soft, crisp: ROCK_FOOTPRINT.crisp}));
  const near = Math.max(...loops[0].map(q => q[1]));
  return [basePart(id, KIND.rock, spec0.layer ?? 1, BODY[spec0.body], [cx, near - ROCK_FOOTPRINT.back], {fills, mesh})];
}

/** The numbers of a cluster for the report: per lobe its width, depth, roll and thickness; and the cluster's own width and depth. */
export function rockStats(cx, cz, spec0) {
  const lobes = lobeFields(scaled(spec0), cx, cz), box = lobes.reduce((m, l) => [Math.min(m[0], l.box[0]), Math.min(m[1], l.box[1]), Math.max(m[2], l.box[2]), Math.max(m[3], l.box[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  return {width: +(box[2] - box[0]).toFixed(1), depth: +(box[3] - box[1]).toFixed(1), lobes: lobes.map(l => ({width: +(l.box[2] - l.box[0]).toFixed(1), depth: +(l.box[3] - l.box[1]).toFixed(1), lip: +l.lip.toFixed(2), thick: +l.thick.toFixed(2)}))};
}
