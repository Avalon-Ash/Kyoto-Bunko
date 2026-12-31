// Kyoko-chi from the south-east bank: Kinkaku rises over its reflection, with autumn maples on the far shore.
import {basePart, KIND, MAT} from './vocab.js';
import {tongues} from './doha.js';
import {placed, reliefBird, reliefHill, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

const WARD = 'W_KITA';
const SCENE = {scene: 'kyoko'};
const WEST_PINE = 'west-pine', ISLAND_PERCH = 'pine-island-b';
const MAPLES = ['maple-a', 'maple-b', 'maple-c', 'maple-d'];
// Draw order follows the banks: maples behind the hall, island pines in the pond, and the near pine in front of both.
const HALL_OVER = 4, ISLAND_OVER = 8, PINE_OVER = 14;
// The bottom of the stone footings and the first bright row of the mirror meet here.
const WATERLINE = 5.2;
// Even at rest the phoenix and the near needles lean out of the picture as seen from the chair.
const HALL_SCALE = .95, PINE_SCALE = .82;
/** @type {[number, number]} */
const HALL_SHIFT = [11, 0];
// placed() scales toward the bottom of the picture; bring the mirror back up to its first row at the waterline.
const MIRROR_DEPTH = 197;
const MIRROR_OVERLAP = 3.5;
/** @type {[number, number]} */
const REFLECTION_SHIFT = [HALL_SHIFT[0], HALL_SHIFT[1] - (1 - HALL_SCALE) * MIRROR_DEPTH - MIRROR_OVERLAP];
/** @type {[number, number]} */
const PINE_SHIFT = [18, 0];
/** @type {[number, number]} */
const PERCH_ORIGIN = [0, 0]; // The atlas locates the bird on the branches.

const SHORE = [
  {p: [[-239, -4], [-184, -10], [-142, -16], [-102, -15], [-63, -11], [-22, -9], [15, -10],
    [56, -14], [91, -12], [139, -9], [180, -13], [219, -15], [259, -14], [307, -15], [334, -10], [353, 1],
    [330, 4], [303, 1], [265, 5], [231, 3], [193, 4], [154, 3], [119, 4], [82, 2], [51, 4], [11, 2],
    [-21, 3], [-57, 0], [-100, 2], [-149, 0], [-195, 1], [-224, -1]], tone: 'gold', seed: 71,
    toward: [[-160, 77], [45, 86], [260, 75]], under: 0, run: 16},
  {p: [[-356, 186], [-334, 177], [-308, 175], [-276, 179], [-251, 183], [-224, 189], [-200, 196],
    [-177, 202], [-150, 204], [-123, 205], [-93, 210], [-66, 217], [-37, 224], [-16, 226],
    [-49, 227], [-104, 226], [-160, 225], [-215, 226], [-269, 226], [-318, 225], [-349, 220]],
    tone: 'gold', seed: 72, run: 41},
];
export const PIECES = {SHORE};

// Short marks with bare lacquer between them are enough to read the still water.
const GLINTS = [
  {d: [[-126, 98], [-106, 98.2], [-76, 98]], w: .7, amp: .39},
  {d: [[-53, 108], [-32, 108], [-15, 108.2]], w: .65, amp: .33},
  {d: [[-194, 153], [-172, 153.3], [-145, 153]], w: .7, amp: .36},
  {d: [[-85, 172], [-57, 172.1], [-35, 172]], w: .7, amp: .37},
  {d: [[248, 63], [273, 63.2], [301, 63]], w: .7, amp: .34},
  {d: [[260, 132], [286, 132.3], [316, 132]], w: .7, amp: .36},
];
const stillWater = () => [{
  ...basePart('kyoko-glints', KIND.still, 0, MAT.sandSilver, [50, 123], {reach: .45}),
  lines: GLINTS,
}];

export const kita = composition([
  // The low shoulder of Okitayama behind the pavilion.
  () => reliefHill(WARD, 'okita', -44, -77),
  () => reliefMist(WARD, 'mist-west', -126, -159),
  () => reliefMist(WARD, 'mist-east', 260, -152),
  () => tongues('suhama', SHORE),
  stillWater,
  () => placed(WARD, 'reflection', {kind: KIND.water, layer: 1, scale: HALL_SCALE, shift: REFLECTION_SHIFT}),
  ...MAPLES.map(id => () => placed(WARD, id, SCENE)),
  () => placed(WARD, 'kinkaku', {kind: KIND.tier, layer: 2, scale: HALL_SCALE, shift: HALL_SHIFT, footLine: [[0, WATERLINE]], over: HALL_OVER, ...SCENE}),
  () => placed(WARD, 'island-a', {kind: KIND.still, layer: 1}),
  () => placed(WARD, 'island-b', {kind: KIND.still, layer: 1}),
  () => placed(WARD, 'pine-island-a', {over: ISLAND_OVER, ...SCENE}),
  () => placed(WARD, ISLAND_PERCH, {over: ISLAND_OVER, ...SCENE}),
  () => placed(WARD, WEST_PINE, {scale: PINE_SCALE, shift: PINE_SHIFT, over: PINE_OVER, ...SCENE}),
  () => reliefBird(WARD, 'uguisu', [[...PERCH_ORIGIN, 1, WEST_PINE], [...PERCH_ORIGIN, -1, ISLAND_PERCH]])
    .map(bird => ({...bird, ...SCENE, relief: {...bird.relief, over: PINE_OVER}})),
]);
