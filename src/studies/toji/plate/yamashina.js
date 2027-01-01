// Yamashina's autumn approach, cut from one lid painting.
import {KIND, PLATE} from './vocab.js';
import {placed, reliefBird} from './reliefs.js';
import {composition} from './compose.js';

const WARD = 'W_YAMASHINA';
const SCENE = {scene: 'yamashina-approach'};
const EAST_MAPLE = 'east-maple';
const INLAY = {kind: KIND.still, layer: 1};
// Depth bias keeps the overlapping paints in draft order as they rise.
const MAPLE_OVER = 11, LEAF_OVER = 3, MIST_OVER = 17;

// The whole 3:2 painting spans the lid width. Its stonework has not been shifted.
const DRAFT_W = 1536, DRAFT_H = 1024;
const DRAFT_UNIT = 2 * PLATE.halfW / DRAFT_W;
const draftPoint = (x, y) => [(x - DRAFT_W / 2) * DRAFT_UNIT, (y - DRAFT_H / 2) * DRAFT_UNIT];
// The gate and its walls are one front: they stand on the line the stairs reach. The stones under it lie in the lid, as the stairs do.
const LANDING = {footLine: [[0, draftPoint(0, 495)[1]]]};
// The first anchor is the bird tile's foot. Both heights come from the east maple's relief.
const DRAFT_PERCH = [...draftPoint(1099.5, 465.25), 2.4];
const HIGH_PERCH = [...draftPoint(1245, 327), 5];

export const PIECES = {};

export const yamashina = composition([
  () => placed(WARD, 'distance', {kind: KIND.hill, layer: INLAY.layer}),
  () => placed(WARD, 'weeping-sakura', {kind: KIND.hill, layer: INLAY.layer}),
  () => placed(WARD, 'mist-west', {...INLAY, kind: KIND.mist}),
  () => placed(WARD, 'mist-east', {...INLAY, kind: KIND.mist, over: MIST_OVER}),
  () => placed(WARD, 'terrace', INLAY),
  () => placed(WARD, 'approach-gate', {...SCENE, ...LANDING, kind: KIND.tier, layer: 2}),
  () => placed(WARD, 'gate-roof', {...SCENE, ...LANDING, kind: KIND.tier, layer: 2}),
  () => placed(WARD, 'steps', INLAY),
  () => placed(WARD, 'west-leaves', {...INLAY, over: LEAF_OVER}),
  () => placed(WARD, 'east-leaves', {...INLAY, over: LEAF_OVER}),
  () => placed(WARD, 'west-maple', {...SCENE, over: MAPLE_OVER}),
  // The lid's edge cuts this trunk slantwise. It rises where it is still whole; what is below stays in the lid, a root running to the edge.
  () => placed(WARD, 'east-root', INLAY),
  () => placed(WARD, EAST_MAPLE, {...SCENE, over: MAPLE_OVER}),
  () => reliefBird(WARD, 'uguisu', [[0, 0, -1, EAST_MAPLE, 0, DRAFT_PERCH], [0, 0, 1, EAST_MAPLE, 0, HIGH_PERCH]])
    .map(bird => ({...bird, ...SCENE, relief: {...bird.relief, over: MAPLE_OVER}})),
]);
