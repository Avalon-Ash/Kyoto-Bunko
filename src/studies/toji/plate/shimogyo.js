// Nishi Hongan-ji in late autumn, from the court in front of the Goeido.
import {KIND} from './vocab.js';
import {tongues} from './doha.js';
import {perchRelief, placed, reliefBird, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

const WARD = 'W_SHIMOGYO';
const SCENE = {scene: 'nishi-honganji'};
const HALL = {kind: KIND.tier, layer: 2, ...SCENE};
const GINKGO = 'great-ginkgo';
// The left eave needs room above the rim when it stands.
/** @type {[number, number]} */
const HALL_SHIFT = [30, 0];
// The lantern crosses the hall's plinth; the low branch crosses in front of both.
const LANTERN_OVER = 9, GINKGO_OVER = 13;
// The roots spread along several lines at the front of the picture.
const ROOT_LINE = [[24, 147], [54, 146], [95, 153], [142, 154], [180, 149], [220, 153], [242, 153], [270, 147]];
// Measured on the bare right bough in the height sheet: x, z and the share of the tree's relief depth.
const RIGHT_PERCH = [259, 82, .57];

const COURT = [
  // The stone footing hides the rear edge, and the powder runs out into the bare court.
  {p: [[-354, 68], [-330, 64], [-296, 61], [-268, 63], [-227, 60], [-194, 63], [-162, 61], [-124, 60],
    [-88, 63], [-58, 61], [-28, 64], [0, 61], [23, 65], [14, 71], [-11, 74], [-42, 72], [-76, 76],
    [-111, 74], [-139, 77], [-181, 73], [-213, 75], [-253, 72], [-284, 74], [-321, 71], [-343, 72]],
    at: HALL_SHIFT, tone: 'gold', seed: 80, run: 10},
  // Powder between the fallen fans, kept inside their loose outer leaves.
  {p: [[14, 146], [40, 140], [68, 137], [95, 132], [121, 134], [149, 128], [176, 129], [197, 125],
    [221, 130], [248, 127], [272, 136], [281, 143], [265, 148], [245, 157], [216, 156], [188, 163],
    [167, 158], [144, 164], [115, 161], [88, 165], [60, 161], [40, 154], [23, 155]],
    tone: 'gold', seed: 81, run: 16},
];
export const PIECES = {COURT};

function ginkgoWithBird() {
  const trees = placed(WARD, GINKGO, {...SCENE, footLine: ROOT_LINE, over: GINKGO_OVER});
  const [tree] = trees;
  if (!tree?.perch) return trees;
  const [x, z, depth] = tree.perch;
  const [rightX, rightZ, rightDepth] = RIGHT_PERCH;
  const [left, right] = reliefBird(WARD, 'uguisu', [[0, 0, -1, GINKGO], [0, 0, 1, GINKGO]]);
  // Both poses ride the same hinge; preparePlate adds the baked left perch to each.
  const rightBird = perchRelief(right, [rightX - x, rightZ - z, rightDepth * tree.relief.rise - depth]);
  const birds = [left, rightBird].map(bird => ({
    ...bird, ...SCENE, footLine: ROOT_LINE, relief: {...bird.relief, over: GINKGO_OVER},
  }));
  return [...trees, ...birds];
}

export const shimogyo = composition([
  () => reliefMist(WARD, 'mist-west', -173, -101),
  () => reliefMist(WARD, 'mist-east', 237, -146),
  () => tongues('court', COURT),
  () => placed(WARD, 'goeido', {...HALL, shift: HALL_SHIFT}),
  () => placed(WARD, 'goeido-lantern', {...HALL, over: LANTERN_OVER}),
  () => placed(WARD, 'ginkgo-leaves', {kind: KIND.still, layer: 1}),
  ginkgoWithBird,
]);
