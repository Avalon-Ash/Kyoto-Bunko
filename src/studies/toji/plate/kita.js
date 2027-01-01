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
const HALL_SCALE = .9, PINE_SCALE = .82;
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
  {p: [[-239, -3], [-220, -9], [-204, -6], [-183, -13], [-166, -9], [-146, -16], [-131, -12], [-112, -17], [-96, -11], [-75, -16], [-58, -10], [-38, -14], [-23, -9],
    [-4, -13], [12, -8], [33, -14], [50, -9], [70, -15], [85, -10], [104, -15], [120, -10], [141, -16], [158, -11], [178, -17], [193, -12], [212, -17],
    [228, -12], [249, -17], [266, -12], [286, -17], [301, -12], [320, -13], [336, -5], [353, 1], [334, 3], [318, 8], [297, 3], [280, 8], [260, 3],
    [245, 8], [226, 3], [210, 8], [189, 3], [172, 8], [152, 3], [137, 8], [118, 3], [102, 8], [81, 2], [64, 8], [44, 2], [29, 8],
    [10, 2], [-6, 7], [-27, 1], [-44, 6], [-64, 1], [-79, 6], [-98, 0], [-114, 6], [-135, 0], [-152, 5], [-172, -1], [-187, 5], [-206, -1],
    [-222, 4]],
    tone: 'gold', seed: 71,
    toward: [[-160, 77], [45, 86], [260, 75]], under: 0, run: 16},
  // It comes in from the lid's left edge and runs out under the water; its lower edge swings like its upper one, never ruled along the border.
  {p: [[-360, 190], [-341, 180], [-325, 179], [-304, 171], [-287, 174], [-267, 174], [-252, 182], [-233, 182], [-217, 190], [-196, 191], [-179, 199], [-159, 199], [-144, 207],
    [-125, 206], [-109, 213], [-88, 212], [-71, 220], [-51, 219], [-36, 226], [-12, 227], [-31, 225], [-47, 230], [-68, 224], [-85, 229], [-105, 224], [-120, 229],
    [-139, 224], [-155, 229], [-176, 224], [-193, 230], [-213, 224], [-228, 229], [-247, 223], [-263, 229], [-284, 223], [-301, 229], [-321, 223], [-336, 229], [-358, 218],
    [-355, 206]],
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
