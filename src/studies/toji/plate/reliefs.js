// Relief pieces: things on the lid whose form comes from a picture's height and normal maps (docs/adr/0035), not from code.
// scripts/build-reliefs.py bakes a ward's atlas; here a piece becomes parts, one per material, and parts become a grid the
// shader raises by the atlas's height. Material, light and motion are the plate's own (mat.js, three-pack.js).
import {MAT, KIND, basePart} from './vocab.js';
import {appendPartVertex} from './mesh-geometry.js';
import minami from './reliefs/minami.js';

/** Ward → its baked pieces. The atlas picture is reliefs/<name>.avif. */
const ATLASES = Object.freeze({W_MINAMI: {name: 'minami', pieces: minami}});
export const reliefAtlasUrl = ward => ATLASES[ward] && new URL(`./reliefs/${ATLASES[ward].name}.avif`, import.meta.url).href;

/** Grid cells up a piece; across it follows the piece's aspect. */
const ROWS = 48;
/** How far the first material lies above the second where they meet, so the two never share a surface. */
const OVERLAP_LIFT = .5;

/**
 * A pine standing at (x, z), h high: gold foliage over silver wood. Same ids, kind and hinge as a stamped tree (trees.js), so
 * it wakes, sways and carries the bird the same way.
 */
export function reliefPine(ward, id, x, z, h) {
  const piece = ATLASES[ward].pieces[id], w = h * piece.aspect, left = x - piece.foot * w, top = z - h;
  const at = ([u, v]) => [left + u * w, top + v * h];
  const perch = [...at(piece.perch), h * piece.height * .5];
  const part = (suffix, order, mat, channel) => ({
    ...basePart(`${id}-${suffix}`, KIND.pine, 3, mat, [x, z], {group: id, reach: 1, order}), perch,
    relief: {rect: [left, top, w, h], tile: piece.tile, height: h * piece.height, channel, lift: channel ? 0 : OVERLAP_LIFT},
    fills: piece.fills[channel].map(d => ({d: d.map(at), soft: 0, crisp: 0})),
  });
  return [part('trunk', 0, MAT.silver, 1), part('leaf-0', 1, MAT.gold, 0)];
}

/**
 * Relief parts as grids, grouped by material: Map(mat → Float32Array in the PART_VERTEX layout). position is the rest point (y 0),
 * normal carries (height, lift, 0), uv the atlas point, and flag the channel of the atlas that covers this material.
 */
export function reliefsByMaterial(parts) {
  const out = new Map();
  for (const p of parts) {
    if (!p.relief) continue;
    const {rect: [x, z, w, h], tile: [u, v, du, dv], height, lift, channel} = p.relief;
    const cols = Math.max(1, Math.round(ROWS * w / h)), owner = [p.index, p.foot, ...p.anchor], style = [p.hinge, p.mat, channel, 0];
    const list = out.get(p.mat) ?? [];
    const vertex = (i, j) => appendPartVertex(list, [x + w * i / cols, 0, z + h * j / ROWS, height, lift, 0, u + du * i / cols, v + dv * j / ROWS], 0, owner, style);
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < cols; i++) {
      for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) vertex(i + a, j + b);
    }
    out.set(p.mat, list);
  }
  return new Map([...out].sort(([a], [b]) => a - b).map(([mat, list]) => [mat, new Float32Array(list)]));
}
