// Kiyomizu from the Oku-no-in: the stage hangs above the autumn valley.
import {KIND, PLATE} from './vocab.js';
import {placed, relief, reliefBird, reliefHill, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

const WARD = 'W_HIGASHIYAMA';
const SCENE = {scene: 'kiyomizu-valley'};
const MAPLE = 'maple-a', CHERRY = 'sakura-b';
export const PIECES = {};

// Leave half a sheet texel at the rim for the front trunks.
const RIM_FOOT = PLATE.halfH - .15;
// Two staggered bands of crowns, cut off above their roots: nearer to us there is only more valley.
/** @type {{over: number, feet: [string, number, number][]}[]} */
const FOREST = [
  {over: 8, feet: [
    ['sakura-d', -262, 208],
    ['maple-b', -120, 204],
    ['shii-a', 40, 208],
    [CHERRY, 218, 210],
    ['maple-d', 285, 206],
  ]},
  {over: 16, feet: [
    ['maple-g', -210, 222],
    ['sakura-c', 108, 224],
    ['maple-c', 236, RIM_FOOT - 2],
  ]},
  {over: 24, feet: [
    ['shii-b', -288, RIM_FOOT],
    ['maple-e', -160, RIM_FOOT - 1],
    ['sakura-a', -18, RIM_FOOT - .5],
    ['maple-f', 160, RIM_FOOT - 1.5],
  ]},
];
// Even at rest the roof and maple lean out of their drawn places.
const HALL_SCALE = .9;
/** @type {[number, number]} */
const HALL_SHIFT = [12, 8]; // Put the roof back inside the field as seen from the chair.
const MAPLE_SCALE = .92;
/** @type {[number, number]} */
const MAPLE_FOOT = [-330.16, RIM_FOOT - .23]; // The same through the year, whichever season's picture it is cut from.
const MAPLE_OVER = 26;
/** @type {[number, number]} */
const PERCH_ORIGIN = [0, 0]; // The atlas locates both perches on the bare wood.

export const higashiyama = composition([
  () => reliefHill(WARD, 'nishiyama', -257, -62),
  () => reliefHill(WARD, 'otowa', -87, -65),
  () => relief(WARD, 'yasaka-tower', -260, -75, {kind: KIND.tier, layer: 1, ...SCENE}),
  () => reliefMist(WARD, 'mist-west', -265, -32),
  () => reliefMist(WARD, 'mist-valley', -169, 41),
  () => reliefMist(WARD, 'mist-hall', 83, -139),
  () => placed(WARD, 'butai', {kind: KIND.tier, layer: 2, scale: HALL_SCALE, shift: HALL_SHIFT, ...SCENE}),
  ...FOREST.flatMap(({over, feet}) => feet.map(([id, x, z]) => () => relief(WARD, id, x, z, {...SCENE, over}))),
  () => relief(WARD, MAPLE, ...MAPLE_FOOT, {...SCENE, over: MAPLE_OVER, scale: MAPLE_SCALE}),
  () => reliefBird(WARD, 'uguisu', [[...PERCH_ORIGIN, 1, MAPLE], [...PERCH_ORIGIN, -1, CHERRY]])
    .map(bird => ({...bird, ...SCENE, relief: {...bird.relief, over: MAPLE_OVER}})),
]);
