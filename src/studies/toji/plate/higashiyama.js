// 東山区・清水. One mass held in the air: the hall and its stage on a lattice over the drop, Otowa behind it,
// maples in the valley. The left third is the drop itself: empty ground, the far western range and a thread of water.
// The ground (doha.js) is drawn piece by piece, every outline written here as control points:
//   Otowa-yama   ONE body of four rounded heads behind the hall; the tallest just right of the hall; two lower heads flank the hall on its left. The
//                stage is thrust out of its flank. Its foot is dissolved by a band of mist. No rocks on it.
//   the west     three low, pale heads at the far upper left (Nishiyama): the city's far side, with Yasaka's pagoda on its crest.
//   the banks    a scalloped bank the lattice stands on, an arm of it following the Otowa water down to the left, an arm
//                on the right under the maple; a thin silver ribbon under the front of the stage bank.
// The mist across the lattice's middle is what makes it hang: the ground is behind it, far below.
import {KIND, stream, shell} from './vocab.js';
import {tongues} from './doha.js';
import {relief, reliefBird, reliefHill, reliefInlay, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

// The banks. Each outline is written round the piece, one point per bend of the shore (a scalloped edge: sharp coves, round lobes).
const BANKS = [
  // the thin silver ribbon under the front of the stage bank: only a hand's breadth of it shows below the gold
  {p: [[30, 132], [48, 128], [72, 130], [96, 134], [112, 142], [104, 150], [84, 148], [70, 156], [52, 151], [36, 145]], tone: 'silver', seed: 61},
  // the stage bank: the lattice's posts all stand on it; its upper edge lies behind them, its lower edge in gentle waves
  {p: [[-56, 108], [-46, 100], [-30, 96], [-14, 98], [2, 92], [20, 96], [34, 101], [48, 95], [62, 100], [76, 92], [90, 95], [104, 90], [118, 96], [130, 99], [154, 93], [170, 90], [184, 96], [198, 92], [214, 99], [230, 95], [246, 101], [262, 96], [270, 100], [274, 110],
    [270, 122], [252, 128], [234, 124], [214, 131], [192, 128], [170, 134], [148, 130], [130, 134], [118, 139], [106, 131], [94, 137], [82, 128], [58, 132], [36, 128], [22, 135], [8, 129], [-6, 135], [-18, 128], [-32, 132], [-42, 124], [-50, 120]], tone: 'gold', seed: 62, kiri: [.5, .62]},
  // the water's bank: from under the stage's left foot down the valley beside the Otowa water, a narrow arm that follows it
  {p: [[-62, 108], [-80, 104], [-98, 109], [-114, 106], [-130, 116], [-148, 118], [-166, 128], [-184, 130], [-202, 140], [-222, 142], [-240, 152], [-258, 154], [-274, 166], [-294, 170], [-312, 184], [-322, 196],
    [-318, 204], [-300, 198], [-290, 190], [-278, 192], [-268, 181], [-256, 184], [-246, 171], [-234, 172], [-226, 162], [-206, 160], [-196, 152], [-184, 154], [-170, 146], [-158, 149], [-148, 142], [-140, 139], [-130, 141], [-120, 133], [-110, 135], [-100, 127], [-88, 128], [-72, 124]], tone: 'gold', seed: 63},
  // the east bank: a broad arm under the maple on the right, its lower edge dipping to the stone
  {p: [[226, 110], [240, 104], [258, 100], [276, 102], [296, 96], [318, 98], [338, 94], [358, 100],
    [358, 146], [342, 152], [324, 148], [306, 156], [288, 162], [270, 172], [254, 176], [240, 166], [228, 158], [222, 144], [220, 126]], tone: 'gold', seed: 64},
];
/** The clusters, for the measuring and checking scripts. */
const PIECES = {BANKS};
export {PIECES};

export const higashiyama = composition([
  () => tongues('bank', BANKS),
  () => stream('otowa-water', [[-80, 138], [-150, 156], [-222, 176], [-284, 204], [-330, 238]], [5, 8, 12, 17, 24]),
  () => shell('shell', [[-118, 146, 4, 2], [-196, 166, 4.8, 5], [-262, 192, 5.4, 8]]),
  // The pieces whose form is a picture's (reliefs/higashiyama.json), far to near: mountains and mist, then what stands.
  () => reliefHill('W_HIGASHIYAMA', 'nishiyama', -252, -100),
  () => reliefHill('W_HIGASHIYAMA', 'otowa', 113, -45),
  () => relief('W_HIGASHIYAMA', 'yasaka-tower', -300, -112, {kind: KIND.tier, layer: 1}),
  () => reliefMist('W_HIGASHIYAMA', 'mist-west', -274, -76),
  () => reliefMist('W_HIGASHIYAMA', 'mist-hall', 284, -60),
  () => relief('W_HIGASHIYAMA', 'butai', 106, 104, {kind: KIND.tier, layer: 2}),
  () => relief('W_HIGASHIYAMA', 'maple-a', -142, 216),
  () => relief('W_HIGASHIYAMA', 'maple-b', 138, 218),
  () => relief('W_HIGASHIYAMA', 'maple-c', 318, 124),
  () => reliefInlay('W_HIGASHIYAMA', 'momiji-west', -239, 206),
  () => reliefInlay('W_HIGASHIYAMA', 'momiji-east', 61, 222),
  () => relief('W_HIGASHIYAMA', 'rock-butai-foot', 3, 172, {kind: KIND.rock, layer: 1}),
  () => relief('W_HIGASHIYAMA', 'rock-east-bank', 257, 200, {kind: KIND.rock, layer: 1}),
  // The bird's two perches; preparePlate sets it on each tree's bare branch.
  () => reliefBird('W_HIGASHIYAMA', 'uguisu', [[-136, 178, 1, 'maple-a'], [293, 79, -1, 'maple-c']]),
]);
