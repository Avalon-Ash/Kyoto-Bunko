// 伏見区・稲荷. A diagonal, not a centre: the great torii in the near corner, the two-storey gate behind it, and
// a line of gates climbing the mountain to the far corner. The fox keeps the other near corner.
// The sky above the gate and the ground between the fox and the climb stay empty nashiji.
// The ground (doha.js) is drawn piece by piece, every outline written here as control points:
//   the mountain  Inari-yama, ONE body of five rounded heads that overlap, in the far-mountain (toyama) manner; its foot is
//                 dissolved by the mist that cuts across its flank. No rocks on it.
//   the far range three low heads at the far left, the same way.
//   the near land quiet tongues of sand under the great torii, the two-storey gate and the fox: the shore is a soft curve.
//   the rocks     only in the near land, each against something: see ROCKS.
import {KIND, branchPine as pine, shell, torii, romon, fox, pawPrints, steppingStones, lantern} from './vocab.js';
import {tongues} from './doha.js';
import {relief, reliefBird, reliefHill, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

/** Five gates up the slope, each smaller than the one before and clear of its neighbours. */
function climb() {
  // The z intervals clear the full height of the preceding gate, so their x spans can overlap safely.
  const steps = [[14, 144], [76, 62], [132, -12], [181, -78], [224, -136]];
  return steps.flatMap(([x, z], i) => torii(`gate-${i}`, x, z, .74 - i * .075));
}

// Toyama maki-e (far mountain): each head is one smooth ridge, [x, z] from its left foot to its right: a main peak and a shoulder or
// two, never the same either side. Flat fine powder, brightest on the ridge and thinning down to the ground; a nearer head's ridge
// lies bright over the faded foot of the one behind. Gold, or a paler cooler blue-gold. Far to near.
const MOUNTAIN = [
  // 1 (blue-gold, pale and cool: the one in another metal) the farthest, back left: a full arc, its peak a little left of the middle
  {ridge: [[-10, -118], [14, -166], [60, -204], [112, -214], [172, -196], [218, -168], [248, -126]], depth: 80, tone: 'blue'},
  // 2 (gold) behind on the right and the largest: the arc climbs slowly and drops steeply at the right
  {ridge: [[150, -112], [190, -170], [250, -210], [310, -218], [352, -184], [360, -140]], depth: 84},
  // 3 (gold) in front on the left: a broad head, falling away to the right
  {ridge: [[0, -90], [42, -128], [104, -150], [164, -144], [206, -116], [234, -82]], depth: 80},
  // 4 (gold) in front on the right: a small round head with its peak toward the right
  {ridge: [[198, -78], [216, -120], [246, -142], [292, -140], [330, -114], [354, -96]], depth: 72},
];
const FAR = [
  {ridge: [[-358, -96], [-330, -134], [-284, -160], [-238, -182], [-206, -170], [-190, -138]], depth: 70, tone: 'blue'},
  {ridge: [[-254, -92], [-228, -140], [-190, -170], [-150, -152], [-118, -108]], depth: 66},
  {ridge: [[-358, -80], [-336, -112], [-306, -124], [-280, -108], [-262, -86]], depth: 52},
];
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

// Rocks traced from the lacquer photographs, with the far planes continuing beneath the near ones.
export const ROCKS = [
  // left lid, rear hump and curled shoulders; 01-lids-pair.webp pixels in trace-fushimi-torii-foot.py.
  {id: 'torii-foot', x: -139, z: 211, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', mat: 'silver', stray: .4, kiri: [{at: [10, -4], size: [4, 2]}], d: [[-5.1, -2.2], [-1.7, -6.9], [0.9, -10.4], [5.1, -13.4], [10.0, -14.7], [14.8, -12.1], [20.5, -8.6], [22.7, -4.3], [22.4, 10.7], [16.0, 9.5], [8.1, 12.1], [3.6, 14.3], [-3.6, 10.4], [-5.4, 3.9], [-5.1, 3.9]], rise: {ridge: [[0.5, -6], [9, -12], [15.5, -9]], h: 1.55, fall: 74}},
      {edge: 'crisp', stray: .35, fade: {x: [-28, 5.8], from: 1, to: .4}, d: [[-28.0, 1.3], [-24.6, -3.0], [-18.2, -6.1], [-13.0, -6.5], [-10.7, -4.8], [-4.3, -6.1], [0.9, -3.9], [5.8, 1.3], [4.7, 10.4], [-2.4, 13.4], [-11.8, 13.8], [-20.9, 11.2], [-23.1, 6.5], [-27.2, 5.2]], rise: {ridge: [[-22, -1], [-13, -3], [-5, -1]], h: 1.48, fall: 105}},
      {edge: 'crisp', stray: .12, d: [[-19.4, 9.1], [-17.5, 3.9], [-12.2, -0.4], [-8.5, -2.2], [-6.2, -0.9], [-9.6, 2.6], [-3.9, 2.2], [0.9, 5.2], [-0.6, 10.4], [-5.1, 13.8], [-12.6, 14.7], [-17.9, 12.5]], rise: {ridge: [[-11, 2], [-9.5, 0], [-4, 4]], h: 1.1, fall: 83}, paleRim: true},
      {edge: 'crisp', mat: 'gold', stray: .5, kiri: [{at: [16, 10], size: [8, 3]}], d: [[2.4, 14.3], [4.3, 9.9], [8.8, 6.5], [16.0, 4.3], [20.5, 4.3], [25.4, 6.5], [28.0, 10.4], [25.7, 12.5], [19.0, 10.8], [12.6, 10.8], [7.0, 14.3]], rise: {ridge: [[11, 9], [18, 6], [22, 6.5]], h: 0.83, fall: 75}, paleRim: true},
      {edge: 'crisp', mat: 'olive', d: [[-13, 10], [-10, 6], [-6, 5], [-4, 7], [-1, 5], [4, 8], [6, 13], [1, 12], [-6, 14], [-12, 13]],
        rise: {ridge: [[-10, 8], [-7, 7], [-4, 9], [0, 7], [3, 9]], h: 1.22, fall: 76}},
    ],
    on: 'the east post of the great torii and the root of the pine, on the big gold ground', why: 'a stone where the torii post and the pine both plant their feet, the stone that holds the ground between them'},
  // left lid, gold blocks below the bank; 01-lids-pair.webp pixels in trace-fushimi-romon-step.py.
  {id: 'romon-step', x: -166, z: 47, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', mat: 'gold', stray: .5, kiri: [{at: [2, -8], size: [10, 4]}], d: [[-19.0, -11.6], [-16.6, -14.4], [-9.7, -15.4], [-5.7, -17.7], [1.2, -18.2], [5.7, -15.4], [13.4, -14.4], [18.2, -8.8], [20.2, -0.9], [17.8, 6.1], [10.1, 7.0], [-0.4, 5.6], [-10.5, 3.7], [-15.8, 3.7], [-18.6, 3.7]], rise: {ridge: [[-14, -11], [-6.5, -14.5], [1, -12], [8, -12.5]], h: 1.6, fall: 96}, paleRim: true},
      {edge: 'crisp', stray: .15, d: [[11.3, 2.9], [15.4, 0.5], [18.6, -5.1], [23.1, -7.9], [27.9, -7.4], [30.8, -4.2], [34.0, 1.4], [31.6, 8.8], [26.3, 14.0], [18.6, 14.0], [13.4, 10.7]], rise: {ridge: [[19, -3], [26, -5], [30, -2]], h: 1.05, fall: 72}},
      {edge: 'crisp', mat: 'gold', stray: .4, kiri: [{at: [8, 8], size: [6, 3]}], d: [[-18.2, 4.2], [-12.5, -0.5], [-8.5, -1.4], [-5.7, -7.4], [-1.6, -7.9], [2.8, -5.1], [7.3, -4.2], [11.3, -1.4], [10.9, 3.7], [17.8, 5.6], [19.8, 8.6], [20.2, 10.2], [15.8, 13.0], [10.1, 13.0], [4.9, 14.9], [-3.2, 14.0], [5.3, 15.4], [-1.6, 16.3], [-8.1, 13.5], [-14.6, 9.3]], rise: {ridge: [[-6, 1], [1, -3], [9, 0]], h: 1.44, fall: 108}, paleRim: true, hole: {at: [-1.2, 5.1], r: [1.6, 2.3], fill: 'ring', core: {r: [0.88, 1.265]}}},
      {edge: 'crisp', mat: 'gold', stray: .45, fade: {x: [-34, -.4], from: 1, to: .5}, d: [[-34.0, 5.1], [-31.2, 1.9], [-25.1, 0.0], [-17.8, 0.9], [-12.1, 3.7], [-8.5, 7.4], [-3.6, 9.8], [-0.4, 12.9], [-0.4, 15.4], [-5.3, 16.3], [-10.5, 13.0], [-9.7, 16.8], [-14.6, 18.2], [-19.0, 14.0], [-25.5, 11.6], [-29.5, 16.3], [-33.2, 16.8]], rise: {ridge: [[-29, 5], [-21, 3], [-15, 5]], h: 1.33, fall: 99}, paleRim: true},
    ],
    on: 'the small gold ground east of the two-storey gate, at its foot', why: 'the stone the steps of the gate rest on'},
  // right lid, dark rock above the lower rim; 01-lids-pair.webp pixels in trace-fushimi-fox-seat.py.
  {id: 'fox-seat', x: 227, z: 212, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', mat: 'silver', stray: .4, kiri: [{at: [-6, -8], size: [4, 2]}], fade: {x: [-13.8, 17.2], from: 1, to: .5}, d: [[-13.8, -11.0], [-10.8, -14.5], [-4.9, -17.0], [-1.2, -17.3], [2.2, -15.2], [5.8, -11.7], [11.1, -7.4], [15.1, -2.8], [17.2, 3.2], [15.7, 7.8], [7.4, 10.6], [0.3, 14.2], [-4.9, 11.7], [-5.0, 12.3], [-5.9, 12.5], [-11.7, 11.0], [-13.2, 6.7], [-13.5, 0.4], [-13.2, -5.3]], rise: {ridge: [[-11, -8], [-6, -13], [-2, -14], [4, -10]], h: 1.65, fall: 80}},
      {edge: 'crisp', stray: .15, d: [[-24.0, 8.5], [-21.5, 5.7], [-17.2, 5.0], [-14.5, 2.8], [-10.5, 2.8], [-7.7, 5.3], [-5.8, 10.3], [-4.6, 13.1], [-8.9, 14.2], [-12.9, 11.7], [-17.5, 13.1], [-21.8, 11.7]], rise: {ridge: [[-21, 8], [-14, 5], [-9, 7]], h: 1.12, fall: 110}, paleRim: true},
      {edge: 'crisp', mat: 'silver', stray: .35, fade: {x: [-.9, 24], from: .6, to: 1}, d: [[-0.9, 12.0], [3.1, 7.8], [8.0, 6.4], [12.3, 5.3], [14.8, 2.8], [18.8, 2.1], [22.8, 4.2], [24.0, 7.8], [19.1, 9.9], [23.4, 12.0], [19.4, 14.9], [13.8, 15.6], [10.8, 17.3], [3.4, 15.6]], rise: {ridge: [[6, 10], [12, 8], [18, 4], [21, 6]], h: 1.05, fall: 73}, paleRim: true},
      {edge: 'crisp', mat: 'gold', d: [[-10, 7], [-8, 0], [-5, -4], [-2, -3], [2, -6], [6, -3], [7, 3], [12, 7], [10, 11], [4, 9], [-1, 11], [-4, 6]],
        kiri: [{at: [2, 2], cols: 2, rows: 2}], rise: {ridge: [[-7, 1], [-4, -2], [-2, 0], [2, -3], [5, 0]], h: 1.43, fall: 105}},
    ],
    on: 'the shore of the fox ground, east of its stone seat', why: 'a stone by the seat: the fox sits among stones'},
];

/** The clusters, for the measuring and checking scripts. */
const PIECES = {MOUNTAIN, FAR, COURT, FOX};
export {PIECES};

export const fushimi = composition([
  () => tongues('court', COURT),
  () => tongues('fox-land', FOX),
  () => shell('shell', [[-128, 132, 5, 8], [58, 122, 4.2, 2], [176, 58, 4.6, 5], [268, -12, 4, 3]]),
  () => steppingStones('sando', [[-47, 154, 7], [-17, 153, 7], [14, 153, 7], [45, 112, 6.5], [76, 71, 6.5], [104, 34, 6], [132, -3, 6], [158, -36, 5.5], [181, -69, 5.5], [204, -98, 5], [224, -127, 5]]),
  () => pawPrints('trail', [[34, 126], [56, 136], [80, 142], [104, 152], [128, 158], [146, 168]]),
  // The pieces whose form is a picture's (reliefs/fushimi.json), far to near: mountains and mist, then what stands.
  () => reliefHill('W_FUSHIMI', 'range-far', -236, -120),
  () => reliefHill('W_FUSHIMI', 'inari', 172, -76),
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
  () => reliefBird('W_FUSHIMI', 'uguisu', [[-80, 192, 1, 'pine-a'], [300, 165, -1, 'pine-b']]),
]);
