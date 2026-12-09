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
 * The drawing constants of a lobe, in lid units. M-numbers are the measurements of plan §5.1; where the real size is under what
 * the home view can show (about 2 units, vocab.js BLADE), the floor is used and the proportion given up.
 */
export const LOBE = Object.freeze({
  /** The roll's width as a share of the lobe's width (M6, M7c: about 5%). */
  lipShare: .065,
  /** The least roll that still catches the light at three times zoom. Wins over lipShare on every lobe narrower than lipMin / lipShare. */
  lipMin: 1.2,
  /** A lobe's thickness at its thick (upper) edge as a share of its width. M7a measures 6-8% on the photograph; the lid is seen
   * from higher up and the slope of a 7% sheet did not show at three times zoom, so it is drawn at 10% (plan §5.2, 2026-12-08). */
  thickShare: .1,
  /** The least thickness at the thick edge: under it a small lobe's roll is lost at the home view. Wins on every lobe narrower than thickMin / thickShare. */
  thickMin: 1.5,
  /** The thickness at the thin edge (the foot, since 2026-12-09) where it lies on the lid, as a share of the thick edge's (M7b: a quarter to a third); where it lies over a lobe drawn before it, it goes to nothing. */
  // 2026-12-09 (the user, circling a lobe on pagoda-bank: "這造型很明顯不對"): at .25 a lobe read as a wedge with a ridge along its
  // thick edge. Each lobe on rock-oblique.jpg is a nearly level face inside an even roll, so the face only leans a little.
  farShare: .8,
  /** How far the roll stands above the face just inside it as a share of the lobe's thickness there (M7c); even all round the outline (rock-oblique.jpg), not only at the thick side. */
  curl: .25,
  /** How far in from the outline the roll has fallen back to the face, in roll widths (M7c: a shallow hollow inside the roll). */
  curlSpan: 2.4,
  /** How far in from the outline the outer face of the roll rises, in roll widths. The roll is a rounded bead (rock-oblique.jpg), not a
   * cut wall: a wall that rises within one roll width stands steeper than the grid can draw and shows as a row of teeth (2026-12-09). */
  wallSpan: 1.6,
  /** How far the whole form sinks below the lid, so no edge stands free of the ground. */
  sink: .3,
  /** A hole's floor below the face, and the least it stays above what the lobe lies on (so the floor is never under it). */
  holeDepth: .45, holeFloorMin: .15,
  /** The raised rim round a hole (M4): its width, and its height over the face. */
  rimWidth: 1.3, rimHeight: .45,
  /** The slope of a hole's side, as the width over which it falls. */
  holeSide: .7,
  /** A cut-gold square is laid only where the face is this flat (the y of its normal) and clear of the roll (plan §5.2). Set by hand against farShare and thickShare (the steepest face of a small lobe leans about .1): move it when they move. */
  flatEnough: .99,
  /** How far in from the outline cut gold begins, in roll widths: past the bead's outer face (wallSpan) with a little clean edge (plan §5.2). Keep it above wallSpan. */
  kiriClear: 2,
});
/** The grid: `step` samples the roll (lipMin is a little over two steps); faces that are one plane are meshed in blocks of `block` cells. */
const STEP = .5, BLOCK = 4;
/** How many points a written outline is rounded into, per written point (a closed Catmull-Rom curve through the points). */
const ROUND = 3;
/** The way a lobe thickens unless its entry says otherwise: up the picture (-z), away from the viewer. The user, 2026-12-09:
 * "厚的應該是往上" (the thick side goes up); the night run had it toward the foot. */
const UP = [0, -1];
/** How far two samples of one plane may differ from it and still be meshed as one block (lid units). */
const PLANE_TOL = 1e-4;
const BODY = {olive: MAT.rockOlive, gold: MAT.rockGold, silver: MAT.rockSilver};
const FLOOR = {gold: MAT.hyomonGold, aogai: MAT.aogai};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** A quarter round: 0 at the edge, rising steeply, level at 1. */
const roll = t => t >= 1 ? 1 : t <= 0 ? 0 : Math.sqrt(1 - (1 - t) * (1 - t));
/** The bead's outer face: rises from the outline with a finite slope and rounds over into the face (a cosine shoulder). */
const bead = t => t >= 1 ? 1 : t <= 0 ? 0 : .5 - .5 * Math.cos(Math.PI * Math.sqrt(t));
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
/** The roll's rise over the face at s in from the outline: up with the roll, then back down over curlSpan roll widths. */
const curlAt = (s, lip) => s < lip ? roll(s / lip) : 1 - smooth((s - lip) / (lip * (LOBE.curlSpan - 1)));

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
 * The lobes of a cluster as fields, far to near. Each: its rounded outline, its bounds, its roll width, its thickness at the thick
 * edge, the way it thickens (lean) with the span of its outline along that way, and its hole.
 */
function lobeFields(spec, cx, cz) {
  return spec.lobes.map(l => {
    const d = rounded(l.d.map(([x, z]) => [x + cx, z + cz]));
    const xs = d.map(p => p[0]), zs = d.map(p => p[1]), box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    const w = box[2] - box[0], lean = l.lean ?? UP, ll = Math.hypot(lean[0], lean[1]), ux = lean[0] / ll, uz = lean[1] / ll;
    const along = d.map(p => p[0] * ux + p[1] * uz), a0 = Math.min(...along), a1 = Math.max(...along);
    const hole = l.hole && {x: l.hole.at[0] + cx, z: l.hole.at[1] + cz, rx: l.hole.r[0], rz: l.hole.r[1], c: Math.cos(l.hole.turn ?? 0), s: Math.sin(l.hole.turn ?? 0), mat: FLOOR[l.hole.fill]};
    if (l.hole && !hole.mat) throw new Error(`rock: unknown hole fill ${l.hole.fill}`);
    return {d, seg: segments(d), box, lip: Math.max(LOBE.lipMin, LOBE.lipShare * w), thick: Math.max(LOBE.thickMin, LOBE.thickShare * w), ux, uz, a0, span: Math.max(a1 - a0, 1e-6), hole, mat: BODY[l.mat ?? spec.body], kiri: l.kiri ?? []};
  });
}
/** How far (x, z) is outside a hole's edge (negative inside), in units: the ellipse's own measure times its smaller radius. */
function holeOut(h, x, z) {
  const u = (x - h.x) * h.c + (z - h.z) * h.s, v = -(x - h.x) * h.s + (z - h.z) * h.c;
  return (Math.hypot(u / h.rx, v / h.rz) - 1) * Math.min(h.rx, h.rz);
}
/** How far along its lean (x, z) lies on a lobe: 0 at its thin side, 1 at its thick side. */
const leanAt = (l, x, z) => clamp((x * l.ux + z * l.uz - l.a0) / l.span, 0, 1);
/**
 * One lobe's height at (x, z) laid over `under` (the height of what it lies on, never under the lid), given how far inside its
 * outline the point is (0 outside it), and whether the point is on its hole's floor.
 * @returns {[number, boolean]}
 */
function lobeHeight(l, s, x, z, under) {
  if (s <= 0) return [0, false];
  // The thickness grows from farShare of `thick` to all of it along the lean; the roll stands up only where the lobe is thick,
  // so the thin edge lies down on what is under it (M7b) and the thick edge ends in the roll (M7a, M7c).
  // Where the thin side lies over a lobe drawn before it, it goes down to nothing as that lobe stands higher, so no step stands
  // on the lobe under it (M7b). Written when the thin side was the far one; with the thin side at the foot (2026-12-09) it acts
  // only where a lobe's foot lies over another, and is kept so the change of direction moved one thing.
  const a = leanAt(l, x, z), edge = bead(s / (l.lip * LOBE.wallSpan)), far = LOBE.farShare * clamp(1 - (under - LOBE.sink) / l.thick, 0, 1);
  let rise = l.thick * (far + (1 - far) * a) * (edge + LOBE.curl * curlAt(s, l.lip)), floor = false;
  if (l.hole) {
    const o = holeOut(l.hole, x, z);
    if (o < 0) { const k = roll(-o / LOBE.holeSide); rise -= Math.max(0, Math.min(LOBE.holeDepth, rise - LOBE.holeFloorMin)) * k; floor = k >= 1; }
    else if (o < LOBE.rimWidth) rise += LOBE.rimHeight * Math.sin(Math.PI * o / LOBE.rimWidth) * edge;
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
 *          here. lean is the way the lobe thickens (default up the picture, -z). kiri is a small group of cut-gold squares on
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
    const was = hs.slice(), clear = l.lip * Math.max(LOBE.curlSpan, LOBE.wallSpan); // past both the bead and its hollow the height no longer depends on s
    const bi0 = Math.max(0, Math.floor((l.box[0] - x0) / side)), bi1 = Math.min(nx / BLOCK, Math.ceil((l.box[2] - x0) / side)), bj0 = Math.max(0, Math.floor((l.box[1] - z0) / side)), bj1 = Math.min(nz / BLOCK, Math.ceil((l.box[3] - z0) / side));
    const cw = bi1 - bi0 + 1, corner = new Float32Array(cw * (bj1 - bj0 + 1));
    for (let bj = bj0; bj <= bj1; bj++) for (let bi = bi0; bi <= bi1; bi++) corner[(bj - bj0) * cw + bi - bi0] = inside(l.seg, X(bi * BLOCK), Z(bj * BLOCK));
    for (let bj = bj0; bj < bj1; bj++) for (let bi = bi0; bi < bi1; bi++) {
      const c = (bj - bj0) * cw + bi - bi0, q = [corner[c], corner[c + 1], corner[c + cw], corner[c + cw + 1]];
      if (Math.max(...q) < -far) continue;
      const deep = Math.min(...q) > clear + far;
      for (let j = bj * BLOCK; j <= (bj + 1) * BLOCK; j++) for (let i = bi * BLOCK; i <= (bi + 1) * BLOCK; i++) {
        const n = j * W + i, [h, fl] = lobeHeight(l, deep ? clear : inside(l.seg, X(i), Z(j)), X(i), Z(j), Math.max(was[n], LOBE.sink));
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
