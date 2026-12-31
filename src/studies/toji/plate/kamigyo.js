// The south court seen from between its two trees. Pieces which overlap share the same wake.
import {KIND, PLATE, sandGarden} from './vocab.js';
import {placed, relief, reliefBird, reliefInlay, reliefMist} from './reliefs.js';
import {composition} from './compose.js';
import {LID} from './lid.js';
import {wardSeason} from './season.js';

const WARD = 'W_KAMIGYO';
const SCENE = {scene: 'nantei'};
const GALLERY = {kind: KIND.tier, layer: 2, ...SCENE};
// Keep the hall in front of the gallery ends, and the foreground trees in front of both.
const HALL_OVER = 8;
const TREE_OVER = 16;
const EDGE_ROOM = .15; // Half a sheet texel keeps edge cuts inside the painted field.
const CITRUS_SHIFT = /** @type {[number, number]} */ ([EDGE_ROOM, PLATE.halfH - LID.rim.halfH]); // The source bleeds to the rim.
const CHERRY_SHIFT = /** @type {[number, number]} */ ([11, 1.75]); // Meet the fore and right edges with the cropped wood.
const REST_DEPTH = .73; // The relief already leans up at rest in the oblique view.
// The west gallery turns toward us. The hall's stair ends nearer than its outer piers.
const WEST_FEET = [[-360, 52.5], [-337, 49.7], [-320, 46.7], [-305, 43.9], [-154, 43.9]];
const STAIR_FOOT = 54.52;
const HALL_FEET = [[-212, 47.3], [-86, 47.3], [-80, STAIR_FOOT], [88, STAIR_FOOT], [94, 47.3], [220, 47.3]];
// The silver field starts under the sills and covers the full width past the trees.
const COURT_BACK = 39;
const EDGE_BLEED = 12; // The sand builder insets the back of the field by this much.
const RAKE = {teeth: 1, pitch: 6.4, rest: 0, sag: 0, amp: .22};
const SAKURA = 'sakon-sakura', TACHIBANA = 'ukon-tachibana';
/** @type {[number, number]} */
const PERCH_ORIGIN = [0, 0]; // The atlas sets the bird's actual position on each bare branch.
const CHERRY_PERCH_INSET = -9; // Seat the bird's raised feet in the cherry's broad bough.
const PIECES = {};
export {PIECES};

/** @param {string} id @param {Parameters<typeof placed>[2]} options */
function courtRelief(id, options) {
  return placed(WARD, id, options).map(part => {
    const ground = part.anchor[1], [x, z, w, h] = part.relief.rect;
    const depthAt = (depth) => ground + (depth - ground) * REST_DEPTH;
    return {...part,
      relief: {...part.relief, rect: [x, depthAt(z), w, h * REST_DEPTH]},
      fills: part.fills.map(({d, ...fill}) => ({...fill, d: d.map(([x, z]) => [x, depthAt(z)])})),
      ...(part.perch && {perch: [part.perch[0], depthAt(part.perch[1]), part.perch[2]]}),
      ...(part.footLine && {footLine: part.footLine.map(([x, z]) => [x, depthAt(z)])}),
    };
  });
}

const nantei = composition([
  () => sandGarden('nantei', -PLATE.halfW - EDGE_BLEED, PLATE.halfW + EDGE_BLEED, COURT_BACK, PLATE.halfH, {rake: RAKE}),
  () => reliefMist(WARD, 'mist-west', -271, -111),
  () => reliefMist(WARD, 'mist-back', 241, -147),
  () => reliefMist(WARD, 'mist-east', 268, -65),
  () => courtRelief('west-gallery', {...GALLERY, footLine: WEST_FEET, shift: [EDGE_ROOM, 0]}),
  () => courtRelief('east-gallery', {...GALLERY, shift: [-EDGE_ROOM, 0]}),
  () => courtRelief('shishinden', {...GALLERY, footLine: HALL_FEET, over: HALL_OVER}),
  () => reliefInlay(WARD, 'sakura-fall', 233, 218),
  () => courtRelief(TACHIBANA, {...SCENE, over: TREE_OVER, shift: CITRUS_SHIFT}),
  () => courtRelief(SAKURA, {...SCENE, over: TREE_OVER, shift: CHERRY_SHIFT}),
  () => reliefBird(WARD, 'uguisu', [[...PERCH_ORIGIN, -1, SAKURA, CHERRY_PERCH_INSET], [...PERCH_ORIGIN, 1, TACHIBANA]])
    .map(bird => ({...bird, relief: {...bird.relief, over: TREE_OVER}})),
]);

// Spring and winter still ship their earlier atlases and anchors.
const earlier = composition([
  () => sandGarden('nantei', -154, 154, -37, 142, {rake: {...RAKE, amp: .6}}),
  () => reliefMist(WARD, 'mist-west', -279, -188),
  () => reliefMist(WARD, 'mist-back', 0, -192),
  () => reliefMist(WARD, 'mist-east', 274, -184),
  () => relief(WARD, 'shishinden', 0, -66, {kind: KIND.tier, layer: 2}),
  () => relief(WARD, 'west-gallery', -237, 46, {kind: KIND.tier, layer: 2}),
  () => relief(WARD, 'east-gallery', 237, 46, {kind: KIND.tier, layer: 2, piece: 'west-gallery'}),
  () => relief(WARD, 'south', 0, 167, {kind: KIND.tier, layer: 2}),
  () => relief(WARD, 'jomei-mon', 0, 170, {kind: KIND.tier, layer: 2, group: 'south', order: 1, lift: 5}),
  () => reliefInlay(WARD, 'sakura-fall', -100, 120),
  () => relief(WARD, SAKURA, -102, 73),
  () => relief(WARD, TACHIBANA, 91, 73),
  () => relief(WARD, 'court-grass', -322, -64, {layer: 1}),
  () => relief(WARD, 'court-grass-east', 318, -64, {layer: 1, piece: 'court-grass'}),
  () => relief(WARD, 'rock-south-west-end', -322, 190, {kind: KIND.rock, layer: 1}),
  () => relief(WARD, 'rock-south-east-end', 313, 182, {kind: KIND.rock, layer: 1}),
  () => relief(WARD, 'west-pine', -274, -84),
  () => relief(WARD, 'east-pine', 267, -83),
  () => reliefBird(WARD, 'uguisu', [[-260, -113, 1, 'west-pine'], [269, -112, -1, 'east-pine']]),
]);

const active = () => wardSeason(WARD)?.pieces ? earlier : nantei;
/** @type {import('./compose.js').Composition} */
export const kamigyo = Object.defineProperty(() => active()(), 'steps', {get: () => active().steps});
