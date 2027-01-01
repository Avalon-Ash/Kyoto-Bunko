// Nishi Hongan-ji in late autumn, from the court in front of the Goeido.
import {KIND} from './vocab.js';
import {tongues} from './doha.js';
import {placed, reliefBird, reliefMist} from './reliefs.js';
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
// The bare right bough, measured on the tree's height sheet: x, z and how far it stands out of the lid (.57 of the tree's relief).
const RIGHT_PERCH = [259, 82, 4.4];

const COURT = [
  // The stone footing hides the rear edge, and the powder runs out into the bare court.
  {p: [[-354, 68], [-338, 61], [-321, 64], [-303, 57], [-284, 61], [-266, 56], [-248, 62], [-229, 57], [-212, 61], [-193, 56], [-176, 62], [-157, 57],
    [-140, 61], [-121, 56], [-103, 62], [-85, 57], [-66, 61], [-48, 57], [-30, 62], [-12, 58], [6, 63], [20, 67],
    [12, 74], [-5, 72], [-22, 79], [-41, 74], [-58, 81], [-77, 75], [-95, 83], [-114, 77], [-131, 82], [-150, 75], [-168, 80], [-187, 76],
    [-205, 84], [-224, 78], [-241, 83], [-260, 76], [-278, 81], [-297, 74], [-315, 78], [-334, 72]],
    at: HALL_SHIFT, tone: 'gold', seed: 80, run: 10},
  // The plot the ginkgo stands on. It reaches past every root: in spring and summer no leaf lies here, and a patch that only showed at the
  // root tips read as two stray strokes. In autumn it stays inside the loose outer leaves.
  {p: [[-34, 158], [-20, 150], [-3, 151], [13, 143], [31, 145], [47, 137], [66, 139], [83, 131], [103, 134], [121, 127], [140, 130], [158, 124],
    [178, 128], [196, 123], [215, 128], [233, 125], [251, 132], [269, 131], [285, 139], [302, 142], [314, 151], [303, 160], [287, 161], [272, 169],
    [253, 168], [237, 175], [217, 172], [200, 179], [180, 175], [163, 181], [143, 176], [126, 181], [106, 175], [89, 179], [70, 172], [53, 175],
    [35, 167], [18, 169], [1, 162], [-16, 165]],
    tone: 'gold', seed: 81, run: 16},
];
export const PIECES = {COURT};

// Both branches are the same tree's: the bird rises with it and lies as far over the ground as it does.
const birds = () => reliefBird(WARD, 'uguisu', [[0, 0, -1, GINKGO], [0, 0, 1, GINKGO, 0, RIGHT_PERCH]])
  .map(bird => ({...bird, ...SCENE, footLine: ROOT_LINE, relief: {...bird.relief, over: GINKGO_OVER}}));

export const shimogyo = composition([
  () => reliefMist(WARD, 'mist-west', -173, -101),
  () => reliefMist(WARD, 'mist-east', 237, -146),
  () => tongues('court', COURT),
  () => placed(WARD, 'goeido', {...HALL, shift: HALL_SHIFT}),
  () => placed(WARD, 'goeido-lantern', {...HALL, over: LANTERN_OVER}),
  () => placed(WARD, 'ginkgo-leaves', {kind: KIND.still, layer: 1}),
  () => placed(WARD, GINKGO, {...SCENE, footLine: ROOT_LINE, over: GINKGO_OVER}),
  birds,
]);
