// The light picture of a lid (docs/adr/0064) is of its pieces lying down. When one stands up, the shade it left where it lay goes with it: this says, spot by spot, how far
// what the picture has there no longer holds. A small field, worked out again as the pieces move; the lid's shader reads it (three-pack.js uStood).
import {PLATE, KIND} from './vocab.js';
import {STAND_REST} from './parts.js';
import {densityFromMask, gaussian, rasterOutlines} from './bake.js';

/** width, height: texels over the painted field, 8 plate units each. reach: how far past a piece's outline its shade at rest runs, in plate units. */
export const REST_SHADE = {width: 90, height: Math.round(90 * PLATE.halfH / PLATE.halfW), reach: 60};
/** How far up a piece is (createLife's stand) when none of its shade at rest is left. */
const STOOD_AT = .5;
/**
 * A boat is off the light picture too, and near enough the water to shade it: its outline, blurred and moved aside, for the room's light and for the high shoji's.
 * Read off W_UKYO's boat path traced alone at two heights (scripts/bake-light.py's lid, 2 % rms). up: how high it floats; sigma, by: plate units; gain: how much it keeps off at the most.
 */
export const AFLOAT = {
  low: {up: 2, room: {sigma: 4.8, by: [1.4, 8], gain: .94}, shoji: {sigma: 1.6, by: [2.9, -1.1], gain: .98}},
  high: {up: 13, room: {sigma: 11.1, by: [4.8, 21.5], gain: .86}, shoji: {sigma: 5.1, by: [9.9, -3.5], gain: .99}},
};
/** The ward's boat: what drifts and never goes under. Leaves lie flat on the water and shade nothing. A ward has one at the most (plate.test.mjs). */
export const afloat = parts => parts.find(p => p.flow && !p.flow.sinks);

/** The boat's shade where it was drawn, a texel a plate unit: r, g the room's light kept off, low and high; b, a the high shoji's. rect: x, z, width, height on the lid. */
export function afloatShade(doc, part) {
  const margin = Math.ceil(3 * AFLOAT.high.room.sigma), [x0, z0, x1, z1] = part.bounds;
  /** @type {[number, number, number, number]} */
  const rect = [Math.floor(x0) - margin, Math.floor(z0) - margin, Math.ceil(x1 - x0) + 2 * margin, Math.ceil(z1 - z0) + 2 * margin], [, , w, h] = rect;
  const mask = rasterOutlines(doc, part.fills, rect), data = new Uint8Array(w * h * 4);
  [AFLOAT.low.room, AFLOAT.high.room, AFLOAT.low.shoji, AFLOAT.high.shoji].forEach(({sigma, gain}, k) => {
    const soft = gaussian(mask, w, h, sigma);
    for (let i = 0; i < soft.length; i++) data[i * 4 + k] = Math.round(soft[i] * gain * 255);
  });
  return {rect, data};
}
/** Where the boat is on its way: 0 low on the water, 1 as high as it floats. */
export const afloatUp = lift => Math.max(0, Math.min(1, (lift - AFLOAT.low.up) / (AFLOAT.high.up - AFLOAT.low.up)));

/** What is in the light picture and off the ground: birds fly, mist floats and boats drift, so none of them is in it. */
const inPicture = part => part.layer > 0 && ![KIND.bird, KIND.mist, KIND.drift].includes(part.kind);

/**
 * Whose shade lies where: a list of texels and shares for each piece that can stand. `maps`: a part's index for each texel, a map a layer (bake.js identMaps).
 * Where the shades of several run into one another each has its share; a rock's stays, and holds its own against a tower's beside it.
 */
export function restShade(parts, maps, mapW, mapH) {
  const {width, height, reach} = REST_SHADE, count = width * height, total = new Float32Array(count), near = new Map();
  const lying = new Map(parts.filter(inPicture).map(p => [p.index, new Float32Array(count)]));
  for (const map of maps) for (let z = 0; z < mapH; z++) for (let x = 0, row = Math.floor(z * height / mapH) * width; x < mapW; x++) {
    const own = map[z * mapW + x] && lying.get(map[z * mapW + x]);
    if (own) own[row + Math.floor(x * width / mapW)] = 1;
  }
  for (const [index, mask] of lying) {
    const field = densityFromMask(mask, width, height, reach, false), share = Float32Array.from(field, v => (v / 255) ** 2);
    near.set(index, share);
    for (let i = 0; i < count; i++) total[i] += share[i];
  }
  return parts.filter(p => p.hinge > 0 && near.has(p.index)).map(({index}) => {
    const share = near.get(index), texels = [];
    for (let i = 0; i < count; i++) if (share[i] > 0) texels.push(i);
    return {index, texels: Uint16Array.from(texels), shares: Float32Array.from(texels, i => share[i] / Math.max(1, total[i]))};
  });
}

/** How much of a piece's shade at rest is gone, from how far up it is (createLife's stand). */
const gone = stand => { const t = Math.max(0, Math.min(1, (stand - STAND_REST) / (STOOD_AT - STAND_REST))); return t * t * (3 - 2 * t); };
/** The pieces that stand, where a ward raises them all as one scene (docs/adr/0070); none elsewhere. Only then is there one lid with everything up, and the light picture has it as well (docs/adr/0071). */
export function risesAsOne(parts) {
  const up = parts.filter(p => p.hinge > 0 && inPicture(p));
  return up.every(p => p.scene && p.scene === up[0].scene) ? up : [];
}
/** How far the light picture's lid with the scene up has taken the place of the one with it lying, 0 to 1. */
export const sceneUp = (scene, a) => scene.reduce((sum, {index}) => sum + gone(a[index * 4 + 1]), 0) / Math.max(1, scene.length);

/** Writes the field (0: as in the picture, 255: nothing of it left) from the pieces' state (createLife's `a`). True when it changed. */
export function stood(shade, a, out) {
  const sum = new Float32Array(out.length);
  for (const {index, texels, shares} of shade) {
    const up = gone(a[index * 4 + 1]);
    if (up > 0) for (let k = 0; k < texels.length; k++) sum[texels[k]] += up * shares[k];
  }
  let changed = false;
  for (let i = 0; i < out.length; i++) { const v = Math.round(Math.min(1, sum[i]) * 255); if (out[i] !== v) { out[i] = v; changed = true; } }
  return changed;
}
