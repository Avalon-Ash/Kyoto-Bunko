// Lobed rock as shishiai togidashi maki-e (docs/plans/2026-12-06-rocks-v4.md §5.2; the user's brief of 2026-12-10: "不是將一張岩石
// 圖案變成立體，而是在一幅平面蒔繪中，選擇性地賦予局部紋樣實體高度"). A cluster is written in the ward's file as two masks, set down
// apart and never derived one from the other:
//   lobes   the pattern: each lobe's outline drawn on the lacquer, with its powder, its seams, its cut gold and its inlays. It lies
//           at Z = 0, the togidashi plane, one plane with the lid. The pattern never turns into height.
//   raises  the nikuage: the few places where the real piece is built up (traced off rock-front.jpg, read on rock-oblique.jpg).
//           Each rises from Z = 0 at its own outline, easing up over a transition whose width wanders round it, to a low top
//           with one swell. Raises are not stacked: where two meet the higher one holds.
// Inlays are their own (a lobe's `hole`): one set into a raise sits in a shallow seat of uneven edge; one on the plane is flush,
// a change of material only.
// The mesh carries the whole plane under the pattern (coplanar, a hair over the lid so the two never fight) with the raises on it.
// Pure geometry. Returns one plate part per cluster (`mesh` + `fills`), named rock-<id> like the crags it replaces.
import {MAT} from './mat.js';
import {KIND, basePart} from './vocab.js';
import {KIRI_TILE, ROCK_FOOTPRINT, outlines, polyArea, simplify} from './rock-common.js';

/** The pattern's outlines: how far a written outline moves in and out (share of the lobe's width) and the wavelength of that
 * (lid units): the cloud-head notches of the drawing. */
export const PATTERN = Object.freeze({wave: .045, waveLength: 9});
/**
 * The raises, in lid units. Heights are written per raise in the ward's file (never scaled with the plan).
 *   ease, easeSpread  how far in from its outline a raise reaches its top, as a share of its half-width, and how far that share
 *                     wanders round the outline (both ways): here it climbs at once, there it slopes long into the plane.
 *   swell, swellRadius  the top is not level: one swell (this share of the height) round the raise's peak, this share of its half-width across.
 *   drift             the wavelength of the wandering (lid units).
 *   lift              how far the plane stands over the lid, so the two surfaces never fight; it is not a height of the drawing.
 */
export const RAISE = Object.freeze({ease: .45, easeSpread: .5, swell: .2, swellRadius: .6, drift: 14, lift: .03});
/** An inlay set into a raise: the seat's depth (never more than seatShare of the raise there), the width its side falls over,
 * and how far its edge wanders (share of its radius), so it is a pocket in the lacquer, not a jeweller's setting. */
export const SEAT = Object.freeze({depth: .3, seatShare: .5, side: .6, wander: .18});
/** Cut gold is laid only where the surface is this flat (the y of its normal) and this far in from the lobe's outline (lid units). */
const KIRI_FLAT = .985, KIRI_EDGE = 1.5;
/** The grid: samples `step` apart; a block of `block` cells that is one plane is meshed as two triangles. */
const STEP = .5, BLOCK = 4;
/** How many points a written outline is rounded into, per written point (a closed Catmull-Rom curve through the points). */
const ROUND = 3;
/** How far two samples of one plane may differ from it and still be meshed as one block (lid units). */
const PLANE_TOL = .02;
const BODY = {olive: MAT.rockOlive, gold: MAT.rockGold, silver: MAT.rockSilver};
const FLOOR = {gold: MAT.hyomonGold, aogai: MAT.aogai};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
/** A seeded number in [0, 1). */
const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/**
 * A slow field in [-1, 1] over the lid: three waves of one length in three seeded directions, their terms reckoned once.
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
  const n = d.length, f = driftField(seed, PATTERN.waveLength);
  return d.map(([x, z], i) => {
    const [ax, az] = d[(i + n - 1) % n], [bx, bz] = d[(i + 1) % n], l = Math.hypot(bx - ax, bz - az) || 1, m = amp * f(x, z);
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
const boxOf = d => [Math.min(...d.map(p => p[0])), Math.min(...d.map(p => p[1])), Math.max(...d.map(p => p[0])), Math.max(...d.map(p => p[1]))];

/** spec.scale (default 1) enlarges a cluster's plan (outlines, inlays, the places of the cut gold and of the peaks), never its heights. */
function scaled(spec) {
  const k = spec.scale ?? 1, xz = ([x, z]) => [x * k, z * k];
  if (k === 1) return spec;
  return {...spec,
    lobes: spec.lobes.map(l => ({...l, d: l.d.map(xz), hole: l.hole && {...l.hole, at: xz(l.hole.at), r: xz(l.hole.r)}, kiri: l.kiri?.map(g => ({...g, at: xz(g.at)}))})),
    raises: spec.raises?.map(r => ({...r, d: r.d.map(xz), peak: r.peak && xz(r.peak)}))};
}

/** The pattern: per lobe its outline (the written one given its notches, then rounded), bounds, material, inlay and cut gold. */
function lobeFields(spec, cx, cz) {
  return spec.lobes.map((l, k) => {
    const seed = k * 13.7 + cx * .37 + cz * .11, raw = l.d.map(([x, z]) => [x + cx, z + cz]), b0 = boxOf(raw);
    const d = rounded(notched(raw, PATTERN.wave * (b0[2] - b0[0]), seed));
    const hole = l.hole && {x: l.hole.at[0] + cx, z: l.hole.at[1] + cz, rx: l.hole.r[0], rz: l.hole.r[1], c: Math.cos(l.hole.turn ?? 0), s: Math.sin(l.hole.turn ?? 0),
      mat: FLOOR[l.hole.fill], set: !!l.hole.set};
    if (l.hole && !hole.mat) throw new Error(`rock: unknown hole fill ${l.hole.fill}`);
    if (hole) hole.wander = driftField(hole.x * 3.1 + hole.z, Math.min(hole.rx, hole.rz) * 1.4);
    return {d, seg: segments(d), box: boxOf(d), hole, mat: BODY[l.mat ?? spec.body], kiri: l.kiri ?? []};
  });
}
/** The nikuage: per raise its outline (rounded), bounds, half-width, height, peak, and the wandering of its transition. */
function raiseFields(spec, cx, cz) {
  return (spec.raises ?? []).map((r, k) => {
    const d = rounded(r.d.map(([x, z]) => [x + cx, z + cz])), box = boxOf(d), seg = segments(d);
    if (!(r.h > 0)) throw new Error(`rock: raise ${k} needs a height`);
    // Its half-width: how deep its outline's inside reaches (the inside distance at the middle of its box, never under a step).
    const half = Math.max(STEP, inside(seg, (box[0] + box[2]) / 2, (box[1] + box[3]) / 2), Math.min(box[2] - box[0], box[3] - box[1]) / 4);
    const seed = 50 + k * 7.3 + cx * .21 + cz * .13;
    const peak = r.peak ? [r.peak[0] + cx, r.peak[1] + cz] : [box[0] + (box[2] - box[0]) * (.25 + .5 * hash(seed, 1)), box[1] + (box[3] - box[1]) * (.25 + .5 * hash(seed, 2))];
    return {d, seg, box, half, h: r.h, peak, easeAt: driftField(seed, RAISE.drift)};
  });
}
/** How far (x, z) is outside an inlay's edge (negative inside), in units, its edge wandering. */
function holeOut(h, x, z) {
  const u = (x - h.x) * h.c + (z - h.z) * h.s, v = -(x - h.x) * h.s + (z - h.z) * h.c, r = Math.min(h.rx, h.rz);
  return (Math.hypot(u / h.rx, v / h.rz) - 1) * r - SEAT.wander * r * h.wander(x, z);
}
/** One raise's height at (x, z), s in from its outline. */
function raiseHeight(r, s, x, z) {
  if (s <= 0) return 0;
  const w = r.half * RAISE.ease * (1 + RAISE.easeSpread * r.easeAt(x, z)), q = Math.hypot(x - r.peak[0], z - r.peak[1]) / (r.half * RAISE.swellRadius);
  return r.h * (1 - RAISE.swell + RAISE.swell * Math.exp(-q * q)) * smooth(s / w);
}

/**
 * The field of a cluster: per sample of its grid the height over the plane (0 on the plane), the lobe whose pattern holds it
 * (-1 off the pattern), and whether it is an inlay's floor. Read by meshRock and by the checking tools (gray model, height map).
 */
export function rockField(cx, cz, spec0) {
  const spec = scaled(spec0), lobes = lobeFields(spec, cx, cz), raises = raiseFields(spec, cx, cz);
  const boxes = [...lobes, ...raises].map(f => f.box), pad = STEP * 2;
  const x0 = Math.min(...boxes.map(b => b[0])) - pad, z0 = Math.min(...boxes.map(b => b[1])) - pad;
  const nx = Math.ceil((Math.max(...boxes.map(b => b[2])) + pad - x0) / (STEP * BLOCK)) * BLOCK, nz = Math.ceil((Math.max(...boxes.map(b => b[3])) + pad - z0) / (STEP * BLOCK)) * BLOCK;
  const W = nx + 1, N = W * (nz + 1), hs = new Float32Array(N), who = new Int16Array(N).fill(-1), floored = new Uint8Array(N);
  const X = i => x0 + i * STEP, Z = j => z0 + j * STEP, side = STEP * BLOCK, far = side * Math.SQRT1_2 + 1e-6;
  // Walk an outline's blocks: a block whose corners all lie deeper than `deep` (or all outside by the half diagonal) needs no
  // distance per sample, since the inside distance changes by no more than the distance moved.
  const walk = (f, deep, visit) => {
    const bi0 = Math.max(0, Math.floor((f.box[0] - x0) / side)), bi1 = Math.min(nx / BLOCK, Math.ceil((f.box[2] - x0) / side));
    const bj0 = Math.max(0, Math.floor((f.box[1] - z0) / side)), bj1 = Math.min(nz / BLOCK, Math.ceil((f.box[3] - z0) / side));
    const cw = bi1 - bi0 + 1, corner = new Float32Array(cw * (bj1 - bj0 + 1));
    for (let bj = bj0; bj <= bj1; bj++) for (let bi = bi0; bi <= bi1; bi++) corner[(bj - bj0) * cw + bi - bi0] = inside(f.seg, X(bi * BLOCK), Z(bj * BLOCK));
    for (let bj = bj0; bj < bj1; bj++) for (let bi = bi0; bi < bi1; bi++) {
      const c = (bj - bj0) * cw + bi - bi0, q = [corner[c], corner[c + 1], corner[c + cw], corner[c + cw + 1]];
      if (Math.max(...q) < -far) continue;
      const isDeep = Math.min(...q) > deep + far;
      for (let j = bj * BLOCK; j <= (bj + 1) * BLOCK; j++) for (let i = bi * BLOCK; i <= (bi + 1) * BLOCK; i++) visit(j * W + i, isDeep ? deep : inside(f.seg, X(i), Z(j)), X(i), Z(j));
    }
  };
  // The pattern: a later lobe holds a sample over an earlier one.
  // (a block wholly inside is visited with s = STEP: only its sign is read)
  lobes.forEach((l, k) => walk(l, STEP, (n, s) => { if (s > 0) who[n] = k; }));
  // The raises: past the widest transition the height no longer depends on s.
  for (const r of raises) {
    const deep = r.half * RAISE.ease * (1 + RAISE.easeSpread);
    walk(r, deep, (n, s, x, z) => { const h = raiseHeight(r, s, x, z); if (h > hs[n]) hs[n] = h; });
  }
  // Inlays: on the plane a flush change of material; in a raise a shallow seat.
  lobes.forEach((l, k) => {
    const h = l.hole;
    if (!h) return;
    const R = Math.max(h.rx, h.rz) * (1 + SEAT.wander) + SEAT.side, i0 = Math.max(0, Math.floor((h.x - R - x0) / STEP)), i1 = Math.min(nx, Math.ceil((h.x + R - x0) / STEP));
    const j0 = Math.max(0, Math.floor((h.z - R - z0) / STEP)), j1 = Math.min(nz, Math.ceil((h.z + R - z0) / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const n = j * W + i, o = holeOut(h, X(i), Z(j));
      if (o >= 0 || who[n] !== k) continue;
      if (h.set) hs[n] -= Math.min(SEAT.depth, SEAT.seatShare * hs[n]) * smooth(-o / SEAT.side);
      floored[n] = 1;
    }
  });
  return {lobes, raises, hs, who, floored, x0, z0, nx, nz, step: STEP};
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
 * A cluster. spec:
 *   body    'olive' | 'gold' | 'silver': the powder of its lobes (one leads a cluster)
 *   lobes   the pattern, far to near (a later lobe holds what it covers): [{d: [[dx, dz]...], mat?, hole?: {at, r: [rx, rz], turn?,
 *           fill: 'gold' | 'aogai', set?: true when it is set into a raise}, kiri?: [{at, cols, rows, turn?, drop?: number[]}]}].
 *           d is written point by point and given its notches and rounded here.
 *   raises  the nikuage: [{d: [[dx, dz]...], h, peak?: [dx, dz]}], written apart from the lobes (never a lobe's outline copied).
 *   scale   enlarges the plan
 */
export function meshRock(id, cx, cz, spec0) {
  if (typeof id !== 'string' || !id) throw new Error(`meshRock: invalid id ${id}`);
  if (![cx, cz].every(Number.isFinite) || !spec0.lobes?.length || !BODY[spec0.body]) throw new Error(`meshRock(${id}): invalid parameters`);
  const {lobes, hs, who, floored, x0, z0, nx, nz} = rockField(cx, cz, spec0), W = nx + 1;
  const X = i => x0 + i * STEP, Z = j => z0 + j * STEP;
  const H = (i, j) => hs[clamp(j, 0, nz) * W + clamp(i, 0, nx)];
  const on = n => who[n] >= 0 || hs[n] > 0;
  // Each sample's normal once, from its neighbours' heights; every vertex on that sample reads it.
  const normals = new Float32Array(W * (nz + 1) * 3);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const gx = -(H(i + 1, j) - H(i - 1, j)) / (2 * STEP), gz = -(H(i, j + 1) - H(i, j - 1)) / (2 * STEP), r = 1 / Math.sqrt(gx * gx + 1 + gz * gz), n = (j * W + i) * 3;
    normals[n] = gx * r; normals[n + 1] = r; normals[n + 2] = gz * r;
  }
  const nrm = (i, j) => { const n = (clamp(j, 0, nz) * W + clamp(i, 0, nx)) * 3; return [normals[n], normals[n + 1], normals[n + 2]]; };
  const matOf = n => floored[n] ? lobes[who[n]].hole.mat : lobes[Math.max(0, who[n])].mat;
  const out = new Map();
  const quad = (mat, i0, j0, n) => {
    const list = out.get(mat) ?? out.set(mat, []).get(mat);
    const flip = Math.abs(H(i0, j0) - H(i0 + n, j0 + n)) > Math.abs(H(i0 + n, j0) - H(i0, j0 + n));
    const i1 = i0 + n, j1 = j0 + n, put = (a, b) => { const k = (b * W + a) * 3; list.push(X(a), hs[b * W + a] + RAISE.lift, Z(b), normals[k], normals[k + 1], normals[k + 2], X(a), Z(b)); };
    if (flip) { put(i0, j0); put(i0, j1); put(i1, j0); put(i1, j0); put(i0, j1); put(i1, j1); }
    else { put(i0, j0); put(i1, j1); put(i1, j0); put(i0, j0); put(i0, j1); put(i1, j1); }
  };
  for (let j = 0; j < nz; j += BLOCK) for (let i = 0; i < nx; i += BLOCK) {
    // A block that is one plane of one material, one ring of samples round it included (so its normals are that plane's and its
    // edges meet the cells beside it), all on the pattern, is two triangles; anything else is meshed cell by cell.
    const k0 = j * W + i, h0 = hs[k0], gx = H(i + 1, j) - h0, gz = H(i, j + 1) - h0, m0 = on(k0) ? matOf(k0) : -1;
    let level = m0 >= 0;
    for (let b = -1; b <= BLOCK + 1 && level; b++) for (let a = -1; a <= BLOCK + 1 && level; a++) {
      const ii = clamp(i + a, 0, nx), jj = clamp(j + b, 0, nz), k = jj * W + ii;
      level = on(k) && Math.abs(hs[k] - (h0 + gx * (ii - i) + gz * (jj - j))) < PLANE_TOL && matOf(k) === m0;
    }
    if (level) { quad(m0, i, j, BLOCK); continue; }
    for (let b = 0; b < BLOCK; b++) for (let a = 0; a < BLOCK; a++) {
      const ci = i + a, cj = j + b, c = [cj * W + ci, cj * W + ci + 1, (cj + 1) * W + ci, (cj + 1) * W + ci + 1];
      if (!c.some(on)) continue;
      // The cell takes the material of its highest corner on the pattern; an inlay's floor only where all four corners are floor.
      const lit = c.filter(on);
      let kk = lit[0];
      for (const q of lit) if (hs[q] > hs[kk]) kk = q;
      quad(c.every(q => floored[q]) ? matOf(c[0]) : lobes[Math.max(0, who[kk])].mat, ci, cj, 1);
    }
  }
  // Cut gold: each square a thin plate on a lobe's face, following its slope; a square that would reach the lobe's outline, an
  // inlay or another lobe is left out. (Phase 2 of the brief replaces it.)
  const at = (x, z) => {
    const fi = clamp((x - x0) / STEP, 0, nx), fj = clamp((z - z0) / STEP, 0, nz), i = Math.min(Math.floor(fi), nx - 1), j = Math.min(Math.floor(fj), nz - 1), u = fi - i, v = fj - j;
    const r = Math.round(fi), q = Math.round(fj), n = q * W + r;
    return {h: H(i, j) * (1 - u) * (1 - v) + H(i + 1, j) * u * (1 - v) + H(i, j + 1) * (1 - u) * v + H(i + 1, j + 1) * u * v, n: nrm(r, q), k: who[n], f: floored[n]};
  };
  const tileV = [], half = KIRI_TILE.size / 2;
  lobes.forEach((l, li) => { for (const g of l.kiri) {
    const gx = cx + g.at[0], gz = cz + g.at[1], c = Math.cos(g.turn ?? KIRI_TILE.turn), s = Math.sin(g.turn ?? KIRI_TILE.turn);
    for (let r = 0; r < g.rows; r++) for (let q = 0; q < g.cols; q++) {
      if (g.drop?.includes(r * g.cols + q)) continue;
      const lx = (q - (g.cols - 1) / 2) * KIRI_TILE.pitch, lz = (r - (g.rows - 1) / 2) * KIRI_TILE.pitch, x = gx + c * lx - s * lz, z = gz + s * lx + c * lz;
      const co = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => [x + (c * a - s * b) * half, z + (s * a + c * b) * half]);
      const ok = [[x, z], ...co].every(([px, pz]) => { const p = at(px, pz); return p.k === li && !p.f && p.n[1] >= KIRI_FLAT && inside(l.seg, px, pz) > KIRI_EDGE && !(l.hole && holeOut(l.hole, px, pz) < KIRI_EDGE); });
      if (!ok) continue;
      const ys = co.map(([px, pz]) => at(px, pz).h + RAISE.lift + KIRI_TILE.lift);
      for (const k of [0, 1, 2, 0, 2, 3]) tileV.push(co[k][0], ys[k], co[k][1], 0, 1, 0, co[k][0], co[k][1]);
    }
  } });
  const mesh = [...out.entries()].map(([mat, vertices]) => ({mat, vertices}));
  if (tileV.length) mesh.push({mat: MAT.kirikane, vertices: tileV});
  // The footprint is the pattern and the raises together (the plane is part of the rock).
  const foot = new Float32Array(hs.length);
  for (let n = 0; n < foot.length; n++) foot[n] = on(n) ? 1 : 0;
  const loops = outlines(foot, x0, z0, nx, nz, STEP).map(l => simplify(l, ROCK_FOOTPRINT.tol)).sort((a, b) => polyArea(b) - polyArea(a));
  const fills = loops.map(d => ({d, soft: ROCK_FOOTPRINT.soft, crisp: ROCK_FOOTPRINT.crisp}));
  const near = Math.max(...loops[0].map(q => q[1]));
  return [basePart(id, KIND.rock, spec0.layer ?? 1, BODY[spec0.body], [cx, near - ROCK_FOOTPRINT.back], {fills, mesh})];
}

/** The numbers of a cluster for the report: per lobe and per raise its width and depth; the raises' heights; the cluster's own width and depth. */
export function rockStats(cx, cz, spec0) {
  const spec = scaled(spec0), lobes = lobeFields(spec, cx, cz), raises = raiseFields(spec, cx, cz);
  const box = lobes.reduce((m, l) => [Math.min(m[0], l.box[0]), Math.min(m[1], l.box[1]), Math.max(m[2], l.box[2]), Math.max(m[3], l.box[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const wd = b => ({width: +(b[2] - b[0]).toFixed(1), depth: +(b[3] - b[1]).toFixed(1)});
  return {...wd(box), lobes: lobes.map(l => wd(l.box)), raises: raises.map(r => ({...wd(r.box), h: r.h}))};
}
