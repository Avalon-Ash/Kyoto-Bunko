// Lobed rock as shishiai togidashi maki-e (docs/plans/2026-12-06-rocks-v4.md §5.2; the user's briefs of 2026-12-10). The pattern
// and the height are written apart: a lobe's outline is the drawing (its powder, seams, cut gold, inlays), and it never turns into
// height by itself. What a lobe is built up to is written beside it as its `rise`:
//   ridge   the line along which it is built up most (a polyline inside the lobe, often to one side of it)
//   h       its height there
//   fall    the way its face falls (an angle in plan, degrees: 0 = +x, 90 = +z, toward the viewer): the part of its outline that
//           faces that way, within `spread`, is a togidashi edge, polished down flush with the plane, and the face slopes to it
//           in one long, low curve; the rest of its outline is a nikuage edge, where the lacquer keeps its thickness to a
//           rounded shoulder.
//   lip     optional, a share of h: the face keeps that share of its height down to its togidashi edge, which then ends in a
//           short steep fall like a nikuage edge instead of meeting the plane: a thick near edge that catches the light as a
//           pale line (the 三生 adviser's reading of the Hatsune photo, 2026-12-10)
// So one lobe holds its built-up high ground, the slope and the low ground polished to the plane, continuous (high, slope and
// flat are one surface). A lobe without a rise is pattern only, flush. Under everything is the plane (Z = 0), one plane with the
// lid: where lobes overlap the higher surface holds, and nothing is cut below the plane. Inlays follow the surface they lie in:
// where it stands up they sit in a shallow seat, where it is flush they are flush.
// Pure geometry. Returns one plate part per cluster (`mesh` + `fills`), named rock-<id> like the crags it replaces. Its uv is not the
// lid's x, z: it carries the face (rock-common.js LOBE_FACE), the distance in from the outline and the share of cut gold.
import {MAT} from './mat.js';
import {KIND, basePart} from './vocab.js';
import {CRISP_FACE, KIRI_TILE, LOBE_FACE, ROCK_FOOTPRINT, outlines, polyArea, simplify} from './rock-common.js';

/** The pattern's outlines: how far a written outline moves in and out (share of the lobe's width) and the wavelength of that
 * (lid units): the cloud-head notches of the drawing. */
export const PATTERN = Object.freeze({wave: .045, waveLength: 9});
/**
 * How a rise is built (lid units unless said). Heights are written per lobe in the ward's file, never scaled with the plan.
 *   spread      default half-width of the togidashi part of the outline round `fall` (degrees)
 *   blend       how gradually an outline passes from nikuage to togidashi (a share of the cosine between them)
 *   shoulder    the width of a nikuage edge's rounded shoulder, as a share of the height there (never under shoulderMin)
 *   vary, drift the height is not even along the ridge: it moves by this share, over this wavelength
 *   soften      passes of a 3 x 3 mean over the built-up surface, so the creases where the nearest ridge or edge segment
 *               changes do not show as straight seams (the plane and the outline stay where they are)
 *   lift        how far the plane stands over the lid, so the two surfaces never fight; it is not a height of the drawing
 */
export const NIKU = Object.freeze({spread: 60, blend: .25, shoulder: 1.6, shoulderMin: .6, vary: .12, drift: 14, soften: 2, lift: .03});
/**
 * How a lobe's edges and faces are made (each lobe picks one by name in the ward's file: `edge: 'crisp'`; none is soft).
 *   traced    the written outline is kept as written, point by point, corners and notches included; else it is given the
 *             pattern's cloud-head notches and rounded (PATTERN, ROUND)
 *   tail      how the face falls from the ridge to the togidashi edge: none, one long low curve (smoothstep); a number k, a
 *             long tail, height share t^k (t: 1 on the ridge, 0 on that edge), so it falls fast below the ridge and meets the
 *             lacquer at a tangent, with no edge at its foot
 *   shoulder, shoulderMin  the nikuage edge's shoulder, as in NIKU
 *   soften    the face is softened with the rest of the built-up surface (NIKU.soften)
 *   ridgeOnEdge  the ridge is the lobe's own far edge (the part of its outline facing against the fall, within spread), not a
 *             line written inside it: the ridge stands at the upper outline, brightest, and shades down toward the viewer
 *   cover     where a later (nearer) lobe lies, its own height holds, even under the earlier one's: every lobe is reckoned from
 *             the plane, and the nearer stands over the farther only at their seam, where the farther's slope is nearly down
 *   body      the materials its bodies take (spec.body, a lobe's mat)
 *   face      how its face is written into the uv: 'lobe' (LOBE_FACE: a lip and the kakiwari along every outline, cut gold in
 *             bands) or 'crisp' (CRISP_FACE: the kakiwari only along the cluster's outer outline, a cream line along the near edge
 *             of a piece that keeps a thick one (rise.lip), cut gold by the share alone, no bands); one per cluster
 *   shade     the normals are tilted as if the relief stood this many times as high (the height itself is not changed): the
 *             light reads the form, the ridge's far shoulder a dark line and the long slope brightening toward the viewer (the
 *             user, 2026-12-10: the raised part is the darkest, a shadow line of the composition; the nearer, the brighter)
 * soft is the Minami template (2026-12-10). crisp is shishiai togidashi stacked piece over piece (the user, 2026-12-10: 「照描」,
 * 「越前面的越高」, and the 三生 adviser's reading of it the same day, .shots/v4-rocks-line/ask-sansei-stack-answer.md, local): each
 * piece's ridge on its far edge, a long slope down to the lacquer toward the viewer, the next nearer piece's ridge rising on
 * the foot of that slope. Not a terrace: heights are never added up front to back.
 */
/** The bodies (spec.body, a lobe's mat) and inlay floors (hole.fill) of each edge style: a crisp rock has its own (mat.js). */
const BODY = {olive: MAT.rockLobeOlive, gold: MAT.rockLobeGold, silver: MAT.rockLobeSilver};
const CRISP_BODY = {olive: MAT.rockCrispOlive, gold: MAT.rockCrispGold, silver: MAT.rockCrispSilver};
const FLOOR = {gold: MAT.rockLobeFloor, aogai: MAT.aogai, ring: MAT.rockCrispRing};
export const EDGE = Object.freeze({
  soft: Object.freeze({traced: false, tail: null, shoulder: NIKU.shoulder, shoulderMin: NIKU.shoulderMin, soften: true, ridgeOnEdge: false, cover: false, shade: 1, body: BODY, face: 'lobe'}),
  crisp: Object.freeze({traced: true, tail: 1.8, shoulder: .6, shoulderMin: .8, soften: false, ridgeOnEdge: true, cover: true, shade: 6, body: CRISP_BODY, face: 'crisp'}),
});
/** An inlay in a built-up face: the seat's depth (never more than seatShare of the surface there), the width its side falls over,
 * and how far its edge wanders (share of its radius), so it is a pocket in the lacquer, not a jeweller's setting. */
export const SEAT = Object.freeze({depth: .3, seatShare: .5, side: .6, wander: .18});
/** The grid: samples `step` apart; a block of `block` cells that is one plane is meshed as two triangles. */
const STEP = .5, BLOCK = 4;
/** How many points a written outline is rounded into, per written point (a closed Catmull-Rom curve through the points). */
const ROUND = 3;
/** How far two samples of one plane may differ from it and still be meshed as one block (lid units). */
const PLANE_TOL = .02;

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
/** Segments packed for the distance functions: per segment its start, its run and the inverse of its squared length.
 * closed: the last point joins the first. */
function segments(d, closed = true) {
  const n = d.length, m = closed ? n : n - 1, g = new Float64Array(Math.max(m, 0) * 5);
  for (let i = 0; i < m; i++) {
    const a = closed ? d[(i + n - 1) % n] : d[i], b = closed ? d[i] : d[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
    g.set([a[0], a[1], dx, dz, l2 > 1e-12 ? 1 / l2 : 0], i * 5);
  }
  return g;
}
/** The squared distance from (x, z) to segment k of g. */
function seg2(g, k, x, z) {
  const px = x - g[k], pz = z - g[k + 1], t = clamp((px * g[k + 2] + pz * g[k + 3]) * g[k + 4], 0, 1), ex = px - t * g[k + 2], ez = pz - t * g[k + 3];
  return ex * ex + ez * ez;
}
/** How far (x, z) lies inside a closed outline (its segments()): positive inside, negative outside. */
function inside(g, x, z) {
  let best = Infinity, odd = false;
  for (let k = 0; k < g.length; k += 5) {
    const e2 = seg2(g, k, x, z), az = g[k + 1], dz = g[k + 3];
    if (e2 < best) best = e2;
    if ((az > z) !== (az + dz > z) && x < g[k] + (z - az) / dz * g[k + 2]) odd = !odd;
  }
  best = Math.sqrt(best);
  return odd ? best : -best;
}
/** The distance from (x, z) to the nearest of a set of segments (Infinity when there are none). */
function nearest(g, x, z) {
  let best = Infinity;
  for (let k = 0; k < g.length; k += 5) best = Math.min(best, seg2(g, k, x, z));
  return Math.sqrt(best);
}
const boxOf = d => [Math.min(...d.map(p => p[0])), Math.min(...d.map(p => p[1])), Math.max(...d.map(p => p[0])), Math.max(...d.map(p => p[1]))];

/** spec.scale (default 1) enlarges a cluster's plan (outlines, ridges, inlays, the places of the cut gold), never its heights. */
function scaled(spec) {
  const k = spec.scale ?? 1, xz = ([x, z]) => [x * k, z * k];
  if (k === 1) return spec;
  return {...spec, lobes: spec.lobes.map(l => ({...l, d: l.d.map(xz), rise: l.rise && {...l.rise, ridge: l.rise.ridge?.map(xz)},
    kiri: l.kiri?.map(g => ({...g, at: xz(g.at), size: g.size && xz(g.size)})),
    fade: l.fade && {...l.fade, x: l.fade.x.map(v => v * k)}, hole: l.hole && {...l.hole, at: xz(l.hole.at), r: xz(l.hole.r), core: l.hole.core && {...l.hole.core, r: xz(l.hole.core.r)}}}))};
}

/**
 * Per lobe: its outline (the written one given its notches, then rounded), bounds, material, inlay and cut gold; and, when it
 * has a rise, its ridge, the togidashi part of its outline (`flush`, segments), and per outline segment how far it is togidashi.
 */
/** A group of cut gold written in a ward's file (a KIRI_TILE grid, or `size`: its width and depth) read as the area its flecks gather in. */
const kiriArea = (g, cx, cz) => {
  const t = g.turn ?? KIRI_TILE.turn;
  const hx = g.size ? g.size[0] / 2 : g.cols * KIRI_TILE.pitch / 2, hz = g.size ? g.size[1] / 2 : g.rows * KIRI_TILE.pitch / 2;
  return {x: cx + g.at[0], z: cz + g.at[1], c: Math.cos(t), s: Math.sin(t), hx, hz, far: Math.hypot(hx, hz) + LOBE_FACE.reach};
};
/** How much of a lobe's cut gold lies at (x, z): `stray` away from its groups, all of it inside one, thinning between. */
function kiriShare(groups, x, z, stray) {
  let m = 0;
  for (const g of groups) {
    const dx = x - g.x, dz = z - g.z;
    if (Math.abs(dx) > g.far || Math.abs(dz) > g.far) continue;
    const u = Math.max(0, Math.abs(g.c * dx + g.s * dz) - g.hx), v = Math.max(0, Math.abs(-g.s * dx + g.c * dz) - g.hz);
    m = Math.max(m, 1 - smooth(Math.hypot(u, v) / LOBE_FACE.reach));
  }
  return stray + (1 - stray) * m;
}

function lobeFields(spec, cx, cz) {
  return spec.lobes.map((l, k) => {
    const seed = k * 13.7 + cx * .37 + cz * .11, raw = l.d.map(([x, z]) => [x + cx, z + cz]), b0 = boxOf(raw), style = EDGE[l.edge ?? 'soft'];
    if (!style) throw new Error(`rock: unknown edge ${l.edge}`);
    const d = style.traced ? raw : rounded(notched(raw, PATTERN.wave * (b0[2] - b0[0]), seed)), seg = segments(d);
    const hole = l.hole && {x: l.hole.at[0] + cx, z: l.hole.at[1] + cz, rx: l.hole.r[0], rz: l.hole.r[1], c: Math.cos(l.hole.turn ?? 0), s: Math.sin(l.hole.turn ?? 0),
      mat: FLOOR[l.hole.fill], core: l.hole.core && {rx: l.hole.core.r[0], rz: l.hole.core.r[1], mat: MAT.rockCrispCore}};
    if (l.hole && !hole.mat) throw new Error(`rock: unknown hole fill ${l.hole.fill}`);
    if (hole) hole.wander = driftField(hole.x * 3.1 + hole.z, Math.min(hole.rx, hole.rz) * 1.4);
    const mat = style.body[l.mat ?? spec.body];
    if (!mat) throw new Error(`rock: lobe ${k}'s body ${l.mat ?? spec.body} is not one of its edge style's`);
    const fade = l.fade && {x0: cx + l.fade.x[0], x1: cx + l.fade.x[1], from: l.fade.from, to: l.fade.to};
    const f = {d, seg, box: boxOf(d), style, hole, mat, kiri: (l.kiri ?? []).map(g => kiriArea(g, cx, cz)), stray: l.stray ?? LOBE_FACE.stray, fade, rise: null};
    if (l.rise) {
      const {ridge, h, fall, spread = NIKU.spread, lip = 0} = l.rise;
      if (!(lip >= 0 && lip < 1)) throw new Error(`rock: lobe ${k}'s lip must be a share in [0, 1)`);
      if (!(h > 0) || !(style.ridgeOnEdge || ridge?.length >= 2) || !Number.isFinite(fall)) throw new Error(`rock: lobe ${k}'s rise needs a ridge, a height and a fall`);
      // The outline's orientation (its signed area) says which side of a segment is out.
      const n = d.length, area = d.reduce((a, p, i) => a + p[0] * d[(i + 1) % n][1] - d[(i + 1) % n][0] * p[1], 0), out = area > 0 ? 1 : -1;
      const fx = Math.cos(fall * Math.PI / 180), fz = Math.sin(fall * Math.PI / 180), edge = Math.cos(spread * Math.PI / 180);
      // Segment i of seg runs from d[i-1] to d[i]; its outward normal faced against the fall says how far it is togidashi.
      const facing = sign => d.map((p, i) => {
        const a = d[(i + n - 1) % n], dx = p[0] - a[0], dz = p[1] - a[1], l2 = Math.hypot(dx, dz) || 1;
        const nx = out * dz / l2, nz = -out * dx / l2;
        return smooth((sign * (nx * fx + nz * fz) - edge) / NIKU.blend + .5);
      });
      const flushShare = facing(1);
      const flushPts = [];
      d.forEach((p, i) => { if (flushShare[i] > .5) flushPts.push(i); });
      if (!flushPts.length) throw new Error(`rock: lobe ${k}'s fall meets none of its outline`);
      const fl = new Float64Array(flushPts.length * 5);
      flushPts.forEach((i, j) => fl.set(seg.subarray(i * 5, i * 5 + 5), j * 5));
      // The ridge: written, or (EDGE.ridgeOnEdge) the outline's own segments that face against the fall.
      let rg, ridgePts;
      if (style.ridgeOnEdge) {
        const far = [];
        facing(-1).forEach((v, i) => { if (v > .5) far.push(i); });
        if (!far.length) throw new Error(`rock: lobe ${k} has no far edge against its fall`);
        rg = new Float64Array(far.length * 5);
        far.forEach((i, j) => rg.set(seg.subarray(i * 5, i * 5 + 5), j * 5));
        ridgePts = far.map(i => d[i]);
      } else {
        ridgePts = ridge.map(([x, z]) => [x + cx, z + cz]);
        rg = segments(ridgePts, false);
      }
      f.rise = {ridge: rg, ridgePts, h, lip, flush: fl, flushShare,
        vary: driftField(seed + 5, NIKU.drift), fall};
    }
    return f;
  });
}
/** The index of the outline segment nearest (x, z). */
function nearestSeg(g, x, z) {
  let best = Infinity, at = 0;
  for (let k = 0; k < g.length; k += 5) { const e = seg2(g, k, x, z); if (e < best) { best = e; at = k / 5; } }
  return at;
}
/**
 * A lobe's height at (x, z), s in from its outline. Toward the togidashi edge the face falls in one long low curve to the plane
 * (s = dT / (dT + dR): 1 on the ridge, 0 on that edge); at a nikuage edge it keeps its height to a rounded shoulder.
 */
function lobeHeight(l, s, x, z) {
  const r = l.rise;
  if (!r || s <= 0) return 0;
  const dR = nearest(r.ridge, x, z), dT = nearest(r.flush, x, z), t = dT / (dT + dR + 1e-9);
  const top = r.h * (1 + NIKU.vary * r.vary(x, z)), fallen = l.style.tail ? t ** l.style.tail : smooth(t), face = top * (r.lip + (1 - r.lip) * fallen);
  // The shoulder: a quarter sine over its width (it leaves the plane at a slant, never a wall), weighed out where the nearest edge is togidashi (the face is already down there).
  const w = Math.max(l.style.shoulderMin, l.style.shoulder * face), q = clamp(s / w, 0, 1), round = Math.sin(q * Math.PI / 2);
  const flush = r.lip ? 0 : r.flushShare[nearestSeg(l.seg, x, z)];
  return face * (round + (1 - round) * flush);
}

/** What an inlay's sample is: its ring (the whole floor of an inlay without a core) or its core. */
const FLOORED = Object.freeze({ring: 1, core: 2});
/** Whether (x, z) lies inside an inlay's core (an ellipse of radii c.rx, c.rz round the inlay's centre, turned with it). */
function holeIn(h, c, x, z) {
  const u = (x - h.x) * h.c + (z - h.z) * h.s, v = -(x - h.x) * h.s + (z - h.z) * h.c;
  return (u / c.rx) ** 2 + (v / c.rz) ** 2 < 1;
}
/** How far (x, z) is outside an inlay's edge (negative inside), in units, its edge wandering. */
function holeOut(h, x, z) {
  const u = (x - h.x) * h.c + (z - h.z) * h.s, v = -(x - h.x) * h.s + (z - h.z) * h.c, r = Math.min(h.rx, h.rz);
  return (Math.hypot(u / h.rx, v / h.rz) - 1) * r - SEAT.wander * r * h.wander(x, z);
}

/**
 * The field of a cluster: per sample of its grid the height over the plane (0 on the plane), the lobe whose pattern holds it
 * (-1 off the pattern), and whether it is an inlay's floor. Read by meshRock and by the checking tools (gray model, height map).
 */
export function rockField(cx, cz, spec0) {
  const spec = scaled(spec0), lobes = lobeFields(spec, cx, cz), pad = STEP * 2;
  const x0 = Math.min(...lobes.map(f => f.box[0])) - pad, z0 = Math.min(...lobes.map(f => f.box[1])) - pad;
  const nx = Math.ceil((Math.max(...lobes.map(f => f.box[2])) + pad - x0) / (STEP * BLOCK)) * BLOCK, nz = Math.ceil((Math.max(...lobes.map(f => f.box[3])) + pad - z0) / (STEP * BLOCK)) * BLOCK;
  const W = nx + 1, N = W * (nz + 1), hs = new Float32Array(N), who = new Int16Array(N).fill(-1), floored = new Uint8Array(N);
  const X = i => x0 + i * STEP, Z = j => z0 + j * STEP;
  // Per lobe: each sample in its box that lies inside it takes the pattern (a later lobe over an earlier) and, when the lobe
  // stands higher there or covers (EDGE.cover), the height.
  lobes.forEach((l, k) => {
    const i0 = Math.max(0, Math.floor((l.box[0] - x0) / STEP)), i1 = Math.min(nx, Math.ceil((l.box[2] - x0) / STEP));
    const j0 = Math.max(0, Math.floor((l.box[1] - z0) / STEP)), j1 = Math.min(nz, Math.ceil((l.box[3] - z0) / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const s = inside(l.seg, X(i), Z(j));
      if (s <= 0) continue;
      const n = j * W + i;
      who[n] = k;
      const h = lobeHeight(l, s, X(i), Z(j));
      if (h > hs[n] || l.style.cover) hs[n] = h;
    }
  });
  // Soften the built-up surface: only samples on the pattern change, and a sample off the pattern counts as the plane.
  for (let p = 0, tmp = new Float32Array(N); p < NIKU.soften; p++) {
    tmp.set(hs);
    for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) {
      const n = j * W + i;
      if (who[n] < 0 || tmp[n] <= 0 || !lobes[who[n]].style.soften) continue;
      hs[n] = (tmp[n - W - 1] + tmp[n - W] + tmp[n - W + 1] + tmp[n - 1] + tmp[n] + tmp[n + 1] + tmp[n + W - 1] + tmp[n + W] + tmp[n + W + 1]) / 9;
    }
  }
  // Inlays: a seat where the surface stands up, flush where it is the plane.
  lobes.forEach((l, k) => {
    const h = l.hole;
    if (!h) return;
    const R = Math.max(h.rx, h.rz) * (1 + SEAT.wander) + SEAT.side, i0 = Math.max(0, Math.floor((h.x - R - x0) / STEP)), i1 = Math.min(nx, Math.ceil((h.x + R - x0) / STEP));
    const j0 = Math.max(0, Math.floor((h.z - R - z0) / STEP)), j1 = Math.min(nz, Math.ceil((h.z + R - z0) / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const n = j * W + i, o = holeOut(h, X(i), Z(j));
      if (o >= 0 || who[n] !== k) continue;
      // A core (EDGE crisp's inlays) lies flush with the face in the middle of the ring; the ring is seated.
      if (h.core && holeIn(h, h.core, X(i), Z(j))) { floored[n] = FLOORED.core; continue; }
      hs[n] -= Math.min(SEAT.depth, SEAT.seatShare * hs[n]) * smooth(-o / SEAT.side);
      floored[n] = FLOORED.ring;
    }
  });
  const faces = new Set(lobes.map(l => l.style.face));
  if (faces.size > 1) throw new Error('rock: a cluster\'s lobes must share one edge style\'s face');
  const {edge, share} = (faces.has('crisp') ? crispFaceField : faceField)(lobes, who, floored, nx, nz, X, Z);
  return {lobes, hs, who, floored, edge, share, x0, z0, nx, nz, step: STEP};
}

/**
 * What the face shows at each sample (rock-common.js LOBE_FACE; meshRock writes it into the uv): `edge` the distance in from the
 * outline the sample shows, counted up to cap, and `share` how much of its lobe's cut gold lies there. A sample is on an outline
 * where a neighbour is off the pattern, on the other side of an inlay's edge, or of a lobe it lies over; the count then runs only
 * through samples of its own lobe and kind, so an outline is not echoed on the lobe under it. Two chamfer passes over the grid.
 */
function faceField(lobes, who, floored, nx, nz, X, Z) {
  const W = nx + 1, N = W * (nz + 1), edge = new Float32Array(N), share = new Float32Array(N), cap = LOBE_FACE.cap, D = STEP * Math.SQRT2;
  // A sample's lobe and kind as one number (-1 off the pattern); a later lobe has the larger key, and lies over the earlier.
  const key = new Int16Array(N);
  for (let n = 0; n < N; n++) key[n] = who[n] < 0 ? -1 : who[n] * 2 + floored[n];
  const shows = (k, m) => key[m] < 0 || (key[m] & 1) !== (k & 1) || key[m] >> 1 < k >> 1;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const n = j * W + i, k = key[n];
    if (k < 0) continue;
    const seed = i === 0 || j === 0 || i === nx || j === nz || shows(k, n - 1) || shows(k, n + 1) || shows(k, n - W) || shows(k, n + W);
    edge[n] = seed ? STEP / 2 : cap;
    if (!floored[n]) share[n] = kiriShare(lobes[who[n]].kiri, X(i), Z(j), LOBE_FACE.stray);
  }
  const pass = (n, k, m, w) => { if (key[m] === k && edge[m] + w < edge[n]) edge[n] = edge[m] + w; };
  for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) {
    const n = j * W + i, k = key[n];
    if (k < 0 || edge[n] < STEP) continue;
    pass(n, k, n - 1, STEP); pass(n, k, n - W, STEP); pass(n, k, n - W - 1, D); pass(n, k, n - W + 1, D);
  }
  for (let j = nz - 1; j > 0; j--) for (let i = nx - 1; i > 0; i--) {
    const n = j * W + i, k = key[n];
    if (k < 0 || edge[n] < STEP) continue;
    pass(n, k, n + 1, STEP); pass(n, k, n + W, STEP); pass(n, k, n + W + 1, D); pass(n, k, n + W - 1, D);
  }
  return {edge, share};
}

/**
 * The face of a crisp cluster (EDGE.crisp, rock-common.js CRISP_FACE), as faceField writes a soft one: `edge` the distance in from
 * the cluster's outer outline (counted up to cap; between two pieces there is none, the nearer one's ridge shades the seam), or,
 * nearer a cream edge than a dark one, CRISP_FACE.paleBase + cap minus the distance in from that cream edge (reversed, so a
 * triangle between the two kinds interpolates through the clean inside, never through a cream band): the outer outline of a piece
 * that keeps a thick near edge (rise.lip), where it faces the viewer (the sample beyond it in +z is off the pattern). `share` the
 * piece's cut gold (its stray, groups and fade), none within CRISP_FACE.holeClear of an inlay; 0 on an inlay. Two chamfer passes through every sample on the pattern. A sample
 * off the pattern reads as the outline itself (0, or paleBase + cap beside a cream edge), so a triangle across the outline draws its line.
 */
function crispFaceField(lobes, who, floored, nx, nz, X, Z) {
  const W = nx + 1, N = W * (nz + 1), cap = CRISP_FACE.cap, D = STEP * Math.SQRT2, off = m => who[m] < 0;
  const line = new Float32Array(N).fill(cap), pale = new Float32Array(N).fill(cap), share = new Float32Array(N), edge = new Float32Array(N);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const n = j * W + i, k = who[n];
    if (k < 0) continue;
    const rim = i === 0 || j === 0 || i === nx || j === nz;
    if (rim || off(n - 1) || off(n + 1) || off(n - W) || off(n + W)) line[n] = STEP / 2;
    if (!rim && off(n + W) && lobes[k].rise?.lip > 0) pale[n] = STEP / 2;
    if (!floored[n]) {
      const l = lobes[k], f = l.fade;
      const fade = f ? f.from + (f.to - f.from) * smooth((X(i) - f.x0) / (f.x1 - f.x0)) : 1;
      const clean = l.hole ? smooth(holeOut(l.hole, X(i), Z(j)) / CRISP_FACE.holeClear) : 1;
      share[n] = kiriShare(l.kiri, X(i), Z(j), l.stray) * fade * clean;
    }
  }
  for (const g of [line, pale]) {
    const pass = (n, m, w) => { if (who[m] >= 0 && g[m] + w < g[n]) g[n] = g[m] + w; };
    for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) {
      const n = j * W + i;
      if (who[n] < 0 || g[n] < STEP) continue;
      pass(n, n - 1, STEP); pass(n, n - W, STEP); pass(n, n - W - 1, D); pass(n, n - W + 1, D);
    }
    for (let j = nz - 1; j > 0; j--) for (let i = nx - 1; i > 0; i--) {
      const n = j * W + i;
      if (who[n] < 0 || g[n] < STEP) continue;
      pass(n, n + 1, STEP); pass(n, n + W, STEP); pass(n, n + W + 1, D); pass(n, n + W - 1, D);
    }
  }
  const paleAt = CRISP_FACE.paleBase + cap;
  for (let n = 0; n < N; n++) if (who[n] >= 0) edge[n] = pale[n] < cap && pale[n] <= line[n] ? paleAt - pale[n] : line[n];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const n = j * W + i;
    if (who[n] >= 0) continue;
    const beside = [i > 0 && n - 1, i < nx && n + 1, j > 0 && n - W, j < nz && n + W].some(m => m !== false && who[m] >= 0 && edge[m] >= CRISP_FACE.paleBase);
    edge[n] = beside ? paleAt : 0;
  }
  return {edge, share};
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
 *   lobes   far to near (a later lobe holds the pattern where it covers): [{d: [[dx, dz]...], mat?, rise?: {ridge: [[dx, dz]...],
 *           h, fall, spread?}, edge?: 'soft' | 'crisp' (EDGE), hole?: {at, r: [rx, rz], turn?, fill: 'gold' | 'aogai'}, kiri?: [{at, cols, rows, turn?}]}]: kiri is where the
 *           lobe's fine cut gold gathers (an area of cols x rows KIRI_TILE pitches; the flecks themselves are the shader's).
 *           d is written point by point; a soft lobe's is given its notches and rounded here, a crisp one's kept as written.
 *   scale   enlarges the plan
 */
export function meshRock(id, cx, cz, spec0) {
  if (typeof id !== 'string' || !id) throw new Error(`meshRock: invalid id ${id}`);
  if (![cx, cz].every(Number.isFinite) || !spec0.lobes?.length || !BODY[spec0.body]) throw new Error(`meshRock(${id}): invalid parameters`);
  const body = EDGE[spec0.lobes[0].edge ?? 'soft'].body[spec0.body];
  const {lobes, hs, who, floored, edge, share, x0, z0, nx, nz} = rockField(cx, cz, spec0), W = nx + 1;
  const X = i => x0 + i * STEP, Z = j => z0 + j * STEP;
  const H = (i, j) => hs[clamp(j, 0, nz) * W + clamp(i, 0, nx)];
  const on = n => who[n] >= 0 || hs[n] > 0;
  // Each sample's normal once, from its neighbours' heights; every vertex on that sample reads it.
  const normals = new Float32Array(W * (nz + 1) * 3);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const k = who[j * W + i], g = k >= 0 ? lobes[k].style.shade : 1;
    const gx = -g * (H(i + 1, j) - H(i - 1, j)) / (2 * STEP), gz = -g * (H(i, j + 1) - H(i, j - 1)) / (2 * STEP), r = 1 / Math.sqrt(gx * gx + 1 + gz * gz), n = (j * W + i) * 3;
    normals[n] = gx * r; normals[n + 1] = r; normals[n + 2] = gz * r;
  }
  const matOf = n => floored[n] === FLOORED.core ? lobes[who[n]].hole.core.mat : floored[n] ? lobes[who[n]].hole.mat : lobes[Math.max(0, who[n])].mat;
  const out = new Map();
  const quad = (mat, i0, j0, n) => {
    const list = out.get(mat) ?? out.set(mat, []).get(mat);
    const flip = Math.abs(H(i0, j0) - H(i0 + n, j0 + n)) > Math.abs(H(i0 + n, j0) - H(i0, j0 + n));
    const i1 = i0 + n, j1 = j0 + n, put = (a, b) => { const k = (b * W + a) * 3; list.push(X(a), hs[b * W + a] + NIKU.lift, Z(b), normals[k], normals[k + 1], normals[k + 2], edge[b * W + a], share[b * W + a]); };
    if (flip) { put(i0, j0); put(i0, j1); put(i1, j0); put(i1, j0); put(i0, j1); put(i1, j1); }
    else { put(i0, j0); put(i1, j1); put(i1, j0); put(i0, j0); put(i0, j1); put(i1, j1); }
  };
  for (let j = 0; j < nz; j += BLOCK) for (let i = 0; i < nx; i += BLOCK) {
    // A block that is one plane of one material, one ring of samples round it included (so its normals are that plane's and its
    // edges meet the cells beside it), all on the pattern and all clear of the outline's bands (LOBE_FACE.cap), is two triangles;
    // anything else is meshed cell by cell.
    const k0 = j * W + i, h0 = hs[k0], gx = H(i + 1, j) - h0, gz = H(i, j + 1) - h0, m0 = on(k0) ? matOf(k0) : -1;
    let level = m0 >= 0;
    for (let b = -1; b <= BLOCK + 1 && level; b++) for (let a = -1; a <= BLOCK + 1 && level; a++) {
      const ii = clamp(i + a, 0, nx), jj = clamp(j + b, 0, nz), k = jj * W + ii;
      level = on(k) && edge[k] >= LOBE_FACE.cap && Math.abs(hs[k] - (h0 + gx * (ii - i) + gz * (jj - j))) < PLANE_TOL && matOf(k) === m0;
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
  const mesh = [...out.entries()].map(([mat, vertices]) => ({mat, vertices}));
  // The footprint is the pattern (the plane under it is part of the rock).
  const foot = new Float32Array(hs.length);
  for (let n = 0; n < foot.length; n++) foot[n] = on(n) ? 1 : 0;
  const loops = outlines(foot, x0, z0, nx, nz, STEP).map(l => simplify(l, ROCK_FOOTPRINT.tol)).sort((a, b) => polyArea(b) - polyArea(a));
  const fills = loops.map(d => ({d, soft: ROCK_FOOTPRINT.soft, crisp: ROCK_FOOTPRINT.crisp}));
  const near = Math.max(...loops[0].map(q => q[1]));
  return [basePart(id, KIND.rock, spec0.layer ?? 1, body, [cx, near - ROCK_FOOTPRINT.back], {fills, mesh})];
}

/** The numbers of a cluster for the report: per lobe its width, depth and height (0 when it is pattern only); the cluster's own width and depth. */
export function rockStats(cx, cz, spec0) {
  const lobes = lobeFields(scaled(spec0), cx, cz);
  const box = lobes.reduce((m, l) => [Math.min(m[0], l.box[0]), Math.min(m[1], l.box[1]), Math.max(m[2], l.box[2]), Math.max(m[3], l.box[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const wd = b => ({width: +(b[2] - b[0]).toFixed(1), depth: +(b[3] - b[1]).toFixed(1)});
  return {...wd(box), lobes: lobes.map(l => ({...wd(l.box), h: l.rise?.h ?? 0}))};
}
