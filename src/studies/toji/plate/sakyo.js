// Two textures face each other: dark timber over a small pond, silver raked sand with a single level-topped cone.
// The pavilion stays at the far left, the cone at the near right; an open lower-left wedge separates them.
import {KIND, pond, sandGarden} from './vocab.js';
import {tongues} from './doha.js';
import {relief, reliefBird, reliefHill, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

// The banks of the pond, far to near. Each outline is written round the piece as a few broad lobes (40-70 wide) and small ones (15-25), with bays of different depths.
const SHORES = [
  // the north bank: the pavilion's lower storey stands on it; three lobes on its back, the lower edge on the water
  {p: [[-274, -26], [-270, -44], [-256, -57], [-236, -63], [-220, -61], [-212, -58], [-206, -67], [-192, -74], [-176, -72], [-166, -66], [-160, -62], [-154, -70], [-144, -75], [-134, -70], [-128, -62], [-120, -68], [-104, -72], [-88, -66], [-78, -54], [-72, -40],
    [-80, -22], [-92, -12], [-108, -8], [-124, -11], [-134, -20], [-146, -15], [-156, -22], [-168, -24], [-192, -19], [-214, -17], [-234, -22], [-250, -14], [-262, -9], [-270, -14]], tone: 'gold', seed: 61},
  // the west shore: the lid's left margin; the grass at the pond's west end grows on it; its outer edge is two broad lobes
  {p: [[-340, 6], [-334, -10], [-316, -18], [-298, -16], [-286, -6], [-278, 4], [-286, 20], [-296, 40], [-290, 60], [-278, 76], [-264, 86],
    [-270, 98], [-292, 102], [-314, 96], [-330, 84], [-341, 62], [-343, 30]], tone: 'gold', seed: 62},
  // the south bank on the pine's side: a broad lobe along the water's bottom-left, then a small one, ending where the stone's bank begins
  {p: [[-290, 88], [-268, 84], [-248, 90], [-228, 98], [-208, 102], [-186, 106], [-176, 112],
    [-172, 126], [-178, 134], [-200, 142], [-232, 140], [-250, 132], [-258, 124], [-264, 130], [-274, 135], [-284, 126], [-294, 112]], tone: 'gold', seed: 63},
  // the south bank on the stone's side, laid over the end of the first: a big lobe and a small one below, the stone on the big lobe
  {p: [[-212, 100], [-190, 104], [-168, 105], [-146, 102], [-128, 98], [-112, 91], [-96, 82], [-84, 70],
    [-72, 86], [-72, 102], [-80, 118], [-96, 130], [-118, 136], [-126, 128], [-134, 134], [-144, 140], [-156, 134], [-162, 128], [-174, 132], [-192, 130], [-206, 118]], tone: 'gold', seed: 64},
];
/** The clusters, for the measuring and checking scripts. */
const PIECES = {SHORES};
export {PIECES};

export const sakyo = composition([
  () => tongues('shore', SHORES, {toward: [[-230, 36], [-182, 36], [-130, 36]]}),
  () => pond('kinkyo', -182, 36, 112, 67, 5),
  () => sandGarden('ginshadan', 14, 249, 0, 102, {rake: {teeth: 4, pitch: 4.4, rest: 11, sag: 5, amp: .8}}),
  // The pieces whose form is a picture's (reliefs/sakyo.json), far to near: mountains and mist, then what stands.
  () => reliefHill('W_SAKYO', 'higashiyama', -76, -98),
  () => relief('W_SAKYO', 'daimonji', -2, -150, {kind: KIND.still, layer: 1, lift: 3}),
  () => reliefMist('W_SAKYO', 'mist-west', -296, -24),
  () => reliefMist('W_SAKYO', 'mist-east', 270, -182),
  () => relief('W_SAKYO', 'ginkaku', -163, -57, {kind: KIND.tier, layer: 2}),
  () => relief('W_SAKYO', 'togudo', 90, -78, {kind: KIND.tier, layer: 2}),
  () => relief('W_SAKYO', 'kogetsudai', 190, 162, {kind: KIND.tier, layer: 2}),
  () => relief('W_SAKYO', 'kinkyo-grass', -63, 54, {layer: 1}),
  () => relief('W_SAKYO', 'kinkyo-grass-south', -200, 118, {layer: 1, piece: 'kinkyo-grass', scale: 0.85}),
  () => relief('W_SAKYO', 'rock-pond-stone', -111, 165, {kind: KIND.rock, layer: 1}),
  () => relief('W_SAKYO', 'near-pine', -305, 178),
  () => relief('W_SAKYO', 'east-pine', 297, -54),
  // The bird's two perches; preparePlate sets it on each tree's bare branch.
  () => reliefBird('W_SAKYO', 'uguisu', [[-269, 119, 1, 'near-pine'], [264, -118, -1, 'east-pine', 2.6]]),
]);
