// Where a ward's relief pieces lie on the lid, and the box under it, as JSON for scripts/bake-light.py and bird-cover.py: node scripts/relief-places.mjs W_KITA [season]
import {PLATES, preparePlate} from '../src/studies/toji/plate/parts.js';
import {ROOM, BAKED_LIGHT} from '../src/studies/toji/plate/room.js';
import {EYE, TARGET} from '../src/studies/toji/plate/camera.js';
import {KIND, PLATE} from '../src/studies/toji/plate/vocab.js';
import {loadSeason, setSeason} from '../src/studies/toji/plate/season.js';
import {buildBox} from '../src/studies/toji/plate/box.js';
import {LID} from '../src/studies/toji/plate/lid.js';
import {BOX_MATERIALS, sliceBox} from '../src/studies/toji/plate/three-pack.js';
import {lookOf} from '../src/studies/toji/plate/mat.js';
import {risesAsOne} from '../src/studies/toji/plate/rest-shade.js';
import {reliefAtlasUrl} from '../src/studies/toji/plate/reliefs.js';

const [ward, season] = process.argv.slice(2);
if (season) { setSeason(/** @type {any} */ (season)); await loadSeason(); }
const {parts} = preparePlate(PLATES[ward]());
const scene = risesAsOne(parts);
/** The closed box as the room sees it: the triangles of the lid's skirt and the body (box.js parts 0 and 1), by material. */
const box = buildBox(), slices = [...sliceBox(box.data, box.lidTop, box.total)], shell = slices.flatMap(([id, {position, uv, part}]) => {
  const {name, color, roughness, nashijiSide = false} = BOX_MATERIALS[id], own = (list, n) => Array.from(list).filter((_, i) => part[Math.floor(i / n)] < 2);
  return part.some(p => p < 2) ? [{name, color, roughness, nashiji: nashijiSide, at: own(position, 3), uv: own(uv, 2)}] : [];
});
/** The lid's skirt and the body: the half sizes and the foot of each. */
const {position: at, part} = /** @type {any} */ (slices.find(([id]) => BOX_MATERIALS[id].nashijiSide))[1];
const walls = [0, 1].map(p => {
  const [x, y, z] = [0, 1, 2].map(k => Array.from(part.keys()).filter(v => part[v] === p).map(v => at[v * 3 + k]));
  return {halfW: Math.max(...x), halfH: Math.max(...z), foot: Math.min(...y)};
});
console.log(JSON.stringify({
  atlas: reliefAtlasUrl(ward).split('/').pop(),
  parts: parts.filter(p => p.relief).map(p => ({id: p.id, flits: p.kind === KIND.bird, drifts: p.kind === KIND.drift, color: lookOf(p.mat).mesh.color, ...p.relief, stands: scene.includes(p) ? {turn: p.hinge, feet: p.footLine ?? [[0, p.foot]]} : null})),
  shell, walls, rim: [LID.rim.halfW, LID.rim.halfH],
  light: BAKED_LIGHT, shelf: ROOM.shelf, view: EYE.map((v, i) => v - TARGET[i]), half: [PLATE.halfW, PLATE.halfH],
}));
