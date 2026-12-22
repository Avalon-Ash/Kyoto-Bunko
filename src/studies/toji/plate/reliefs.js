// Relief pieces: things on the lid whose form comes from a picture's height and normal maps (docs/adr/0035), not from code.
// scripts/build-reliefs.py bakes a ward's atlas; here a piece becomes a part, and parts become grids the shader raises by the
// atlas's height. Material, light and motion are the plate's own (mat.js, three-pack.js).
import {MAT, KIND, basePart} from './vocab.js';
import {appendPartVertex} from './mesh-geometry.js';
import {currentSeason} from './season.js';
import fushimi from './reliefs/fushimi.js';
import higashiyama from './reliefs/higashiyama.js';
import higashiyamaSpring from './reliefs/higashiyama-spring.js';
import higashiyamaWinter from './reliefs/higashiyama-winter.js';
import kamigyo from './reliefs/kamigyo.js';
import kita from './reliefs/kita.js';
import minami from './reliefs/minami.js';
import nakagyo from './reliefs/nakagyo.js';
import nishikyo from './reliefs/nishikyo.js';
import sakyo from './reliefs/sakyo.js';
import shimogyo from './reliefs/shimogyo.js';
import ukyo from './reliefs/ukyo.js';
import yamashina from './reliefs/yamashina.js';

/**
 * Ward → its baked pieces. The atlas picture is reliefs/<name>.avif. seasons: whole atlases that replace it in that season, so a
 * visitor fetches one atlas whatever the season; a piece a season leaves out is not drawn.
 */
const ATLASES = Object.freeze({
  W_FUSHIMI: {name: 'fushimi', pieces: fushimi},
  W_HIGASHIYAMA: {name: 'higashiyama', pieces: higashiyama, seasons: {
    spring: {name: 'higashiyama-spring', pieces: higashiyamaSpring},
    winter: {name: 'higashiyama-winter', pieces: higashiyamaWinter},
  }},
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
const atlasOf = ward => ATLASES[ward]?.seasons?.[currentSeason()] ?? ATLASES[ward];
export const reliefAtlasUrl = ward => atlasOf(ward) && new URL(`./reliefs/${atlasOf(ward).name}.avif`, import.meta.url).href;
/** The seasons a ward has an atlas of its own for. @returns {import('./season.js').Season[]} */
export const reliefSeasons = ward => /** @type {import('./season.js').Season[]} */ (Object.keys(ATLASES[ward]?.seasons ?? {}));
/** Whether any season of the ward has the piece: a name none has is a mistake in the composition. */
const isKnown = (ward, piece) => [ATLASES[ward], ...Object.values(ATLASES[ward].seasons ?? {})].some(({pieces}) => piece in pieces);

/** The atlas's material classes in channel order (CLASSES in scripts/build-reliefs.py). */
const CLASSES = ['gold', 'silver', 'dark', 'red'];
/** Plate units to a grid cell, and the fewest cells up a piece. */
const CELL = 3, MIN_ROWS = 6;
/** Materials of one piece overlap by a hair where they meet: each lies this much above the next, so no two share a surface. */
const LIFT_STEP = .15;
/** Mist lies over the foot of a hall: higher than a lying building's relief. */
const MIST_LIFT = 12;

/**
 * A baked piece standing with its foot at (x, z), as parts: one, or one per band for a tower (bands, from the ground up, each rising
 * on its own). piece: its name in the atlas when that is not the id; attach: the group it stands with; scale: against the baked size;
 * motionWith: the part it moves as one with, and base: that part's foot, which it then turns about.
 * @param {string} ward @param {string} id @param {number} x @param {number} z
 * @param {{kind?: number, layer?: number, piece?: string, group?: string, attach?: string, order?: number, lift?: number, scale?: number, motionWith?: string, base?: number[]}} [opts]
 */
export function relief(ward, id, x, z, {kind = KIND.pine, layer = 3, piece = id, group = id, attach, order = 0, lift = 0, scale = 1, motionWith, base = [x, z]} = {}) {
  const baked = atlasOf(ward).pieces[piece];
  if (!baked) {
    if (!isKnown(ward, piece)) throw Error(`${ward}: no relief piece ${piece}`);
    return [];
  }
  const {h: height, aspect, foot, rise: full, mats, tile: [u, v, du, dv], fills, bands = [], perch, powder = false} = baked;
  const h = height * scale, rise = powder ? 0 : full * scale; // powder lies flush: its swell is in the normals alone
  const w = h * aspect, left = x - foot * w, top = z - h, cuts = [0, ...bands, 1], storeys = fills.length;
  const layers = CLASSES.flatMap((name, channel) => (mats[name] ? [[MAT[mats[name]], channel, lift + (powder ? 0 : (CLASSES.length - channel) * LIFT_STEP)]] : []));
  const at = ([a, b]) => [left + a * w, top + b * h];
  return fills.map((outlines, i) => {
    const [a, b] = [cuts[i], cuts[i + 1]], storey = storeys - 1 - i;
    return {
      ...basePart(storeys > 1 ? `${id}-${storey}` : id, kind, layer, layers[0][0], base, {group, attach, reach: 1, order: order + storey}),
      ...(motionWith && {motionWith}),
      ...(perch && {perch: [...at(perch), perch[2] * rise]}),
      relief: {rect: [left, top + a * h, w, (b - a) * h], tile: [u, v + a * dv, du, (b - a) * dv], rise, layers, powder},
      fills: outlines.map(d => ({d: d.map(at), soft: 0, crisp: 0})),
    };
  }).reverse();
}

/** Mountains and mist: gold powder sprinkled thinner and thinner (maki-bokashi), lying in the lid. Mist floats over what it crosses. */
export const reliefHill = (ward, id, x, z) => relief(ward, id, x, z, {kind: KIND.hill, layer: 1});
export const reliefMist = (ward, id, x, z, piece = id) => relief(ward, id, x, z, {kind: KIND.mist, layer: 1, lift: MIST_LIFT, piece});

/** Fallen leaves, steps: a low inlay flush with the lid, which never stands. */
export const reliefInlay = (ward, id, x, z, opts) => relief(ward, id, x, z, {kind: KIND.still, layer: 1, ...opts});

/** A bird facing right, and the same bird facing left (the piece `<id>-left`), each on its perch: [x, z, 1 or -1, the tree it sits in]. */
export const reliefBird = (ward, id, perches) => perches.flatMap(([x, z, flip, attach], order) =>
  relief(ward, `${id}-${order}`, x, z, {kind: KIND.bird, layer: 1, piece: flip < 0 ? `${id}-left` : id, group: id, attach, order}));

/** A bird's part moved onto its perch [x, z, height] in the tree that carries it. */
export function perchRelief(p, [x, z, height]) {
  const dx = x - p.anchor[0], dz = z - p.anchor[1], {rect: [left, top, w, h], layers} = p.relief;
  return {...p,
    relief: {...p.relief, rect: [left + dx, top + dz, w, h], layers: layers.map(([mat, channel, lift]) => [mat, channel, lift + height])},
    fills: p.fills.map(f => ({...f, d: f.d.map(([a, b]) => [a + dx, b + dz])}))};
}

/**
 * Relief parts as grids, grouped by material: Map(mat → Float32Array in the PART_VERTEX layout). position is the rest point (y 0),
 * normal carries (rise, lift, 1 for a bird, which sinks into the lacquer when it is at its other perch), uv the atlas point, and flag
 * the channel of the atlas that covers this material. powder picks the sprinkled pieces (mountains, mist) or the solid ones.
 */
export function reliefsByMaterial(parts, powder = false) {
  const out = new Map();
  for (const p of parts) for (const [mat, channel, lift] of p.relief?.powder === powder ? p.relief.layers : []) {
    const {rect: [x, z, w, h], tile: [u, v, du, dv], rise} = p.relief;
    const rows = Math.max(MIN_ROWS, Math.round(h / CELL)), cols = Math.max(MIN_ROWS, Math.round(w / CELL));
    const owner = [p.index, p.foot, ...p.anchor], style = [p.hinge, mat, channel, 0], list = out.get(mat) ?? [];
    const vertex = (i, j) => appendPartVertex(list, [x + w * i / cols, 0, z + h * j / rows, rise, lift, p.kind === KIND.bird ? 1 : 0, u + du * i / cols, v + dv * j / rows], 0, owner, style);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) vertex(i + a, j + b);
    }
    out.set(mat, list);
  }
  return new Map([...out].sort(([a], [b]) => a - b).map(([mat, list]) => [mat, new Float32Array(list)]));
}
