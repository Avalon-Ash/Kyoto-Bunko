// Where a ward's relief pieces lie on the lid, as JSON for scripts/bake-light.py: node scripts/relief-places.mjs W_KITA [season]
import {PLATES, preparePlate} from '../src/studies/toji/plate/parts.js';
import {ROOM, BAKED_LIGHT} from '../src/studies/toji/plate/room.js';
import {EYE, TARGET} from '../src/studies/toji/plate/camera.js';
import {KIND, PLATE} from '../src/studies/toji/plate/vocab.js';
import {ROOM_ENV, roomEnvScale} from '../src/studies/toji/plate/room-env.js';
import {loadSeason, setSeason} from '../src/studies/toji/plate/season.js';

const [ward, season] = process.argv.slice(2);
if (season) { setSeason(/** @type {any} */ (season)); await loadSeason(); }
const {parts} = preparePlate(PLATES[ward]());
console.log(JSON.stringify({
  parts: parts.filter(p => p.relief).map(p => ({id: p.id, flits: p.kind === KIND.bird, ...p.relief})),
  light: BAKED_LIGHT, room: ROOM, env: {...ROOM_ENV, scale: roomEnvScale()}, view: EYE.map((v, i) => v - TARGET[i]), half: [PLATE.halfW, PLATE.halfH],
}));
