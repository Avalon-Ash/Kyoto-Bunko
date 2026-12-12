// Low-relief (takamaki-e) meshes for the plate's creatures and small solids (fox, phoenix, bird, sand cone, bowl, wall).
// Every mesh builder returns chunks {mat, vertices} of 8 floats per vertex [x, y, z, nx, ny, nz, u, v],
// non-indexed triangles, in plate coordinates (x right, z down the picture) with y the height the relief stands off its plane.
//
// The big form is a pillow: the part's own 2D outline (the same polygon the picture, picking and bounds use) raised into a
// rounded boss, so the silhouette cannot drift from the outline the user has seen. Features are not carved into it. They are
// laid on the surface the way cut gold and silver are in the pictures: sheets (kirikane, kirigin, a black lacquer eye) and
// thin strips (tsukegaki lines) that follow the boss a hair above it.
import {phoenixMesh} from './models/phoenix-mesh.js';
import {MAT} from './vocab.js';

const hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const areaOf = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };

/** Drops repeated points (and a closing copy of the first point) so triangulation never meets a zero-length edge. */
function cleanPolygon(poly) {
  const out = [];
  for (const q of poly) { const l = out.at(-1); if (!l || hyp(q[0] - l[0], q[1] - l[1]) > 1e-6) out.push([q[0], q[1]]); }
  while (out.length > 1 && hyp(out[0][0] - out.at(-1)[0], out[0][1] - out.at(-1)[1]) <= 1e-6) out.pop();
  return out;
}

const inTriangle = (p, a, b, c) => {
  const d1 = cross(a, b, p), d2 = cross(b, c, p), d3 = cross(c, a, p);
  return d1 >= -1e-9 && d2 >= -1e-9 && d3 >= -1e-9;
};

/** Ear clipping for a simple polygon of a few dozen points. Returns index triples, counter-clockwise in (x, z). */
function earClip(poly) {
  const idx = poly.map((_, i) => i);
  if (areaOf(poly) < 0) idx.reverse();
  const tris = [];
  for (let guard = 0; idx.length > 3 && guard < 5000; guard++) {
    const n = idx.length;
    let cut = -1, flat = -1;
    for (let i = 0; i < n && cut < 0; i++) {
      const a = poly[idx[(i + n - 1) % n]], b = poly[idx[i]], c = poly[idx[(i + 1) % n]], k = cross(a, b, c);
      if (Math.abs(k) <= 1e-9) { if (flat < 0) flat = i; continue; }
      if (k < 0) continue;
      let ear = true;
      for (const j of idx) {
        const p = poly[j];
        if (p === a || p === b || p === c || (p[0] === a[0] && p[1] === a[1]) || (p[0] === b[0] && p[1] === b[1]) || (p[0] === c[0] && p[1] === c[1])) continue;
        if (inTriangle(p, a, b, c)) { ear = false; break; }
      }
      if (ear) cut = i;
    }
    if (cut < 0) { // no ear: a collinear point can simply go; otherwise cut the first corner and carry on
      if (flat >= 0) { idx.splice(flat, 1); continue; }
      cut = 0;
    }
    tris.push([idx[(cut + n - 1) % n], idx[cut], idx[(cut + 1) % n]]);
    idx.splice(cut, 1);
  }
  if (idx.length === 3 && Math.abs(cross(poly[idx[0]], poly[idx[1]], poly[idx[2]])) > 1e-9) tris.push([idx[0], idx[1], idx[2]]);
  return tris;
}

/**
 * The polygon's edges laid out flat for distance queries: per edge its start, direction, squared length and bounding box.
 * `edgeDist` only evaluates an edge whose box could still hold something nearer than the best so far; the result is the
 * same number the plain loop over every edge gives (the box bound is padded far beyond rounding error).
 */
function edgeIndex(poly) {
  const n = poly.length, s = new Float64Array(n * 9);
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n], o = i * 9, dx = b[0] - a[0], dz = b[1] - a[1];
    s[o] = a[0]; s[o + 1] = a[1]; s[o + 2] = dx; s[o + 3] = dz; s[o + 4] = dx * dx + dz * dz;
    s[o + 5] = Math.min(a[0], b[0]); s[o + 6] = Math.max(a[0], b[0]); s[o + 7] = Math.min(a[1], b[1]); s[o + 8] = Math.max(a[1], b[1]);
  }
  return s;
}
function edgeDist(x, z, s) {
  let best = Infinity, lim = Infinity;
  for (let o = 0; o < s.length; o += 9) {
    const gx = Math.max(s[o + 5] - x, 0, x - s[o + 6]), gz = Math.max(s[o + 7] - z, 0, z - s[o + 8]);
    if (gx * gx + gz * gz > lim) continue;
    const l2 = s[o + 4], dx = s[o + 2], dz = s[o + 3], ax = s[o], az = s[o + 1];
    const t = l2 > 1e-12 ? clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1) : 0, d = hyp(x - ax - t * dx, z - az - t * dz);
    if (d < best) { best = d; lim = d * d * (1 + 1e-9) + 1e-18; }
  }
  return best;
}

const EDGE_KEY = 2 ** 26;
const edgeKey = (a, b) => (a < b ? a * EDGE_KEY + b : b * EDGE_KEY + a);

/**
 * An open-addressing table of the undirected edges of `n` triangles: per edge its (up to two) owner triangles and the index
 * of the midpoint that has been made for it (-1 while none). Rebuilt each pass; replaces a Map of arrays.
 */
function edgeTable(n) {
  let cap = 16;
  while (cap < n * 6) cap <<= 1;
  return {mask: cap - 1, ka: new Int32Array(cap).fill(-1), kb: new Int32Array(cap), o1: new Int32Array(cap).fill(-1), o2: new Int32Array(cap).fill(-1), mid: new Int32Array(cap).fill(-1), more: new Map(), count: 0};
}
function slotOf(T, a, b) {
  if (a > b) { const t = a; a = b; b = t; }
  let h = (Math.imul(a, 0x9E3779B1) ^ Math.imul(b, 0x85EBCA6B)) | 0;
  h = (h ^ (h >>> 15)) & T.mask;
  while (T.ka[h] !== -1) { if (T.ka[h] === a && T.kb[h] === b) return h; h = (h + 1) & T.mask; }
  T.ka[h] = a; T.kb[h] = b;
  return h;
}

/** Triangulates a polygon and bisects every edge longer than `target` (shared midpoints keep the mesh watertight). */
function refine(poly, target, band = Infinity, coarse = target) {
  const pts = poly.map(p => [p[0], p[1]]), index = edgeIndex(poly), distOfMid = new Map();
  // Closure only follows edges at least as long as the one marked. A triangle
  // below both limits cannot split again, even when a neighbour is refined.
  const limit = Math.min(target, coarse), finished = new Set();
  let current = earClip(poly);
  for (let pass = 0; pass < 40; pass++) {
    // Each pass bisects only the longest edge of every triangle that is too coarse for where it lies, so thin slivers
    // grow fat rather than getting thinner; the edge's neighbours split along it too, so the mesh stays watertight.
    const n = current.length, T = edgeTable(n - finished.size), lx = new Int32Array(n), ly = new Int32Array(n), ll = new Float64Array(n);
    for (let t = 0; t < n; t++) {
      const tri = current[t];
      if (finished.has(tri)) continue;
      let best = 0, bl = 0;
      for (let e = 0; e < 3; e++) { const x = tri[e], y = tri[(e + 1) % 3], l = hyp(pts[x][0] - pts[y][0], pts[x][1] - pts[y][1]); if (l > bl) { bl = l; best = e; } }
      if (bl <= limit) { finished.add(tri); continue; }
      lx[t] = tri[best]; ly[t] = tri[(best + 1) % 3]; ll[t] = bl;
      for (let e = 0; e < 3; e++) {
        const h = slotOf(T, tri[e], tri[(e + 1) % 3]);
        if (T.o1[h] < 0) T.o1[h] = t; else if (T.o2[h] < 0) T.o2[h] = t; else { const l = T.more.get(h); if (l) l.push(t); else T.more.set(h, [t]); }
      }
    }
    const mark = (x, y) => {
      const h = slotOf(T, x, y);
      if (T.mid[h] >= 0) return;
      pts.push([(pts[x][0] + pts[y][0]) / 2, (pts[x][1] + pts[y][1]) / 2]); T.mid[h] = pts.length - 1; T.count++;
      // Rivara closure: a neighbour that does not have this edge as its longest splits its own longest edge first.
      let t = T.o1[h]; mark(lx[t], ly[t]);
      t = T.o2[h]; if (t >= 0) mark(lx[t], ly[t]);
      const more = T.more.get(h);
      if (more) for (const u of more) mark(lx[u], ly[u]);
    };
    for (let t = 0; t < n; t++) {
      if (!ll[t]) continue;
      const x = lx[t], y = ly[t];
      if (T.mid[slotOf(T, x, y)] >= 0) continue;
      const k = edgeKey(x, y);
      let dm = distOfMid.get(k);
      if (dm === undefined) { dm = edgeDist((pts[x][0] + pts[y][0]) / 2, (pts[x][1] + pts[y][1]) / 2, index); distOfMid.set(k, dm); }
      if (ll[t] > (dm < band ? target : coarse)) mark(x, y);
    }
    if (!T.count) break;
    const next = [];
    let split = false;
    for (const tri of current) {
      if (finished.has(tri)) { next.push(tri); continue; }
      const a = tri[0], b = tri[1], c = tri[2], m0 = T.mid[slotOf(T, a, b)], m1 = T.mid[slotOf(T, b, c)], m2 = T.mid[slotOf(T, c, a)];
      const count = Number(m0 >= 0) + Number(m1 >= 0) + Number(m2 >= 0);
      if (!count) { next.push(tri); continue; }
      split = true;
      if (count === 3) { next.push([a, m0, m2], [m0, b, m1], [m2, m1, c], [m0, m1, m2]); continue; }
      if (count === 1) {
        if (m0 >= 0) next.push([a, m0, c], [m0, b, c]);
        else if (m1 >= 0) next.push([b, m1, a], [m1, c, a]);
        else next.push([c, m2, b], [m2, a, b]);
        continue;
      }
      // two edges: rotate so the unsplit edge is (v2, v0)
      let p, q, r, mpq, mqr;
      if (m0 < 0) { p = b; q = c; r = a; mpq = m1; mqr = m2; }
      else if (m1 < 0) { p = c; q = a; r = b; mpq = m2; mqr = m0; }
      else { p = a; q = b; r = c; mpq = m0; mqr = m1; }
      // edges: p-q (mpq), q-r (mqr); unsplit r-p.
      next.push([mpq, q, mqr]);
      const d1 = hyp(pts[p][0] - pts[mqr][0], pts[p][1] - pts[mqr][1]), d2 = hyp(pts[mpq][0] - pts[r][0], pts[mpq][1] - pts[r][1]);
      if (d1 <= d2) next.push([p, mpq, mqr], [p, mqr, r]); else next.push([p, mpq, r], [mpq, mqr, r]);
    }
    current = next;
    if (!split) break;
  }
  return {pts, tris: current};
}

const insidePoly = (x, z, poly) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
};

/** Welds nothing: smooth normals come from the indexed mesh, then are spread to 8-float vertices. */
function toVertices(pts3, tris, uvOf) {
  const normals = pts3.map(() => [0, 0, 0]);
  const faces = [];
  for (const [a, b, c] of tris) {
    const A = pts3[a], B = pts3[b], C = pts3[c];
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const area = hyp(nx, ny, nz) / 2;
    if (!(area > 1e-6)) continue;
    // Counter-clockwise in (x, z) means this normal points down; the boss faces up.
    let order = [a, b, c];
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; order = [a, c, b]; }
    for (const i of [a, b, c]) { normals[i][0] += nx; normals[i][1] += ny; normals[i][2] += nz; }
    faces.push(order);
  }
  const out = [];
  for (const order of faces) for (const i of order) {
    const n = normals[i], l = hyp(n[0], n[1], n[2]) || 1, [u, v] = uvOf(pts3[i]);
    out.push(pts3[i][0], pts3[i][1], pts3[i][2], n[0] / l, n[1] / l, n[2] / l, u, v);
  }
  return out;
}

const plateUv = p => [p[0], p[2]];

/**
 * A pillow: the polygon raised to height `h` with a rounded shoulder `round` wide and a faint dome.
 * Returns the sampler `height(x, z)` (0 outside) as well as the data to mesh it.
 * @param {number[][]} poly
 * @param {{h?: number, round?: number, dome?: number, target?: number, coarse?: number}} [opts]
 */
export function makePillow(poly, {h, round = h, dome = .1, target, coarse} = {}) {
  const outline = cleanPolygon(poly);
  if (outline.length < 3 || !(h > 0)) throw new Error('makePillow: need a polygon of at least 3 points and h > 0');
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of outline) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const fine = target ?? clamp(round / 1.2, 1.3, 3.4), mesh = refine(outline, fine, round * 1.15, coarse ?? Math.max(fine * 3, 6)), index = edgeIndex(outline);
  let maxD = 0;
  for (const [x, z] of mesh.pts) maxD = Math.max(maxD, edgeDist(x, z, index));
  const R = Math.max(.4, Math.min(round, maxD * .9));
  const height = (x, z) => {
    if (!insidePoly(x, z, outline)) return 0;
    const d = edgeDist(x, z, index), t = clamp(d / R, 0, 1), centre = clamp(d / maxD, 0, 1);
    return h * (1 - Math.pow(1 - t, 2.6)) * (1 - dome * (1 - centre));
  };
  return {outline, mesh, height, h};
}

/** Chunk of a pillow's own surface. */
export function pillowChunk(pillow, mat, {uv = plateUv} = {}) {
  const pts3 = pillow.mesh.pts.map(([x, z]) => [x, pillow.height(x, z), z]);
  return {mat, vertices: toVertices(pts3, pillow.mesh.tris, uv)};
}

/** The surface of several pillows: wherever they overlap, the higher one shows. */
export const surfaceOf = pillows => (x, z) => { let y = 0; for (const p of pillows) y = Math.max(y, p.height(x, z)); return y; };

/**
 * A thin sheet of cut metal following `surface`, lifted `lift` above it (and `shift` for a part whose plane sits elsewhere).
 * @param {number[][]} poly
 * @param {(x: number, z: number) => number} surface
 * @param {number} mat
 * @param {{lift?: number, shift?: number, target?: number, uv?: (p: number[]) => number[]}} [opts]
 */
export function sheet(poly, surface, mat, {lift = .22, shift = 0, target, uv = plateUv} = {}) {
  const outline = cleanPolygon(poly);
  if (outline.length < 3) throw new Error('sheet: need a polygon of at least 3 points');
  const mesh = refine(outline, target ?? 1.4);
  const pts3 = mesh.pts.map(([x, z]) => [x, surface(x, z) + lift + shift, z]);
  return {mat, vertices: toVertices(pts3, mesh.tris, uv)};
}

/** A line of cut metal (tsukegaki) of width `w` following `surface`. `d` is a polyline of [x, z]. */
export function strip(d, w, surface, mat, {lift = .2, shift = 0, uv = plateUv} = {}) {
  const closed = d.length > 2 && hyp(d[0][0] - d.at(-1)[0], d[0][1] - d.at(-1)[1]) <= 1e-6;
  const line = cleanPolygon(closed ? d.slice(0, -1) : d);
  const pts = closed ? [...line, line[0]] : line, dense = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(hyp(b[0] - a[0], b[1] - a[1]) / 1.6));
    for (let k = 0; k < n; k++) dense.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  dense.push(pts.at(-1));
  const pts3 = [], tris = [];
  dense.forEach((p, i) => {
    const a = dense[Math.max(0, i - 1)], b = dense[Math.min(dense.length - 1, i + 1)], l = hyp(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l * w / 2, nz = (b[0] - a[0]) / l * w / 2;
    for (const s of [1, -1]) { const x = p[0] + nx * s, z = p[1] + nz * s; pts3.push([x, surface(x, z) + lift + shift, z]); }
  });
  for (let i = 0; i < dense.length - 1; i++) { const a = i * 2; tris.push([a, a + 1, a + 2], [a + 1, a + 3, a + 2]); }
  return {mat, vertices: toVertices(pts3, tris, uv)};
}

/** A small round disc of cut metal, for an eye or a nostril. */
export function dot(x, z, r, surface, mat, opts = {}) {
  const ring = Array.from({length: 12}, (_, i) => [x + Math.cos(i / 12 * 6.2832) * r, z + Math.sin(i / 12 * 6.2832) * r]);
  return sheet(ring, surface, mat, {target: r * 3, ...opts});
}

/** Chunks of the same material are merged, in the order materials first appear, as a part's `mesh`. */
export function mergeChunks(chunks) {
  const by = new Map();
  for (const c of chunks) { if (!c.vertices.length) continue; if (!by.has(c.mat)) by.set(c.mat, []); const into = by.get(c.mat); for (let i = 0; i < c.vertices.length; i++) into.push(c.vertices[i]); }
  return [...by].map(([mat, vertices]) => ({mat, vertices}));
}

/** The centre of the two feet that pin a bird to its twig: the last point of each of its last two lines. */
export function feetCentre(lines) {
  const feet = lines.slice(-2).map(l => l.d.at(-1));
  return [(feet[0][0] + feet[1][0]) / 2, (feet[0][1] + feet[1][1]) / 2];
}

/** Moves the vertices of chunks, shifting their uv with them when uv carries a plate position (the bird's centre). */
export function shiftChunks(chunks, dx, dz, shiftUv = false) {
  return chunks.map(c => {
    const v = c.vertices.slice();
    for (let i = 0; i < v.length; i += 8) { v[i] += dx; v[i + 2] += dz; if (shiftUv) { v[i + 6] += dx; v[i + 7] += dz; } }
    return {mat: c.mat, vertices: v};
  });
}

// ---- compositions -------------------------------------------------------------------------------------------------

/** Inari's messenger. Draw in the plane of the lid, measured up from the cap of the pedestal.
 * Short quadratic arcs share their endpoints. Ears, muzzle, neck and brush all belong to one skin. */
export function meshFox(stone, body, flip, s, base) {
  const [cx, cz] = body.anchor;
  const point = (u, v) => [cx + flip * u * s, cz - (base + v) * s];
  const curve = ([u, v], ...arcs) => {
    const path = [point(u, v)];
    for (const [a, b, x, y] of arcs) {
      const steps = Math.max(2, Math.ceil((hyp(a - u, b - v) + hyp(x - a, y - b)) / 3));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, w = 1 - t;
        path.push(point(w*w*u + 2*w*t*a + t*t*x, w*w*v + 2*w*t*b + t*t*y));
      }
      u = x; v = y;
    }
    return path;
  };
  const outline = curve([22, 39],
    // Bridge of the nose, brow, far ear, crown and nearer ear.
    [18, 39.4, 14, 41], [11, 45, 8, 45.5], [8.4, 51, 7, 55],
    [3, 51, 2, 46.6], [.5, 46.6, -1, 46], [-4, 51, -9, 53],
    [-9.4, 46, -6.5, 41], [-7, 38, -10, 35], [-8, 35, -6, 36],
    [-7, 33, -9, 32], [-6, 32, -4, 33],
    // Concave nape, sloping back, fold where the tail leaves the haunch.
    [-3, 29, -8, 23], [-14, 17, -13, 8], [-18, 11, -16, 21],
    [-13, 33, -23, 40], [-21, 35, -25, 28], [-29, 22, -28, 16],
    [-27, 18, -26, 18.5], [-29, 7, -18, 2], [-12, -.6, -5, -.6],
    // Hind foot, two front paws and the taper of the foreleg.
    [0, -.8, 2, -.4], [3, 1, 1, 2], [0, 2.5, -2, 2.5],
    [1, 5, 2.5, 12], [3.5, 7, 3.5, 2], [3.4, -.4, 5, -.5],
    [8, -.9, 14, -.5], [14, 1.7, 10, 2.5], [9, 8, 10, 15],
    [13, 23, 10, 29], [12, 28, 13, 27.5], [12, 31, 10, 34],
    [15, 34, 21, 37], [22.5, 37.6, 22, 39]);
  outline.pop();
  body.fills.push({d: outline, soft: .25, crisp: .9});

  // Roll the edge once. The modelling of cheek, shoulder, bent thigh and brush
  // stays continuous across the neck and hips, independent of the inlaid details.
  const skin = makePillow(outline, {h: 2.1*s, round: 2.8*s, target: 1.5*s, coarse: 2.1*s});
  const surface = (x, z) => {
    const u = flip*(x - cx)/s, v = (cz - z)/s - base;
    const swell = (a, b, rx, ry) => Math.exp(-(((u-a)/rx)**2 + ((v-b)/ry)**2));
    return skin.height(x, z) * (1 + .74*swell(4, 39, 7, 5) + .52*swell(5, 23, 4, 10)
      + .86*swell(-6, 11, 6, 8) + .55*swell(-22, 20, 5, 11));
  };
  const lift = .21*s, chunks = [pillowChunk({...skin, height: surface}, MAT.kirigin)];
  const inlay = (mat, d) => chunks.push(sheet(d, surface, mat, {lift, target: .65*s}));
  const line = (mat, w, d) => chunks.push(strip(d, w*s, surface, mat, {lift}));
  // Gold inner ear and fur strokes, lacquer almond and nose.
  inlay(MAT.kirikane, curve([-7.5, 50.5], [-3, 47, -2, 42.5], [-5, 42, -5.5, 43], [-7, 46, -7.5, 50.5]));
  inlay(MAT.lacquer, curve([4, 41.8], [7, 40.4, 11.2, 40], [7, 37, 4, 41.8]));
  inlay(MAT.lacquer, curve([19.3, 38.8], [22.8, 39.2, 21, 37.2], [19.8, 37, 19.3, 38.8]));
  line(MAT.lacquer, .38, curve([19, 37.2], [15, 35.8, 11, 36.8]));
  line(MAT.kirikane, .6, curve([1, 40], [2, 37, 7, 36]));
  line(MAT.kirikane, .5, curve([-.5, 38.5], [.5, 36, 3.5, 35]));
  // A narrow collar with a gold bell. Keep the breast silver.
  inlay(MAT.coral, curve([-3.8, 31.6], [2, 29, 10.4, 28.6], [11, 28, 11, 26.2], [2, 26.5, -4.1, 30]));
  chunks.push(dot(...point(8.7, 25), 1.65*s, surface, MAT.kirikane, {lift}));
  line(MAT.kirikane, .58, curve([7.7, 18], [6.2, 9, 7.2, 2], [9, 2, 9.3, .6]));
  line(MAT.kirikane, .66, curve([-9, 15], [-3, 19, -.8, 13], [1, 8, -5, 3.5]));
  line(MAT.kirikane, .7, curve([-10, 3], [-23, 6, -22, 19], [-22, 25, -21, 28]));
  line(MAT.kirikane, .45, curve([-16, 4], [-25, 9, -24, 18]));
  body.mesh = mergeChunks(chunks);

  const plinth = makePillow(stone.fills[0].d, {h: 1.9*s, round: 1.4*s, dome: .04, target: s});
  stone.mesh = mergeChunks([
    pillowChunk(plinth, MAT.kirikane),
    ...stone.lines.map(({d, w}) => strip(d, w*s, plinth.height, MAT.kirigin, {lift})),
  ]);
}

/** Place the Forma mesh and its picking outlines in the carrier's rest frame. */
export function meshPhoenix(p, scale) {
  const [cx, cz] = p.anchor;
  const chunks = phoenixMesh.map(piece => {
    const points = piece.vertices.map(([x, y, z]) => [cx + scale*x, scale*y, cz + scale*z]);
    p.fills.push({d: piece.outline.map(i => [points[i][0], points[i][2]]), soft: .1, crisp: .9});
    const vertices = [];
    for (const index of piece.indices) {
      const point = points[index];
      vertices.push(...point, ...piece.normals[index], point[0], point[2]);
    }
    return {mat: MAT[piece.material], vertices};
  });
  p.mesh = mergeChunks(chunks);
}

/** Uguisu: a silver body, head, bill and tail, with a gold wing and legs, and a lacquer eye. Built where the perch was drawn. */
export function meshBird(p, flip, S) {
  const [bodyF, headF, billF, tailF] = p.fills;
  const body = makePillow(bodyF.d, {h: 4.8, round: 3.4, dome: .12}), head = makePillow(headF.d, {h: 5.4, round: 2.8, dome: .1});
  const bill = makePillow(billF.d, {h: 1.8, round: 1.2, dome: 0}), tail = makePillow(tailF.d, {h: 2.6, round: 1.6, dome: 0});
  const surface = surfaceOf([body, head, bill, tail]);
  const chunks = [body, head, bill, tail].map(q => pillowChunk(q, MAT.kirigin, {uv: () => [p.anchor[0], p.anchor[1]]}));
  const hc = headF.d.reduce(([x, z], q) => [x + q[0] / headF.d.length, z + q[1] / headF.d.length], [0, 0]);
  const opts = {lift: .18, uv: () => [p.anchor[0], p.anchor[1]]};
  const [ax, az] = p.anchor, f = (dx, dz) => [ax + dx * flip * S, az + dz * S];
  chunks.push(strip(p.lines[0].d, .9, surface, MAT.kirikane, opts));
  chunks.push(strip([f(-1.8, -3.7), f(-6.8, -1.8)], .8, surface, MAT.kirikane, opts));
  chunks.push(strip([f(-5.4, -3.2), f(-12, -.4)], .8, surface, MAT.kirikane, opts));
  for (const l of p.lines.slice(-2)) chunks.push(strip(l.d, .9, surface, MAT.kirikane, opts));
  chunks.push(dot(hc[0] + flip * S * .3, hc[1] - S * .15, .8, surface, MAT.lacquer, opts));
  p.mesh = mergeChunks(chunks);
}

/** Kogetsudai: a silver truncated cone with a raised level crown and the sand's rakings laid on its flank. */
export function meshSandCone(p, cx, zBase, halfW, top) {
  const [flank, crown] = p.fills;
  const cone = makePillow(flank.d, {h: 15, round: 9, dome: .08}), disc = makePillow(crown.d, {h: 16.6, round: 1.6, dome: 0});
  const surface = surfaceOf([cone, disc]);
  const chunks = [pillowChunk(cone, MAT.silver), pillowChunk(disc, MAT.silver)];
  chunks.push(strip(p.lines[0].d, .8, surface, MAT.kirigin, {lift: .2}));
  const r = halfW * .43;
  for (let k = 1; k <= 4; k++) {
    const t = k / 5, z = top + (zBase - top) * t, hw = (r + (halfW - r) * t) * .94;
    const arc = Array.from({length: 25}, (_, i) => { const u = i / 24; return [cx - hw + 2 * hw * u, z + Math.sin(u * Math.PI) * hw * .2]; });
    chunks.push(strip(arc, .8, surface, MAT.kirigin, {lift: .18}));
  }
  p.mesh = mergeChunks(chunks);
}

/** The small shinnuri vessel on the cone, with the moon's reflection and silver light lines laid inside its mouth. */
export function meshMoonBowl(bowl, reflection, light) {
  const vessel = makePillow(bowl.fills[0].d, {h: 10, round: 5.5, dome: .1}), surface = surfaceOf([vessel]);
  bowl.mesh = mergeChunks([pillowChunk(vessel, MAT.lacquer), strip(bowl.lines[0].d, .9, surface, MAT.kirikane, {lift: .25})]);
  reflection.mesh = [sheet(reflection.fills[0].d, surface, MAT.aogai, {lift: .3, target: 1.8})];
  light.mesh = mergeChunks(light.fills.map(f => sheet(f.d, surface, MAT.kirigin, {lift: .5, target: 1.8})));
}

/** Nakagyo's moat wall: a low block of mura lacquer with its stone courses laid in black. */
export function meshWall(p) {
  const block = makePillow(p.fills[0].d, {h: 7, round: 3, dome: 0, target: 2.6, coarse: 24}), surface = surfaceOf([block]);
  p.mesh = mergeChunks([pillowChunk(block, MAT.mura), ...p.lines.map(l => strip(l.d, Math.max(.9, l.w * 1.2), surface, MAT.lacquer, {lift: .12}))]);
}
