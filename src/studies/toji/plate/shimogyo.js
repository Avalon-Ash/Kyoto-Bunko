// Unequal twin roofs share a long baseline and a small connecting gallery, answered by a great fan-leaved tree.
// The foreground between ginkgo and pine is an unpainted court; the back wall supplies a quiet horizontal limit.
import {KIND, branchGinkgo as ginkgo, branchPine as pine, lantern} from './vocab.js';
import {tongues} from './doha.js';
import {relief, reliefBird, reliefInlay, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

// The ground (doha.js) is drawn piece by piece, every outline written here as control points. There is no mountain in this ward.
//   the bank  one long, shallow bank across the near end of the lid, in three pieces, each lying over the end of the one before: the ginkgo stands at its
//             left end and the pine at its right, the fallen fans, the ginkgo's stone and the east stone lie on it. Behind it the court is bare lacquer,
//             the two halls standing on it (their roofs read against the dark) and the mist behind them.
/// The pieces, far to near (a later piece lies over an earlier one). Each outline is written as a few broad lobes (a big lobe 40-70 wide, a small
/// one 15-25) with bays of different depths between, the lobes toward the halls on the back edge and toward the viewer on the front.
const BANK = [
  // the court under the two halls: its back edge is hidden behind their walls, its front thins toward the viewer, with one lobe
  // reaching forward under the pair of lanterns. Why: the halls and the lanterns need ground to stand on; bare lacquer left them floating.
  {p: [[-226, -50], [-196, -64], [-168, -66], [-140, -72], [-116, -60], [-90, -60], [-66, -50], [-40, -52], [-10, -46], [16, -50], [40, -66], [66, -70], [90, -82], [118, -90], [148, -80], [176, -84], [200, -82], [228, -62], [232, -44], [222, -22], [204, -6],
    [196, 14], [190, 36], [178, 54], [150, 62], [122, 58], [100, 62], [78, 54], [66, 36], [58, 14], [40, -2], [10, -10], [-20, -4], [-54, -16], [-90, -20], [-130, -14], [-168, -26], [-204, -30], [-222, -40]], tone: 'gold', seed: 80},
  // left: under the great ginkgo and the fallen fans; its back edge has two big lobes and two small, its right end round and low
  {p: [[-336, 178], [-334, 160], [-322, 148], [-300, 145], [-282, 152], [-270, 157], [-262, 149], [-252, 150], [-246, 158], [-232, 143], [-214, 138], [-196, 144], [-186, 158], [-178, 152], [-160, 145],
    [-140, 148], [-126, 154], [-118, 150], [-106, 146], [-92, 152], [-84, 154], [-76, 162], [-68, 168], [-64, 176], [-62, 188], [-70, 204], [-84, 214], [-100, 220], [-122, 221], [-140, 216], [-150, 211], [-160, 218], [-180, 221],
    [-196, 224], [-212, 221], [-224, 219], [-236, 212], [-248, 218], [-268, 221], [-286, 217], [-300, 222], [-322, 218], [-334, 204], [-338, 190]], tone: 'gold', seed: 81},
  // middle: under the ginkgo's stone and the east stone; lies over the left piece's right end; two big lobes on the back edge, the right one the higher
  {p: [[-130, 176], [-126, 160], [-120, 152], [-106, 149], [-94, 142], [-78, 138], [-62, 141], [-48, 147], [-34, 153], [-22, 160], [-14, 160], [0, 152], [10, 146], [22, 150], [32, 158], [52, 150], [80, 140], [110, 138], [132, 146],
    [146, 154], [160, 148], [176, 142], [194, 148], [210, 158], [218, 172], [216, 190], [204, 206], [188, 214], [170, 219], [146, 217], [130, 210], [116, 217], [90, 221], [62, 219], [40, 213],
    [26, 219], [4, 221], [-16, 216], [-30, 208], [-44, 215], [-70, 219], [-96, 217], [-112, 210], [-124, 200], [-132, 190]], tone: 'gold', seed: 82},
  // right: under the east pine; lies over the middle piece's right end; one big lobe above the pine and a small one beside it
  {p: [[188, 186], [192, 164], [206, 152], [228, 146], [250, 138], [262, 134], [278, 140], [292, 148], [300, 142], [312, 144], [322, 152], [334, 164], [342, 180], [340, 196], [330, 208], [316, 215],
    [296, 219], [274, 221], [256, 215], [240, 221], [220, 219], [204, 213], [192, 204], [188, 194]], tone: 'gold', seed: 83},
];
// Rocks (docs/plans/2026-11-16-doha.md §15.1, §18.1): the crag, the same upright sharp cluster as Fushimi and Nakagyo. A cluster is one large
// crag of three or four blocks (a ridge each: [dx, dz, height, radius]; a block listed later lies in front of the one before), one small crag
// beside it, fine grain lines, flat pebbles at the foot, and on a few of them a small group of cut-gold squares. Everything is relative to
// (x, z). on: what it stands against; why: the reason it is there.
export const ROCKS = [
  // 02-table-top.webp, trace-shimogyo-ginkgo-stone.py: rear blade, east blade, low stone, folded blade (far to near).
  {id: 'ginkgo-stone', x: -104, z: 206, scale: 0.66, body: 'olive',
    lobes: [
      {edge: 'crisp', stray: .1, d: [[-2.3, -23.5], [0.5, -24.5], [5.6, -23.0], [9.9, -26.5], [12.8, -24.5], [17.5, -21.0], [21.8, -17.4], [26.2, -10.4], [29.1, -6.8], [27.3, -4.3], [30.5, -1.3], [26.5, 7.3], [24.0, 4.3], [21.1, 0.3], [13.9, -1.3], [7.8, -2.8], [3.1, -5.3], [-0.5, -7.8], [-3.4, -8.3]],
        rise: {ridge: [[-0.5, -21], [10, -23], [20, -16]], h: 1.31, fall: 74}, paleRim: true},
      {edge: 'crisp', mat: 'gold', stray: .3, fade: {x: [-4.9, 26.9], from: 1, to: .5}, d: [[-4.9, -10.4], [-2.0, -12.4], [6.3, -9.9], [9.6, -11.9], [12.8, -15.4], [17.5, -14.9], [21.1, -10.9], [24.0, -3.8], [25.1, 1.3], [26.9, 6.3], [25.5, 10.9], [25.8, 17.4], [22.6, 16.4], [19.3, 12.4], [16.4, 7.8], [12.1, 7.3], [7.0, 9.9], [4.5, 15.4], [0.9, 9.9], [-2.3, 5.3], [-4.9, -1.3]],
        rise: {ridge: [[-2, -7], [7.5, -8.5], [18, -8]], h: 1.26, fall: 98}, paleRim: true},
      {edge: 'crisp', stray: .12, d: [[-30.5, 11.4], [-28.3, 8.3], [-24.0, 8.8], [-19.3, 7.3], [-15.7, 5.3], [-11.7, 4.8], [-9.2, 0.3], [-7.8, -2.8], [-7.4, 4.3], [-4.9, 10.4], [-2.0, 13.9], [2.3, 17.4], [1.6, 20.0], [-2.3, 21.0], [-7.8, 20.5], [-11.7, 19.0], [-13.5, 16.9], [-17.1, 18.4], [-18.6, 23.5], [-22.2, 26.5], [-25.1, 25.0], [-27.6, 20.5], [-29.4, 19.5]],
        rise: {ridge: [[-15, 7], [-9, 2.5], [-8, 6.5]], h: 0.92, fall: 111}, paleRim: true, hole: {at: [-26.2, 13.4], r: [1.4, 2.5], fill: 'ring', core: {r: [0.77, 1.38]}}},
      {edge: 'crisp', mat: 'gold', stray: .5, kiri: [{at: [1, 0], size: [8, 12]}], d: [[-9.2, 0.8], [-8.1, -11.9], [-5.6, -13.4], [-2.3, -10.4], [1.6, -8.8], [4.2, -5.8], [6.7, -1.3], [9.2, 1.8], [11.0, 5.3], [10.3, 8.3], [6.0, 5.8], [2.7, 3.3], [0.2, -0.3], [-2.7, -1.8], [-1.6, 4.3], [2.0, 10.4], [4.9, 15.9], [2.7, 18.4], [-1.6, 14.9], [-4.5, 11.9], [-7.0, 7.3]],
        rise: {ridge: [[-6, -9], [-3, -7], [2.5, -4]], h: 1.45, fall: 79}, paleRim: true},
    ],
    on: 'the near edge of the bank, at the join of its left and middle pieces, beyond the fallen fans', why: 'the stone the fans drift to and lie against: the leaves of the ginkgo stop at it'},
  // 01-lids-pair.webp, trace-shimogyo-east-stone.py: rear shoulder, right ledge, front toe (far to near).
  {id: 'east-stone', x: 173, z: 178, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', stray: .5, fade: {x: [-30, 7.1], from: .2, to: 1}, d: [[-30.0, 2.6], [-29.7, -1.9], [-27.7, -4.5], [-25.2, -5.9], [-23.2, -8.9], [-20.0, -9.3], [-17.1, -10.8], [-12.6, -10.4], [-9.4, -8.9], [-5.2, -9.6], [-0.3, -8.2], [3.9, -7.0], [7.1, -3.7], [4.2, 0.0], [-1.3, 2.2], [-7.1, 3.0], [-12.6, 2.2], [-17.7, 3.0], [-22.9, 4.5], [-27.1, 3.3]],
        rise: {ridge: [[-21, -7], [-13, -6], [-8, -7], [1, -4]], h: 1.45, fall: 109}},
      {edge: 'crisp', mat: 'gold', stray: .35, fade: {x: [-9, 30], from: .6, to: 1}, d: [[-9.0, 2.2], [-6.8, -1.9], [-1.6, -4.1], [3.5, -4.8], [8.7, -4.5], [13.2, -5.2], [17.7, -7.8], [21.6, -8.9], [24.5, -7.4], [28.1, -3.0], [29.7, 1.1], [30.0, 5.2], [28.4, 6.3], [24.2, 4.5], [18.7, 3.0], [15.5, 2.2], [7.7, 4.1], [3.5, 5.9], [-2.9, 3.7], [-7.7, 4.1]],
        rise: {ridge: [[6, -2.5], [16.5, -5], [22, -5]], h: 1.29, fall: 76}, paleRim: true},
      {edge: 'crisp', mat: 'gold', stray: .5, kiri: [{at: [16, 5], size: [12, 3]}], d: [[4.2, 3.0], [8.1, 0.7], [12.6, 0.0], [16.5, -1.1], [20.0, 0.0], [23.9, 1.9], [27.7, 4.1], [28.7, 6.7], [26.1, 7.0], [21.9, 4.8], [18.4, 3.7], [21.6, 6.3], [23.9, 8.2], [21.9, 9.6], [18.1, 9.3], [14.2, 7.4], [16.1, 10.0], [13.5, 10.8], [8.4, 8.9], [7.4, 6.3], [3.5, 5.2]],
        rise: {ridge: [[11, 3], [16, 1], [21, 3]], h: 1.02, fall: 104}, paleRim: true},
    ],
    on: 'the right end of the bank\'s middle piece, a way before the east pine', why: 'the stone that stands between the Goei-do\'s court and the pine: where the bank passes to the pine\'s ground'},
];

/** The clusters, for the measuring and checking scripts. */
const PIECES = {BANK};
export {PIECES};

export const shimogyo = composition([
  () => tongues('bank', BANK),
  // The pieces whose form is a picture's (reliefs/shimogyo.json), far to near: mountains and mist, then what stands.
  () => relief('W_SHIMOGYO', 'back-wall', 0, -181, {kind: KIND.tier, layer: 2}),
  () => reliefMist('W_SHIMOGYO', 'mist-west', -284, -146),
  () => reliefMist('W_SHIMOGYO', 'mist-east', 284, -150),
  () => relief('W_SHIMOGYO', 'watari', -37, -39, {kind: KIND.tier, layer: 2, group: 'twin-halls'}),
  () => relief('W_SHIMOGYO', 'amidado', -154, -39, {kind: KIND.tier, layer: 2, group: 'twin-halls', order: 1}),
  () => relief('W_SHIMOGYO', 'goeido', 132, -38, {kind: KIND.tier, layer: 2, group: 'twin-halls', order: 2}),
  () => relief('W_SHIMOGYO', 'goeido-lantern-west', 88, 48, {kind: KIND.tier, layer: 2}),
  () => relief('W_SHIMOGYO', 'goeido-lantern-east', 168, 48, {kind: KIND.tier, layer: 2, piece: 'goeido-lantern-west'}),
  () => reliefInlay('W_SHIMOGYO', 'ginkgo-fall', -200, 226),
  () => reliefInlay('W_SHIMOGYO', 'ginkgo-fall-east', -22, 212),
  () => relief('W_SHIMOGYO', 'great-ginkgo', -239, 199),
  () => relief('W_SHIMOGYO', 'east-pine', 314, 202),
  () => relief('W_SHIMOGYO', 'rock-ginkgo-stone', -113, 224, {kind: KIND.rock, layer: 1}),
  () => relief('W_SHIMOGYO', 'rock-east-stone', 185, 194, {kind: KIND.rock, layer: 1}),
  // The bird's two perches; preparePlate sets it on each tree's bare branch.
  () => reliefBird('W_SHIMOGYO', 'uguisu', [[-282, 145, 1, 'great-ginkgo'], [272, 161, -1, 'east-pine']]),
]);
