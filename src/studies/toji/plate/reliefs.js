// Relief pieces: things on the lid whose form comes from a picture's height and normal maps (docs/adr/0035), not from code.
// scripts/build-reliefs.py bakes a ward's atlas; here a piece becomes a part, and parts become grids the shader raises by the
// atlas's height. Material, light and motion are the plate's own (mat.js, three-pack.js).
import {MAT, KIND, basePart, footAt} from './vocab.js';
import {appendPartVertex} from './mesh-geometry.js';
import {wardSeason} from './season.js';
import fushimi from './reliefs/fushimi.js';
import higashiyama from './reliefs/higashiyama.js';
import kamigyo from './reliefs/kamigyo.js';
import kita from './reliefs/kita.js';
import minami from './reliefs/minami.js';
import nakagyo from './reliefs/nakagyo.js';
import nishikyo from './reliefs/nishikyo.js';
import sakyo from './reliefs/sakyo.js';
import shimogyo from './reliefs/shimogyo.js';
import ukyo from './reliefs/ukyo.js';
import yamashina from './reliefs/yamashina.js';

/** Ward → its baked pieces. The atlas picture is reliefs/<name>.avif; a season may bring another in its place (season.js). */
const ATLASES = Object.freeze({
  W_FUSHIMI: {name: 'fushimi', pieces: fushimi},
  W_HIGASHIYAMA: {name: 'higashiyama', pieces: higashiyama},
  W_KAMIGYO: {name: 'kamigyo', pieces: kamigyo},
  W_KITA: {name: 'kita', pieces: kita},
  W_MINAMI: {name: 'minami', pieces: minami},
  W_NAKAGYO: {name: 'nakagyo', pieces: nakagyo},
  W_NISHIKYO: {name: 'nishikyo', pieces: nishikyo},
  W_SAKYO: {name: 'sakyo', pieces: sakyo},
  W_SHIMOGYO: {name: 'shimogyo', pieces: shimogyo},
  W_UKYO: {name: 'ukyo', pieces: ukyo},
  W_YAMASHINA: {name: 'yamashina', pieces: yamashina},
});
const atlasNameOf = ward => wardSeason(ward)?.name ?? ATLASES[ward]?.name;
export const reliefAtlasUrl = ward => atlasNameOf(ward) && new URL(`./reliefs/${atlasNameOf(ward)}.avif`, import.meta.url).href;
/** The light that does not move, baked over the same atlas (scripts/bake-light.py). */
const lightNameOf = ward => wardSeason(ward)?.light ?? atlasNameOf(ward);
/** Wards whose pieces have been changed since their light was baked: drawn without it until it is baked again. None goes out to visitors like that. @type {Set<string>} */
export const UNLIT = new Set(['W_YAMASHINA']);
export const reliefLightUrl = ward => !UNLIT.has(ward) && lightNameOf(ward) && new URL(`./reliefs/${lightNameOf(ward)}-light.avif`, import.meta.url).href;
/** A ward's piece as the season has it; null when the season has none. A name nobody knows is a mistake in the composition. */
function bakedPiece(ward, piece) {
  const own = ATLASES[ward].pieces, {pieces = own, mats = {}} = wardSeason(ward) ?? {};
  if (!(piece in own) && !(piece in pieces)) throw Error(`${ward}: no relief piece ${piece}`);
  if (mats[piece] === null || !pieces[piece]) return null;
  return mats[piece] ? {...pieces[piece], mats: mats[piece]} : pieces[piece];
}

/** The atlas's material classes in channel order (CLASSES in scripts/build-reliefs.py, then its snow), and how many LIFT_STEPs each lies up: snow is on top of all. */
const CLASSES = Object.entries({gold: 4, silver: 3, dark: 2, red: 1, snow: 5});
/** Plate units to a grid cell (CELL_BLOCK in scripts/build-reliefs.py is the same at full size), and the fewest cells up a piece. */
export const CELL = 3;
const MIN_ROWS = 6;
/** Materials of one piece overlap by a hair where they meet: each lies this much above the next, so no two share a surface. */
const LIFT_STEP = .15;
/** Mist lies over the foot of a hall: higher than a lying building's relief. */
const MIST_LIFT = 12;

/**
 * Whether a material lies anywhere in a stretch of a piece (u0 to u1 across, v0 to v1 down, shares of the whole piece), from the blocks
 * the atlas was baked with (docs/adr/0066). Powder has none and is drawn whole.
 * @param {{grid: number[]} & Record<string, any>} cells @param {string} name @returns {(u0: number, u1: number, v0: number, v1: number) => boolean}
 */
function coverOf(cells, name) {
  const {grid: [cols, rows], [name]: packed} = cells;
  if (!packed) throw Error(`relief atlas without the cells of ${name}: rebuild it (scripts/build-reliefs.py)`);
  const bytes = Uint8Array.from(atob(packed), c => c.charCodeAt(0)), hair = 1e-6; // of a block: an edge shared with the next one is not in it
  return (u0, u1, v0, v1) => {
    for (let j = Math.floor(v0 * rows + hair); j < v1 * rows - hair; j++) for (let i = Math.floor(u0 * cols + hair); i < u1 * cols - hair; i++) {
      const bit = j * cols + i;
      if (bytes[bit >> 3] & (128 >> (bit & 7))) return true;
    }
    return false;
  };
}

/**
 * A baked piece standing with its foot at (x, z), as parts: one, or one per band for a tower (bands, from the ground up, each rising
 * on its own). piece: its name in the atlas when that is not the id; attach: the group it stands with; scale: against the baked size;
 * motionWith: the part it moves as one with, and base: that part's foot, which it then turns about.
 * scene: what lies over what in the picture, and so rises with it (createLife); over: how far in front of the others of its scene it is drawn, whatever
 * their heights (plate units along the view; it moves nothing). footLine: footAt. flow: vocab.js.
 * @param {string} ward @param {string} id @param {number} x @param {number} z
 * @param {{kind?: number, layer?: number, piece?: string, group?: string, attach?: string, order?: number, lift?: number, scale?: number, motionWith?: string, base?: number[], scene?: string, over?: number, footLine?: number[][], flow?: import('./vocab.js').Flow}} [opts]
 */
export function relief(ward, id, x, z, {kind = KIND.pine, layer = 3, piece = id, group = id, attach, order = 0, lift = 0, scale = 1, motionWith, base = [x, z], scene, over = 0, footLine, flow} = {}) {
  const baked = bakedPiece(ward, piece);
  if (!baked) return [];
  const {h: height, aspect, foot, rise: full, mats, tile: [u, v, du, dv], fills, bands = [], perch, powder = false, kiri = 0, cells} = baked;
  const h = height * scale, rise = powder ? 0 : full * scale; // powder lies flush: its swell is in the normals alone
  const w = h * aspect, left = x - foot * w, top = z - h, cuts = [0, ...bands, 1], storeys = fills.length;
  const layers = CLASSES.flatMap(([name, step], channel) => (mats[name] ? [[MAT[mats[name]], channel, lift + (powder ? 0 : step * LIFT_STEP)]] : []));
  const at = ([a, b]) => [left + a * w, top + b * h];
  return fills.map((outlines, i) => {
    const [a, b] = [cuts[i], cuts[i + 1]], storey = storeys - 1 - i;
    return {
      ...basePart(storeys > 1 ? `${id}-${storey}` : id, kind, layer, layers[0][0], base, {group, attach, reach: 1, order: order + storey}),
      ...(motionWith && {motionWith}), ...(scene && {scene}), ...(footLine && {footLine}), ...(flow && {flow}),
      ...(perch && {perch: [...at(perch), perch[2] * rise]}),
      relief: {rect: [left, top + a * h, w, (b - a) * h], tile: [u, v + a * dv, du, (b - a) * dv], band: [a, b], cells, rise, layers, powder, kiri, ...(over && {over})},
      fills: outlines.map(d => ({d: d.map(at), soft: 0, crisp: 0})),
    };
  }).reverse();
}

/**
 * A piece cut out of a picture of the whole lid (`place` in its json), laid back where it was, or moved from there (shift).
 * @param {string} ward @param {string} id @param {Parameters<typeof relief>[4] & {shift?: [number, number]}} [opts]
 */
export function placed(ward, id, {shift = [0, 0], ...opts} = {}) {
  const baked = bakedPiece(ward, opts.piece ?? id);
  return baked ? relief(ward, id, baked.home[0] + shift[0], baked.home[1] + shift[1], opts) : [];
}

/** Mountains and mist: gold powder sprinkled thinner and thinner (maki-bokashi), lying in the lid. Mist floats over what it crosses. */
export const reliefHill = (ward, id, x, z) => relief(ward, id, x, z, {kind: KIND.hill, layer: 1});
export const reliefMist = (ward, id, x, z, piece = id) => relief(ward, id, x, z, {kind: KIND.mist, layer: 1, lift: MIST_LIFT, piece});

/** Fallen leaves, steps: a low inlay flush with the lid, which never stands. */
export const reliefInlay = (ward, id, x, z, opts) => relief(ward, id, x, z, {kind: KIND.still, layer: 1, ...opts});

/**
 * A bird facing right, and the same bird facing left (the piece `<id>-left`), each on its perch: [x, z, 1 or -1, the tree it sits in,
 * how far above the branch it is laid]. The last is for a bird whose head would lie in the needles: plate units, the least that clears it.
 */
export const reliefBird = (ward, id, perches) => perches.flatMap(([x, z, flip, attach, clear = 0, branch], order) =>
  relief(ward, `${id}-${order}`, x, z, {kind: KIND.bird, layer: 1, piece: flip < 0 ? `${id}-left` : id, group: id, attach, order, lift: clear}).map(p => branch ? {...p, branch} : p));

/** A bird's part moved onto its perch [x, z, height] in the tree that carries it. */
export function perchRelief(p, [x, z, height]) {
  const dx = x - p.anchor[0], dz = z - p.anchor[1], {rect: [left, top, w, h], layers} = p.relief;
  return {...p,
    relief: {...p.relief, rect: [left + dx, top + dz, w, h], layers: layers.map(([mat, channel, lift]) => [mat, channel, lift + height])},
    fills: p.fills.map(f => ({...f, d: f.d.map(([a, b]) => [a + dx, b + dz])}))};
}

/**
 * Relief parts as grids, grouped by material: Map(mat → Float32Array in the PART_VERTEX layout). position is the rest point (y: `over`),
 * normal carries (rise, lift, 1 for what sinks into the lacquer: a bird while it is at its other perch, a leaf at the end of its course), uv the atlas point, and flag
 * the channel of the atlas that covers this material and the share of the piece's ground that carries cut foil (kiri). powder picks the sprinkled pieces (mountains, mist) or the solid ones.
 * A solid grid has only the cells its material lies in; the rest would be raised, lit and thrown away.
 */
export function reliefsByMaterial(parts, powder = false) {
  const out = new Map();
  for (const p of parts) for (const [mat, channel, lift] of p.relief?.powder === powder ? p.relief.layers : []) {
    const {rect: [x, z, w, h], tile: [u, v, du, dv], band: [a0, b0], rise, kiri} = p.relief;
    const rows = Math.max(MIN_ROWS, Math.round(h / CELL)), cols = Math.max(MIN_ROWS, Math.round(w / CELL));
    const owner = at => [p.index, footAt(p, at), ...p.anchor], over = p.relief.over ?? 0, sinks = p.kind === KIND.bird || p.flow?.sinks ? 1 : 0, style = [p.hinge, mat, channel, kiri], list = out.get(mat) ?? [];
    const vertex = (i, j) => appendPartVertex(list, [x + w * i / cols, over, z + h * j / rows, rise, lift, sinks, u + du * i / cols, v + dv * j / rows], 0, owner(x + w * i / cols), style);
    const lies = powder ? () => true : coverOf(p.relief.cells, CLASSES[channel][0]), down = j => a0 + (b0 - a0) * j / rows;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      if (!lies(i / cols, (i + 1) / cols, down(j), down(j + 1))) continue;
      for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) vertex(i + a, j + b);
    }
    out.set(mat, list);
  }
  return new Map([...out].sort(([a], [b]) => a - b).map(([mat, list]) => [mat, new Float32Array(list)]));
}
