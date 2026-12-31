// The light picture of a lid (docs/adr/0064) is of its pieces lying down. When one stands up, the shade it left where it lay goes with it: this says, spot by spot, how far
// what the picture has there no longer holds. A small field, worked out again as the pieces move; the lid's shader reads it (three-pack.js uStood).
import {PLATE, KIND} from './vocab.js';
import {STAND_REST} from './parts.js';
import {densityFromMask} from './bake.js';

/** width, height: texels over the painted field, 8 plate units each. reach: how far past a piece's outline its shade at rest runs, in plate units. */
export const REST_SHADE = {width: 90, height: Math.round(90 * PLATE.halfH / PLATE.halfW), reach: 60};
/** How far up a piece is (createLife's stand) when none of its shade at rest is left. */
const STOOD_AT = .5;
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

/** Writes the field (0: as in the picture, 255: nothing of it left) from the pieces' state (createLife's `a`). True when it changed. */
export function stood(shade, a, out) {
  const sum = new Float32Array(out.length);
  for (const {index, texels, shares} of shade) {
    const t = Math.max(0, Math.min(1, (a[index * 4 + 1] - STAND_REST) / (STOOD_AT - STAND_REST))), up = t * t * (3 - 2 * t);
    if (up > 0) for (let k = 0; k < texels.length; k++) sum[texels[k]] += up * shares[k];
  }
  let changed = false;
  for (let i = 0; i < out.length; i++) { const v = Math.round(Math.min(1, sum[i]) * 255); if (out[i] !== v) { out[i] = v; changed = true; } }
  return changed;
}
