// The south court seen from between its two trees. Pieces which overlap share the same wake.
import {KIND, MAT, PLATE, sandGarden} from './vocab.js';
import {placed, relief, reliefBird, reliefInlay, reliefMist} from './reliefs.js';
import {composition} from './compose.js';
import {LID} from './lid.js';

const WARD = 'W_KAMIGYO';
const SCENE = {scene: 'nantei'};
const GALLERY = {kind: KIND.tier, layer: 2, ...SCENE};
// Keep the hall in front of the gallery ends, and the foreground trees in front of both.
const HALL_OVER = 8;
const TREE_OVER = 16;
const EDGE_ROOM = .15; // Half a sheet texel keeps edge cuts inside the painted field.
const CITRUS_SHIFT = /** @type {[number, number]} */ ([EDGE_ROOM, PLATE.halfH - LID.rim.halfH]); // The source bleeds to the rim.
const CHERRY_SHIFT = /** @type {[number, number]} */ ([11, 1.5]); // Seat the trunk at the front-right rim, inside the picture (it ends at z 230).
const HALL_SCALE = .85; // Allow for the hall's slight lean at rest and leave lacquer above the ridge.
const CHERRY_SCALE = .86; // Keep the canopy behind the right rim and leave space above the outer bough.
const COURT_FORWARD = 10;
// The west gallery turns toward us. The hall's stair ends nearer than its outer piers.
const WEST_FEET = [[-PLATE.halfW, 52.5], [-337, 49.7], [-320, 46.7], [-305, 43.9], [-154, 43.9]]
  .map(([x, z]) => [x + EDGE_ROOM, z + COURT_FORWARD]);
const PIER_FOOT = 47.3, STAIR_FOOT = 54.52;
const STAIR_AT = STAIR_FOOT + COURT_FORWARD;
const HALL_FEET = [[-216, PIER_FOOT], [-90, PIER_FOOT], [-84, STAIR_FOOT], [84, STAIR_FOOT], [90, PIER_FOOT], [216, PIER_FOOT]]
  .map(([x, z]) => [x * HALL_SCALE, STAIR_AT + (z - STAIR_FOOT) * HALL_SCALE]);
// The sand starts under the sills and reaches both sides of the painted field.
const COURT_BACK = 39 + COURT_FORWARD;
const COURT_RAKE = {pitch: 18, amp: .22, fan: .31};
const SAKURA = 'sakon-sakura', TACHIBANA = 'ukon-tachibana';
/** @type {[number, number]} */
const PERCH_ORIGIN = [0, 0]; // The atlas sets the bird's actual position on each bare branch.
const CHERRY_PERCH_INSET = -9; // Seat the bird's raised feet in the cherry's broad bough.
const PIECES = {};
export {PIECES};

export const kamigyo = composition([
  () => sandGarden('nantei', -PLATE.halfW, PLATE.halfW, COURT_BACK, PLATE.halfH, {rake: COURT_RAKE, mat: MAT.sandSilver, backInset: 0, crisp: .5}),
  () => reliefMist(WARD, 'mist-west', -271, -111),
  () => reliefMist(WARD, 'mist-back', 241, -147),
  () => reliefMist(WARD, 'mist-east', 268, -65),
  () => placed(WARD, 'west-gallery', {...GALLERY, footLine: WEST_FEET, shift: [EDGE_ROOM, COURT_FORWARD]}),
  () => placed(WARD, 'east-gallery', {...GALLERY, shift: [-EDGE_ROOM, COURT_FORWARD]}),
  () => relief(WARD, 'shishinden', 0, STAIR_AT, {...GALLERY, footLine: HALL_FEET, over: HALL_OVER, scale: HALL_SCALE}),
  () => reliefInlay(WARD, 'sakura-fall', 233, 218),
  () => placed(WARD, TACHIBANA, {...SCENE, over: TREE_OVER, shift: CITRUS_SHIFT}),
  () => placed(WARD, SAKURA, {...SCENE, over: TREE_OVER, scale: CHERRY_SCALE, shift: CHERRY_SHIFT}),
  () => reliefBird(WARD, 'uguisu', [[...PERCH_ORIGIN, -1, SAKURA, CHERRY_PERCH_INSET], [...PERCH_ORIGIN, 1, TACHIBANA]])
    .map(bird => ({...bird, relief: {...bird.relief, over: TREE_OVER}})),
]);
