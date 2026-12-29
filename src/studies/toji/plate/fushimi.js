// 伏見区・稲荷. A diagonal, not a centre: the great torii in the near corner, the two-storey gate behind it, and
// a line of gates climbing the mountain to the far corner. The fox keeps the other near corner.
// The sky above the gate and the ground between the fox and the climb stay empty nashiji.
// The ground (doha.js) is drawn piece by piece, every outline written here as control points:
//   the mountain  Inari-yama, ONE body of five rounded heads that overlap, in the far-mountain (toyama) manner; its foot is
//                 dissolved by the mist that cuts across its flank. No rocks on it.
//   the far range three low heads at the far left, the same way.
//   the near land quiet tongues of sand under the great torii, the two-storey gate and the fox: the shore is a soft curve.
//   the rocks     only in the near land, each against something: see ROCKS.
import {KIND, shell, pawPrints, steppingStones} from './vocab.js';
import {tongues} from './doha.js';
import {relief, reliefBird, reliefHill, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

// The near land. Each outline is written round the piece, one point per bend of the shore.
const COURT = [
  // under the two-storey gate: a small silver islet on the left, the wide gold ground the gate stands on, a small gold crescent on the right
  {at: [-318, 26], p: [[-26, -4], [-12, -12], [8, -10], [22, 0], [26, 10], [8, 14], [-10, 12], [-24, 8]], tone: 'silver', seed: 31},
  {at: [-250, 46], p: [[-96, 6], [-78, -8], [-52, -12], [-30, -22], [-4, -16], [22, -24], [50, -14], [76, -10], [98, 4], [82, 16], [56, 14], [34, 24], [8, 20], [-20, 26], [-48, 18], [-70, 22]], tone: 'gold', seed: 32, kiri: [.52, .74]},
  {at: [-160, 48], p: [[-30, -10], [-16, -12], [0, -4], [16, -2], [32, -10], [40, -4], [28, 8], [10, 12], [-8, 10], [-24, 6], [-36, 0]], tone: 'gold', seed: 33},
  // under the great torii: a small silver spit, a medium gold boomerang, and the big gold ground
  {at: [-296, 166], p: [[-34, 0], [-14, -10], [10, -12], [34, -6], [46, 2], [28, 8], [6, 10], [-14, 14], [-30, 10]], tone: 'silver', seed: 34},
  {at: [-150, 166], p: [[-52, -8], [-34, -12], [-14, -4], [4, 4], [26, 6], [44, 2], [56, 10], [46, 18], [24, 16], [2, 14], [-20, 10], [-42, 6]], tone: 'gold', seed: 35},
  {at: [-222, 198], p: [[-128, 8], [-112, -8], [-92, -13], [-74, -24], [-50, -20], [-30, -14], [-6, -26], [22, -22], [44, -12], [70, -17], [98, -8], [124, 4], [104, 16], [78, 19], [56, 27], [30, 22], [2, 26], [-28, 19], [-58, 24], [-90, 18], [-112, 19]], tone: 'gold', seed: 36, kiri: [.1, .3]},
];
const FOX = [
  {at: [104, 186], p: [[-36, 2], [-20, -6], [-4, -12], [14, -10], [30, -2], [22, 6], [6, 8], [-12, 14], [-28, 10]], tone: 'silver', seed: 41},
  {at: [176, 208], p: [[-80, 2], [-62, -10], [-40, -12], [-24, -6], [-8, -14], [14, -22], [40, -16], [64, -8], [80, 2], [62, 12], [40, 10], [22, 18], [-4, 22], [-30, 18], [-56, 16]], tone: 'gold', seed: 42},
  {at: [250, 184], p: [[-16, 0], [-8, -8], [6, -8], [16, 0], [10, 8], [-4, 10], [-14, 6]], tone: 'silver', seed: 43},
];

/** The clusters, for the measuring and checking scripts. */
const PIECES = {COURT, FOX};
export {PIECES};

export const fushimi = composition([
  () => tongues('court', COURT),
  () => tongues('fox-land', FOX),
  () => shell('shell', [[-128, 132, 5, 8], [58, 122, 4.2, 2], [176, 58, 4.6, 5], [268, -12, 4, 3]]),
  () => steppingStones('sando', [[-47, 154, 7], [-17, 153, 7], [14, 153, 7], [45, 112, 6.5], [76, 71, 6.5], [104, 34, 6], [132, -3, 6], [158, -36, 5.5], [181, -69, 5.5], [204, -98, 5], [224, -127, 5]]),
  () => pawPrints('trail', [[34, 126], [56, 136], [80, 142], [104, 152], [128, 158], [146, 168]]),
  // The pieces whose form is a picture's (reliefs/fushimi.json), far to near: mountains and mist, then what stands.
  () => reliefHill('W_FUSHIMI', 'range-far', -236, -116),
  () => reliefHill('W_FUSHIMI', 'inari', 123, -36),
  () => reliefMist('W_FUSHIMI', 'mist-sky', -261, -186),
  () => reliefMist('W_FUSHIMI', 'mist-gate', -270, -64),
  () => reliefMist('W_FUSHIMI', 'mist-foot', 262, 84),
  () => relief('W_FUSHIMI', 'gate-4', 224, -136, {kind: KIND.tier, layer: 2, piece: 'gate', scale: 0.6}),
  () => relief('W_FUSHIMI', 'gate-3', 181, -78, {kind: KIND.tier, layer: 2, piece: 'gate', scale: 0.7}),
  () => relief('W_FUSHIMI', 'gate-2', 132, -12, {kind: KIND.tier, layer: 2, piece: 'gate', scale: 0.8}),
  () => relief('W_FUSHIMI', 'gate-1', 76, 62, {kind: KIND.tier, layer: 2, piece: 'gate', scale: 0.9}),
  () => relief('W_FUSHIMI', 'gate-0', 14, 144, {kind: KIND.tier, layer: 2, piece: 'gate'}),
  () => relief('W_FUSHIMI', 'romon', -250, 40, {kind: KIND.tier, layer: 2}),
  () => relief('W_FUSHIMI', 'torii', -232, 204, {kind: KIND.tier, layer: 2}),
  () => relief('W_FUSHIMI', 'torii-lantern', -334, 212, {kind: KIND.tier, layer: 2}),
  () => relief('W_FUSHIMI', 'kitsune', 180, 200, {kind: KIND.tier, layer: 2}),
  () => relief('W_FUSHIMI', 'rock-romon-step', -167, 72, {kind: KIND.rock, layer: 1}),
  () => relief('W_FUSHIMI', 'rock-torii-foot', -180, 228, {kind: KIND.rock, layer: 1}),
  () => relief('W_FUSHIMI', 'rock-fox-seat', 117, 226, {kind: KIND.rock, layer: 1}),
  () => relief('W_FUSHIMI', 'pine-a', -77, 214),
  () => relief('W_FUSHIMI', 'pine-b', 273, 206),
  // The bird's two perches; preparePlate sets it on each tree's bare branch.
  () => reliefBird('W_FUSHIMI', 'uguisu', [[-80, 192, 1, 'pine-a'], [300, 165, -1, 'pine-b', 1.9]]),
]);
