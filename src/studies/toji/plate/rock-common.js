// What the two rock builders share while both exist (docs/plans/2026-12-06-rocks-v4.md §5.2): crag-mesh.js (the upright crags) and
// rock-mesh.js (the lobed rocks). The footprint of a height field on a grid, the cut-gold square laid on a crag's face, and the
// numbers of a lobed rock's face that its mesh and its shader both read.
// Pure geometry, no imports.

/**
 * A cut-gold square on a rock. `size` is its side: the smallest square that still reads as a square at the home view (the real
 * squares are 2-3% of a lobe's width, far under that floor; plan §5.1). `pitch` is the spacing of a group's rows and columns, and
 * depends on `size` (a gap of about a third of a square). `lift` is how far a square lies above the face it is laid on.
 */
export const KIRI_TILE = Object.freeze({size: 2.1, pitch: 2.75, lift: .16, /** a group's turn when its entry gives none */ turn: .3});
/**
 * The face of a lobed rock (rock-mesh.js writes it into each vertex's uv, three-pack.js turns it into the shader's constants; lid
 * units unless said). The piece (rock-front.jpg) has ~50 flecks across a lobe, a fleck about .4 wide: at the most the plate is
 * enlarged (3x, ~.7 units a pixel) that is under a pixel, so the flecks are sized for that view, not to the piece (the advisers,
 * 2026-12-10): about 3.5 pixels a cell and 1.6-2.4 pixels a fleck there; at the home view (1x) they show as their bands only.
 *   cap        the distance to a lobe's visible outline is counted up to here (uv.x); a flat block is merged only where all of it is
 *              this far in, so the bands below are never smeared across a large quad. Must exceed lip and clear.
 *   lip        the paler lacquer lip just inside every outline fades out over this width
 *   line       the kakiwari: a thin line of bare ground lacquer this wide along every outline, inside the lip (narrower than it)
 *   clear      no cut gold lies this close to an outline (the piece keeps a clean band of lacquer there)
 *   clearFade  and the band's inner edge is not a ruled line: the flecks come in over this width
 *   cell, slot the cut gold is laid in order (the user, 2026-12-10: its point is the ordered rows; a dust fills between): rows
 *              `cell` apart, a diamond every `slot` along a row, each row shifted half a slot, so they also read as diagonals
 *   fleck      a diamond's width across its corners, smallest and largest (not all one size)
 *   drawPx     from how many pixels a cell holds to how many its diamonds come in one by one; under the first, a cell shows as
 *              its mean cover (flecks a pixel or two apart only alias into stripes)
 *   reach      a group of cut gold written in the ward's file (its KIRI_TILE grid read as an area) thins out over this distance
 *   stray      the share of flecks, away from any group, that still lie scattered over the face (uv.y)
 *   band, bandFloor  the flecks gather in drifting bands this far apart; between bands this share of them remains
 *   dust       the size of the specks of the fine gold dust between the rows (under a pixel it shows as its mean tone)
 *   grain      the spacing of the grains of gold in an inlay's floor
 */
export const LOBE_FACE = Object.freeze({cap: 1.8, lip: 1.5, line: .6, clear: .8, clearFade: .6, cell: 2.45, slot: 2.2, fleck: [1.12, 1.68], drawPx: [2.5, 3.5], reach: 4, stray: .7, band: 7, bandFloor: .15, dust: .5, grain: .32});
if (LOBE_FACE.cap <= Math.max(LOBE_FACE.lip, LOBE_FACE.clear + LOBE_FACE.clearFade) || LOBE_FACE.line >= LOBE_FACE.lip) throw new Error('LOBE_FACE: cap must exceed the lip and the clean band');
/**
 * The face of a traced (crisp) rock (rock-mesh.js EDGE.crisp; three-pack.js PART_CRISP_GLSL), as Maki defined it off the Hatsune
 * table's side (2026-12-10, .shots/v4-rocks-line/ask-maki-define-answer.md, local). Lid units unless said; the names as in LOBE_FACE.
 *   cap        the distances to the outline are counted up to here
 *   line       the kakiwari, only along the cluster's outer outline (between two pieces the nearer one's ridge shades the seam)
 *   pale       the cream line along a piece's near edge only (pieces that keep a thick near edge: rise.lip), this wide
 *   paleColour its colour, paleRough its roughness
 *   paleBase   how a vertex says it lies nearer a pale edge than a dark one: it is written as paleBase + cap minus its distance
 *              (reversed and far over cap, so a triangle between the two kinds reads as the clean inside, not as a line)
 *   clear, clearFade  no cut gold this close to an outline, and its edge fades over this width
 *   cell, slot, fleck  the ordered rows (the user's, 2026-12-10), finer than the Minami ones: the photo's flecks are ~1 apart
 *   full       a piece shows its powder's colour where its share of cut gold reaches this; below, toward 0, its bare lacquer
 *   dust       how much of the face the fine dust covers where the share is 1 (it follows the share: none where there is no powder)
 *   kiriColour the cut gold's colour (one for the whole rock: the photo shows no difference between pieces)
 *   holeClear  no cut gold or dust this close outside an inlay's edge: the hole is the rock's one eye, kept clean (Maki, 2026-12-10)
 */
export const CRISP_FACE = Object.freeze({cap: 1.8, line: .6, pale: .8, paleColour: '#efe6c8', paleRough: .3, paleBase: 10, clear: .8, clearFade: .6,
  cell: 1.2, slot: 1.1, fleck: [.55, .82], full: .3, dust: .3, kiriColour: '#ead9a0', holeClear: 1.5});
if (CRISP_FACE.cap <= Math.max(CRISP_FACE.pale, CRISP_FACE.clear + CRISP_FACE.clearFade) || CRISP_FACE.paleBase <= 2 * CRISP_FACE.cap) throw new Error('CRISP_FACE: cap must exceed the pale line and the clean band, paleBase lie far past cap');
/**
 * A rock part's footprint for the bake and for picking: its outline loops are simplified to within `tol` units (a few dozen
 * points), each drawn with this much shishiai swell (`soft`) and crisp relief (`crisp`); the part's anchor stands `back` units
 * behind the nearest point of its outline, so it sorts with what stands at its foot.
 * @type {{readonly tol: number, readonly soft: number, readonly crisp: number, readonly back: number}}
 */
export const ROCK_FOOTPRINT = Object.freeze({tol: .22, soft: .35, crisp: .7, back: 2});

/** Marching squares of {h > .05} over a grid of (nx + 1) by (nz + 1) samples: the closed outlines (arrays of [x, z]) of the footprint. */
export function outlines(h, x0, z0, nx, nz, step) {
  const iso = .05, v = (i, j) => h[j * (nx + 1) + i] - iso, segs = [];
  const lerp = (a, b, pa, pb) => { const t = pa / (pa - pb); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [x0 + a * step, z0 + b * step]), V = [v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)];
    const code = V.reduce((m, q, k) => m | (q > 0 ? 1 << k : 0), 0);
    if (code === 0 || code === 15) continue;
    const e = k => lerp(P[k], P[(k + 1) % 4], V[k], V[(k + 1) % 4]);
    const tbl = {1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[0, 2]], 10: [[0, 1], [2, 3]], 11: [[1, 2]], 12: [[1, 3]], 13: [[0, 1]], 14: [[3, 0]]};
    for (const [a, b] of tbl[code]) segs.push([e(a), e(b)]);
  }
  // Chain the segments into loops by their end points.
  const key = p => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`, used = new Set();
  const ends = new Map();
  segs.forEach((s, i) => { for (const p of s) { const k = key(p); (ends.get(k) ?? ends.set(k, []).get(k)).push(i); } });
  const loops = [];
  for (let i = 0; i < segs.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    const loop = [segs[i][0], segs[i][1]];
    for (let guard = 0; guard < 100000; guard++) {
      const last = loop[loop.length - 1], next = (ends.get(key(last)) ?? []).find(j => !used.has(j));
      if (next === undefined) break;
      used.add(next);
      const s = segs[next];
      loop.push(key(s[0]) === key(last) ? s[1] : s[0]);
    }
    if (loop.length > 6) loops.push(loop);
  }
  return loops;
}

export const polyArea = d => Math.abs(d.reduce((s, [x, z], i) => { const [x2, z2] = d[(i + 1) % d.length]; return s + x * z2 - x2 * z; }, 0)) / 2;

/** Drops points that lie within `tol` of the line between their neighbours, so a footprint is a few dozen points. */
export function simplify(d, tol) {
  let out = d.slice(0, -1);
  for (let again = true; again && out.length > 8;) {
    again = false;
    for (let i = 0; i < out.length && out.length > 8; i++) {
      const a = out[(i + out.length - 1) % out.length], p = out[i], b = out[(i + 1) % out.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      if (l < 6 && Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / l < tol) { out.splice(i, 1); i--; again = true; }
    }
  }
  return out;
}
