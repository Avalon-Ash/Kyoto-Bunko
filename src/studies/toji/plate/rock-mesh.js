// Lobed rock: the rock of takamaki-e rockwork (docs/plans/2026-12-06-rocks-v4.md §2, §5; ADR 0032 when the pilot ward passes).
// A cluster is a handful of lobes, each a silhouette seen from the front and laid flat on the lid like the pines: its foot toward
// the viewer (+z), its top away (-z). A lobe is a thin slab: a flat top and one rolled lip round its outline. The roundness is in
// the outline and in the lit lip, never in the height (the bun of 2026-11-16 was a dome: the whole of it sloped; here only the lip
// does). A lobe listed later lies over the ones before it, one tier higher, so its lip stands on their tops and the seam between
// two lobes is the shade under that lip (light, not paint). Holes are sunk in a lobe's top inside a raised rim and floored with
// flat gold or blue shell; cut gold lies in small uneven groups on the flat tops only.
// Everything a cluster is (outlines, order, holes, cut gold) is written by hand in the ward's file; only the surface is computed here.
// Pure geometry. Returns one plate part per cluster (`mesh` + `fills`), named rock-<id> like the crags it replaces.
import {MAT} from './mat.js';
import {KIND, basePart} from './vocab.js';
import {KIRI_TILE, outlines, polyArea, simplify} from './rock-common.js';

/**
 * The drawing constants of a lobe, in lid units. M-numbers are the measurements of plan §5.1; where the real size is under what
 * the home view can show (about 2 units, vocab.js BLADE), the floor is used and the proportion given up.
 */
export const LOBE = Object.freeze({
  /** The lip's width as a share of the lobe's width (M6: about 5%). */
  lipShare: .05,
  /** The least lip that still catches the light at three times zoom. Wins over lipShare on every lobe narrower than lipMin / lipShare. */
  lipMin: 1.2,
  /** The height of a lobe's top over what it lies on: the lid, or the lobes under it (M7: 5-8% of a large lobe, one value for a cluster). */
  wall: .6,
  /** How much higher a lobe's top is than the highest lobe it lies over: the step that shows where its lip stands on the one behind. Under wall, so a cluster of four tiers stays a relief. */
  tierRise: .3,
  /** How far the whole form sinks below the lid, so no edge stands free of the ground. */
  sink: .3,
  /** A hole's floor below its lobe's top, and the least it stays above the lid (so the floor is never under the ground). Depends on wall. */
  holeDepth: .45, holeFloorMin: .15,
  /** The raised rim round a hole (M4): its width, and its height over the lobe's top. */
  rimWidth: 1.1, rimHeight: .2,
  /** The slope of a hole's side, as the width over which it falls. */
  holeSide: .7,
  /** A cut-gold square is laid only where the face is this flat (the y of its normal): on the tops, never on a lip (plan §5.2). */
  flatEnough: .995,
});
/** The grid: `step` samples the lip (lipMin is a little over two steps); flat tops are meshed in blocks of `block` cells. */
const STEP = .5, BLOCK = 4;
/** How many points a written outline is rounded into, per written point (a closed Catmull-Rom curve through the points). */
const ROUND = 3;
const BODY = {olive: MAT.rockOlive, gold: MAT.rockGold, silver: MAT.rockSilver};
const FLOOR = {gold: MAT.hyomonGold, aogai: MAT.aogai};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
/** A quarter round: 0 at the edge, rising steeply, level at 1. */
const roll = t => t >= 1 ? 1 : t <= 0 ? 0 : Math.sqrt(1 - (1 - t) * (1 - t));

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
/** How far (x, z) lies inside the closed outline d: positive inside, negative outside. */
function inside(d, x, z) {
  let best = Infinity, odd = false;
  for (let i = 0, j = d.length - 1; i < d.length; j = i++) {
    const a = d[j], b = d[i], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, t = l2 > 1e-12 ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1) : 0;
    best = Math.min(best, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz));
    if ((a[1] > z) !== (b[1] > z) && x < a[0] + (z - a[1]) / (b[1] - a[1]) * dx) odd = !odd;
  }
  return odd ? best : -best;
}

/** spec.scale (default 1) enlarges a cluster's plan (outlines, holes, the places of the cut gold), never its heights or its lip. */
function scaled(spec) {
  const k = spec.scale ?? 1, xz = ([x, z]) => [x * k, z * k];
  if (k === 1) return spec;
  return {...spec, lobes: spec.lobes.map(l => ({...l, d: l.d.map(xz), hole: l.hole && {...l.hole, at: xz(l.hole.at), r: xz(l.hole.r)}, kiri: l.kiri?.map(g => ({...g, at: xz(g.at)}))}))};
}

/**
 * The lobes of a cluster as fields, far to near. Each: its rounded outline, its bounds, the height of its top and of what it lies
 * on (its tier: one above the highest lobe before it that it overlaps), and its hole.
 */
function lobeFields(spec, cx, cz) {
  const lobes = [];
  for (const l of spec.lobes) {
    const d = rounded(l.d.map(([x, z]) => [x + cx, z + cz]));
    const xs = d.map(p => p[0]), zs = d.map(p => p[1]), box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    const under = lobes.filter(o => o.box[0] < box[2] && box[0] < o.box[2] && o.box[1] < box[3] && box[1] < o.box[3] && (d.some(p => inside(o.d, p[0], p[1]) > 0) || o.d.some(p => inside(d, p[0], p[1]) > 0)));
    const tier = under.length ? Math.max(...under.map(o => o.tier)) + 1 : 0;
    const top = LOBE.sink + LOBE.wall + LOBE.tierRise * tier, lip = Math.max(LOBE.lipMin, LOBE.lipShare * (box[2] - box[0]));
    const hole = l.hole && {x: l.hole.at[0] + cx, z: l.hole.at[1] + cz, rx: l.hole.r[0], rz: l.hole.r[1], c: Math.cos(l.hole.turn ?? 0), s: Math.sin(l.hole.turn ?? 0), mat: FLOOR[l.hole.fill], depth: Math.min(LOBE.holeDepth, top - LOBE.sink - LOBE.holeFloorMin)};
    if (l.hole && !hole.mat) throw new Error(`rock: unknown hole fill ${l.hole.fill}`);
    lobes.push({d, box, tier, top, lip, hole, mat: BODY[l.mat ?? spec.body], kiri: l.kiri ?? []});
  }
  return lobes;
}
/** How far (x, z) is outside a hole's edge (negative inside), in units: the ellipse's own measure times its smaller radius. */
function holeOut(h, x, z) {
  const u = (x - h.x) * h.c + (z - h.z) * h.s, v = -(x - h.x) * h.s + (z - h.z) * h.c;
  return (Math.hypot(u / h.rx, v / h.rz) - 1) * Math.min(h.rx, h.rz);
}
/**
 * One lobe's height at (x, z), given how far inside its outline the point is (0 outside it), and whether the point is on its hole's floor.
 * @returns {[number, boolean]}
 */
function lobeHeight(l, s, x, z) {
  if (s <= 0) return [0, false];
  let h = l.top * roll(s / l.lip), floor = false;
  if (l.hole) {
    const o = holeOut(l.hole, x, z);
    if (o < 0) { const k = roll(-o / LOBE.holeSide); h -= l.hole.depth * k; floor = k >= 1; }
    else if (o < LOBE.rimWidth) h += LOBE.rimHeight * Math.sin(Math.PI * o / LOBE.rimWidth) * roll(s / l.lip);
  }
  return [h, floor];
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
 *   lobes  [{d: [[dx, dz]...], mat?, hole?: {at: [dx, dz], r: [rx, rz], turn?, fill: 'gold' | 'aogai'},
 *            kiri?: [{at: [dx, dz], cols, rows, turn?, drop?: number[]}]}]
 *          far to near: a later lobe lies over an earlier one. d is the lobe's own outline, written point by point and rounded
 *          here. kiri is a small group of cut-gold squares on that lobe's top; drop lists the squares of the group left out
 *          (row * cols + col), so a group is uneven. A side cluster (a few lobes set apart) is written in the same list.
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
  // The surface is the highest lobe at each point: a lobe over another shows its lip from the lower one's top upward.
  // The inside distance changes by no more than the distance moved, so a block whose corners are all deeper inside than the lip
  // (or farther outside) by the block's half diagonal is level top (or nothing) throughout: only the blocks on an outline are measured.
  const side = STEP * BLOCK, far = side * Math.SQRT1_2 + 1e-6;
  lobes.forEach((l, k) => {
    const bi0 = Math.max(0, Math.floor((l.box[0] - x0) / side)), bi1 = Math.min(nx / BLOCK, Math.ceil((l.box[2] - x0) / side)), bj0 = Math.max(0, Math.floor((l.box[1] - z0) / side)), bj1 = Math.min(nz / BLOCK, Math.ceil((l.box[3] - z0) / side));
    const cw = bi1 - bi0 + 1, corner = new Float32Array(cw * (bj1 - bj0 + 1));
    for (let bj = bj0; bj <= bj1; bj++) for (let bi = bi0; bi <= bi1; bi++) corner[(bj - bj0) * cw + bi - bi0] = inside(l.d, X(bi * BLOCK), Z(bj * BLOCK));
    for (let bj = bj0; bj < bj1; bj++) for (let bi = bi0; bi < bi1; bi++) {
      const c = (bj - bj0) * cw + bi - bi0, q = [corner[c], corner[c + 1], corner[c + cw], corner[c + cw + 1]];
      if (Math.max(...q) < -far) continue;
      const deep = Math.min(...q) > l.lip + far;
      for (let j = bj * BLOCK; j <= (bj + 1) * BLOCK; j++) for (let i = bi * BLOCK; i <= (bi + 1) * BLOCK; i++) {
        const [h, fl] = lobeHeight(l, deep ? l.lip : inside(l.d, X(i), Z(j)), X(i), Z(j));
        if (h > hs[j * W + i]) { hs[j * W + i] = h; who[j * W + i] = k; floored[j * W + i] = fl ? 1 : 0; }
      }
    }
  });
  const H = (i, j) => hs[clamp(j, 0, nz) * W + clamp(i, 0, nx)];
  const nrm = (i, j) => unit([-(H(i + 1, j) - H(i - 1, j)) / (2 * STEP), 1, -(H(i, j + 1) - H(i, j - 1)) / (2 * STEP)]);
  const out = new Map();
  const quad = (mat, i0, j0, n) => {
    const list = out.get(mat) ?? out.set(mat, []).get(mat);
    // Diagonal along the more level pair, so a seam is cut cleanly.
    const flip = Math.abs(H(i0, j0) - H(i0 + n, j0 + n)) > Math.abs(H(i0 + n, j0) - H(i0, j0 + n));
    const tris = flip ? [[[i0, j0], [i0, j0 + n], [i0 + n, j0]], [[i0 + n, j0], [i0, j0 + n], [i0 + n, j0 + n]]] : [[[i0, j0], [i0 + n, j0 + n], [i0 + n, j0]], [[i0, j0], [i0, j0 + n], [i0 + n, j0 + n]]];
    for (const t of tris) for (const [a, b] of t) { const m = nrm(a, b); list.push(X(a), H(a, b) - LOBE.sink, Z(b), m[0], m[1], m[2], X(a), Z(b)); }
  };
  for (let j = 0; j < nz; j += BLOCK) for (let i = 0; i < nx; i += BLOCK) {
    // A block that is one level top of one lobe (or one hole's floor) is two triangles; anything else is meshed cell by cell.
    const k0 = j * W + i, h0 = hs[k0];
    let level = h0 > 0;
    for (let b = -1; b <= BLOCK + 1 && level; b++) for (let a = -1; a <= BLOCK + 1 && level; a++) { const k = clamp(j + b, 0, nz) * W + clamp(i + a, 0, nx); level = Math.abs(hs[k] - h0) < 1e-6 && who[k] === who[k0] && floored[k] === floored[k0]; }
    const matAt = (a, b) => { const k = Math.min(b, nz) * W + Math.min(a, nx); return floored[k] ? lobes[who[k]].hole.mat : lobes[who[k]].mat; };
    if (level) { quad(matAt(i, j), i, j, BLOCK); continue; }
    for (let b = 0; b < BLOCK; b++) for (let a = 0; a < BLOCK; a++) {
      const ci = i + a, cj = j + b, hmax = Math.max(H(ci, cj), H(ci + 1, cj), H(ci, cj + 1), H(ci + 1, cj + 1));
      if (hmax <= 0) continue;
      // The cell takes the material of its highest corner: a lip belongs to the lobe that rolls, a hole's floor only where all four corners are floor.
      const corners = [[ci, cj], [ci + 1, cj], [ci, cj + 1], [ci + 1, cj + 1]], hi = corners.reduce((m, c) => H(c[0], c[1]) > H(m[0], m[1]) ? c : m), kk = hi[1] * W + hi[0];
      quad(corners.every(c => floored[c[1] * W + c[0]]) ? lobes[who[kk]].hole.mat : lobes[who[kk]].mat, ci, cj, 1);
    }
  }
  // Cut gold: each square a thin plate on a flat top. A square that would lie on a lip, a rim or another lobe is left out.
  const surf = (x, z) => { const i = clamp(Math.round((x - x0) / STEP), 0, nx), j = clamp(Math.round((z - z0) / STEP), 0, nz); return {h: hs[j * W + i], n: nrm(i, j), k: who[j * W + i], f: floored[j * W + i]}; };
  const tileV = [], T = KIRI_TILE.size, half = T / 2;
  lobes.forEach((l, li) => { for (const g of l.kiri) {
    const gx = cx + g.at[0], gz = cz + g.at[1], c = Math.cos(g.turn ?? .3), s = Math.sin(g.turn ?? .3);
    for (let r = 0; r < g.rows; r++) for (let q = 0; q < g.cols; q++) {
      if (g.drop?.includes(r * g.cols + q)) continue;
      const lx = (q - (g.cols - 1) / 2) * KIRI_TILE.pitch, lz = (r - (g.rows - 1) / 2) * KIRI_TILE.pitch, x = gx + c * lx - s * lz, z = gz + s * lx + c * lz;
      const co = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => [x + (c * a - s * b) * half, z + (s * a + c * b) * half]);
      if (![[x, z], ...co].every(([px, pz]) => { const p = surf(px, pz); return p.k === li && !p.f && p.n[1] >= LOBE.flatEnough && Math.abs(p.h - l.top) < 1e-3; })) continue;
      const y = l.top - LOBE.sink + KIRI_TILE.lift;
      for (const k of [0, 1, 2, 0, 2, 3]) tileV.push(co[k][0], y, co[k][1], 0, 1, 0, co[k][0], co[k][1]);
    }
  } });
  const mesh = [...out.entries()].map(([mat, vertices]) => ({mat, vertices}));
  if (tileV.length) mesh.push({mat: MAT.kirikane, vertices: tileV});
  const loops = outlines(hs, x0, z0, nx, nz, STEP).map(l => simplify(l, .22)).sort((a, b) => polyArea(b) - polyArea(a));
  const fills = loops.map(d => ({d, soft: .35, crisp: .7}));
  const near = Math.max(...loops[0].map(q => q[1]));
  return [basePart(id, KIND.rock, spec0.layer ?? 1, BODY[spec0.body], [cx, near - 2], {fills, mesh})];
}

/** The numbers of a cluster for the report: per lobe its width, depth and tier; and the cluster's own width and depth. */
export function rockStats(cx, cz, spec0) {
  const lobes = lobeFields(scaled(spec0), cx, cz), box = lobes.reduce((m, l) => [Math.min(m[0], l.box[0]), Math.min(m[1], l.box[1]), Math.max(m[2], l.box[2]), Math.max(m[3], l.box[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  return {width: +(box[2] - box[0]).toFixed(1), depth: +(box[3] - box[1]).toFixed(1), lobes: lobes.map(l => ({width: +(l.box[2] - l.box[0]).toFixed(1), depth: +(l.box[3] - l.box[1]).toFixed(1), tier: l.tier, lip: +l.lip.toFixed(2)}))};
}
