// 南区・東寺. A composition, not a survey: the pagoda on its bank, the hall half lost in mist,
// a stream between two banks, pines in the foreground. A third of the ground stays empty nashiji.
// The ground (doha.js) is drawn piece by piece, every outline written here as control points:
//   the range    three low heads at the far upper left, behind the hall (the hall's roof lies against the lacquer below the crest).
//   the shores   a scalloped tongue under the hall, one under each pine group on the west and one broad one under the pagoda
//                on the east, each reaching to the water; a thin silver ribbon lies along the waterline on each side.
import {stream, streamEdge, suyari, pagoda, hall, stampedPine as pine, bird, shell, grassTufts, silverPlum} from './vocab.js';
import {mountain, tongues} from './doha.js';
import {rockSteps} from './rock-mesh.js';
import {composition} from './compose.js';

// The stream's own points and widths, kept here so its banks can be found again for the grass.
const STREAM = [[[-8, -150], [22, -70], [-30, 20], [14, 110], [-26, 232]], [7, 11, 17, 25, 36]];
/**
 * A tuft on the bank of the stream at t (0 head, 1 foot), side -1 east or 1 west, set 2.5 units out from the water.
 * @returns {[number, number, number, number, number, boolean]}
 */
function bankTuft(t, side, h, n, flower = false) {
  const [x, z] = streamEdge(...STREAM, t, side);
  return [x - side * 2.5, z, h, n, -side * .2, flower];
}

// The far range at the upper left, far to near. Why: the temple stands in the south of the city under a low line of hills; the lowest
// reads as the far horizon, and the stream rises out of the foot of the near one.
const RANGE = [
  // 1 (blue-gold, the farthest) at the far left, beyond the hall's west end: a full arc with its peak toward the left
  {ridge: [[-372, -122], [-358, -160], [-332, -186], [-296, -194], [-250, -184], [-206, -160], [-170, -128]], depth: 66, tone: 'blue'},
  // 2 (gold) the tallest, right of the hall over the stream's head: the stream rises at its foot; the hall's roof lies in the saddle between 1 and 2
  {ridge: [[0, -130], [16, -164], [44, -192], [84, -206], [122, -196], [152, -168], [170, -132]], depth: 66},
  // 3 (gold) a small head in front of the first, at the lid's left edge
  {ridge: [[-372, -100], [-358, -124], [-338, -142], [-312, -146], [-286, -136], [-266, -118], [-250, -100]], depth: 44},
];
/// The shores, far to near. Each outline is written round the piece as a few broad lobes (a big lobe 40-70 wide, a small one 15-25) with bays of different depths between.
// The west is one group laid one over another (the hall's tongue; then the far pine's, the middle one, and the near arm that follows the water and holds the stone).
const SHORES = [
  // west, under the hall: a long low tongue, five lobes along its back and five along its front, ending at the water above the first bend
  {p: [[-290, -26], [-280, -44], [-258, -54], [-236, -53], [-224, -44], [-218, -50], [-208, -56], [-196, -47], [-186, -54], [-160, -62], [-130, -62], [-104, -56], [-90, -46], [-80, -52], [-60, -58], [-44, -50], [-36, -44], [-30, -48], [-24, -40], [-26, -30],
    [-30, -20], [-40, -9], [-62, -4], [-84, -8], [-92, -16], [-100, -12], [-112, -5], [-126, -7], [-134, -14], [-142, -10], [-164, -2], [-196, -1], [-214, -8], [-222, -16], [-230, -12], [-240, -6], [-250, -10], [-254, -17], [-262, -12], [-278, -14]], tone: 'gold', seed: 41},
  // west, 1: under the far pine, off the lid's left edge: the biggest lobe is the pine's own ground; two small ones and a broad one below
  {p: [[-358, 138], [-352, 122], [-332, 113], [-312, 112], [-302, 121], [-294, 117], [-286, 111], [-278, 118], [-270, 122], [-262, 114], [-244, 110], [-226, 114], [-214, 124], [-208, 146], [-210, 170], [-214, 186],
    [-226, 194], [-232, 188], [-248, 200], [-268, 204], [-286, 198], [-292, 190], [-300, 196], [-312, 200], [-320, 194], [-334, 204], [-350, 200], [-358, 184], [-359, 160]], tone: 'gold', seed: 42},
  // west, 2: the middle one, under the near pine: lies over the far pine's right end and runs in under the next
  {p: [[-256, 168], [-250, 150], [-236, 140], [-216, 137], [-200, 142], [-192, 146], [-182, 139], [-170, 141], [-150, 133], [-128, 139], [-110, 152], [-100, 172], [-104, 196], [-110, 208],
    [-128, 213], [-150, 207], [-166, 214], [-186, 208], [-198, 203], [-212, 213], [-232, 207], [-246, 200], [-256, 188]], tone: 'gold', seed: 43},
  // west, 3: the near arm: its left lobe over the middle one, then up the west side of the water as a narrow arm; three lobes of different size down the water's edge
  {p: [[-146, 118], [-142, 108], [-138, 104], [-120, 99], [-100, 99], [-86, 105], [-79, 95], [-77, 84], [-68, 77], [-61, 68], [-60, 58], [-54, 50], [-46, 45], [-40, 46], [-34, 54], [-28, 64], [-23, 80], [-17, 92], [-22, 100], [-13, 108], [-12, 122], [-18, 133], [-29, 140], [-30, 150], [-31, 160], [-36, 166], [-44, 171], [-43, 180], [-48, 192], [-56, 204], [-62, 211],
    [-72, 213], [-88, 207], [-102, 212], [-120, 214], [-136, 206], [-152, 196], [-162, 178], [-160, 156], [-153, 136]], toward: STREAM[0], tone: 'gold', seed: 44},
  // the silver waterline on the west arm, laid over the gold along the water's side: a hand's breadth between the gold and the water
  {p: [[-34, 62], [-28, 71], [-22, 83], [-19, 92], [-27, 99], [-19, 107], [-18, 120], [-21, 130], [-28, 128], [-26, 116], [-28, 107], [-33, 100], [-29, 90], [-33, 80], [-39, 70], [-42, 63]], tone: 'silver', seed: 45},
  // east, a lobed tongue on the water's side for the first stone: a broad lobe, a small one and a mid one along its back
  {p: [[14, 66], [20, 50], [36, 42], [54, 40], [64, 46], [70, 40], [80, 38], [90, 44], [98, 49], [104, 48], [112, 58], [111, 70],
    [104, 80], [90, 84], [82, 80], [74, 82], [66, 90], [54, 88], [42, 84], [34, 86], [26, 82], [18, 76]], toward: STREAM[0], tone: 'gold', seed: 46},
  // east, 1: the tower's far bank: its back edge in four lobes of very different size, from the water to the lid's right edge
  {p: [[38, 140], [38, 124], [46, 112], [66, 106], [90, 108], [100, 114], [106, 108], [116, 104], [126, 110], [134, 116], [140, 112], [160, 102], [188, 100], [214, 104], [228, 112], [236, 104], [250, 98], [266, 102], [276, 108], [284, 102], [294, 98], [304, 104], [312, 110], [322, 102], [342, 106], [356, 120], [357, 142], [354, 160], [346, 172],
    [330, 176], [300, 168], [270, 174], [240, 166], [210, 172], [180, 168], [150, 174], [120, 168], [90, 172], [60, 166], [44, 160]], tone: 'gold', seed: 47},
  // east, 2: the tower's near left bank: reaches the water at its west end; its back edge lies in front of the pagoda's base
  {p: [[32, 170], [38, 158], [56, 154], [82, 158], [100, 152], [116, 160], [140, 156], [164, 162], [190, 158], [214, 164], [206, 186], [192, 198], [176, 206], [150, 200], [136, 210], [108, 203], [92, 210], [66, 204], [52, 212], [36, 204], [28, 188]], tone: 'gold', seed: 48},
  // east, 3: the tower's near right bank, over the end of the first: the pine on the right stands on it
  {p: [[176, 170], [200, 160], [226, 166], [250, 158], [278, 164], [296, 156], [324, 162], [346, 170], [354, 188], [340, 202], [320, 196], [298, 208], [274, 200], [252, 211], [232, 204], [206, 210], [184, 200], [170, 184]], tone: 'gold', seed: 49},
  // the silver waterline on the east bank, laid over the gold along the water's side
  {p: [[46, 142], [45, 154], [41, 166], [38, 180], [37, 192], [44, 193], [48, 181], [51, 167], [54, 154], [55, 142]], tone: 'silver', seed: 50},
];
// Rocks (docs/plans/2026-12-06-rocks-v4.md §5.2): lobed rocks, each lobe a silhouette written here point by point (rock-mesh.js),
// far to near: a later lobe lies over the ones before it. Tall lobes behind, low ones at the foot; cut gold in small uneven groups
// on the broad lobes; a hole or two with a rim. Everything is relative to (x, z); -z is up the picture. on: what it stands
// against; why: the reason it is there.
export const ROCKS = [
  // the first east tongue: a tall notched head, a shoulder to its right, a broad low lobe with a gold-floored hole at its left, three low ones at the foot; a small pair stands off to the right
  {id: 'stream-east', x: 56, z: 64, scale: 1.4, body: 'olive',
    lobes: [
      {d: [[-4, -2], [-6, -8], [-4.5, -13], [-1, -16], [2.5, -15], [5, -17], [8, -13], [9.5, -8], [8, -3], [4, 0], [0, .5]], kiri: [{at: [1.5, -9], cols: 2, rows: 3, turn: .2, drop: [1]}]},
      {d: [[6, -1], [7, -6], [10, -9], [14, -8.5], [16.5, -5], [16, 0], [12.5, 2.5], [8, 2]], kiri: [{at: [11.5, -3.5], cols: 2, rows: 1, turn: -.3}]},
      {d: [[-15.5, 3], [-16, -2], [-12.5, -6], [-8, -5], [-5, -6.5], [-2, -3], [-1, 2], [-3, 6], [-8, 7.5], [-13, 6.5]], hole: {at: [-10.5, -1], r: [2.3, 1.9], turn: .3, fill: 'gold'}, kiri: [{at: [-6, 2.5], cols: 2, rows: 2, turn: .5, drop: [3]}]},
      {d: [[-2, 6], [-1, 2.5], [3, 1], [7, 2.5], [9, 6], [7, 9.5], [3, 10.5], [-.5, 9.5]], kiri: [{at: [3.5, 5.5], cols: 2, rows: 2, turn: .1, drop: [0]}]},
      {d: [[-12, 9], [-10, 6.5], [-6.5, 6.5], [-4, 9], [-5.5, 11.5], [-9.5, 12]]},
      {d: [[8, 8.5], [10, 6], [14, 5.5], [17, 7.5], [16, 10.5], [12, 11.5], [9, 11]]},
      {mat: 'silver', d: [[22, 6.5], [23, 3], [26.5, 1.5], [30, 3.5], [30.5, 7.5], [27, 9.5], [23.5, 9]], kiri: [{at: [26.5, 5.5], cols: 1, rows: 1, turn: .4}]},
      {d: [[29.5, 8.5], [31, 6.5], [34, 7], [35, 9.5], [32.5, 11], [30, 10.5]]},
    ],
    on: 'the first east tongue, on the water side of the stream', why: 'a stone the bank keeps for the water: the stream is held on this side by it'},
  // the west near arm along the stream: tall and narrow, a silver head with a shoulder at its left, a broad gold lobe before them and two low ones at the foot
  {id: 'stream-west', x: -44, z: 116, scale: 1.4, body: 'gold',
    lobes: [
      {d: [[-1, -4], [-3, -10], [-2, -16], [0, -20], [3, -21.5], [5, -19], [7, -20], [9, -15], [8, -9], [6, -4], [3, -2.5]], kiri: [{at: [3, -12], cols: 1, rows: 3, turn: .1, drop: [1]}]},
      {d: [[-10, -1], [-11, -6], [-9, -10.5], [-5, -11.5], [-2, -9], [-1, -4], [-3, 0], [-7, 1]]},
      {d: [[-6, 5], [-5.5, 0], [-2, -2.5], [2, -1.5], [5, -3], [9, -1], [10.5, 3.5], [8, 7.5], [3, 9], [-2, 8.5]], kiri: [{at: [2.5, 3], cols: 3, rows: 2, turn: .25, drop: [2, 3]}]},
      {d: [[-12, 6], [-10.5, 3], [-7, 2.5], [-5, 5.5], [-6.5, 8.5], [-10, 9]]},
      {d: [[7, 8.5], [8.5, 6.5], [11.5, 6.5], [13, 9], [11, 11], [8, 10.5]]},
    ],
    on: 'the west near arm, at the stream\'s edge', why: 'the stone the water turns against, where the arm of the shore meets it'},
  // the near left bank of the pagoda's shore: the largest, written after the rockwork of the measured piece (plan §5.1): a notched head with a hole, two broad
  // lobes under it (one holed), a lower one with a piece of blue shell, a row of low ones at the foot, and a pair set apart at the right
  {id: 'pagoda-bank', x: 52, z: 177, scale: 1.5, body: 'olive',
    lobes: [
      {d: [[-5, -3], [-6, -9], [-3.5, -14], [-1, -17], [2, -18.5], [5, -16.5], [7, -18], [10, -15.5], [12, -11], [14.5, -7], [13, -2], [9, 1], [3, 1.5], [-2, 0]], hole: {at: [2.5, -12.5], r: [2.5, 2.3], turn: .2, fill: 'gold'}, kiri: [{at: [8, -7], cols: 2, rows: 3, turn: .35, drop: [0, 5]}]},
      {d: [[-20, 1], [-20.5, -4], [-18, -8], [-14, -9.5], [-10, -8.5], [-7, -9.5], [-3, -7], [-1, -3], [-2, 2], [-5, 5], [-11, 5.5], [-16, 4.5]], hole: {at: [-14, -4.5], r: [2.3, 1.8], turn: -.1, fill: 'gold'}, kiri: [{at: [-7, -3], cols: 3, rows: 2, turn: -.2, drop: [0]}]},
      {d: [[-4, 2], [-3, -3], [0, -5.5], [4, -6], [8, -5], [11, -5.5], [14, -2], [14.5, 3], [12, 7], [8, 10], [3, 9.5], [-1, 8], [-3.5, 6]], kiri: [{at: [6, 0], cols: 3, rows: 3, turn: .15, drop: [2, 4, 6]}]},
      {d: [[-22.5, 8], [-21, 3], [-17, .5], [-13, 1.5], [-10, .5], [-6, 2.5], [-4.5, 7], [-6, 11], [-10, 13.5], [-15, 12.5], [-20, 12]], hole: {at: [-11.5, 5.5], r: [2.1, 1.9], turn: .4, fill: 'aogai'}, kiri: [{at: [-17.5, 7], cols: 2, rows: 2, turn: .6, drop: [1]}]},
      {d: [[-5.5, 8], [-4, 4], [-1, 2], [3, 2.5], [6, 4], [7.5, 8], [6, 11.5], [2, 13], [-2, 12.5]], kiri: [{at: [1, 7.5], cols: 2, rows: 2, turn: -.1, drop: [2]}]},
      {d: [[-19, 15], [-17, 11.5], [-13, 10], [-9, 11], [-7, 14], [-8, 17], [-12, 18], [-16, 17.5]]},
      {d: [[-7.5, 13], [-6, 9.5], [-3.5, 8.5], [-1.5, 11], [-2, 14.5], [-4.5, 16], [-6.5, 15.5]]},
      {d: [[1, 14], [2.5, 11], [5.5, 10], [8.5, 11.5], [9.5, 14.5], [7.5, 17], [4, 17.5], [1.5, 16.5]]},
      {d: [[11, 12], [13, 9.5], [17, 8.5], [21, 10], [23, 13], [21, 15.5], [16, 16], [12.5, 15]], kiri: [{at: [17, 12.5], cols: 2, rows: 1, turn: .2}]},
      {mat: 'silver', d: [[33.5, 17], [35, 13.5], [39, 11.5], [44, 12.5], [48, 15.5], [48.5, 19], [44, 20.5], [38, 20.5]], kiri: [{at: [41, 16], cols: 2, rows: 1, turn: .3}]},
      {d: [[47.5, 20], [49.5, 17.5], [54, 17], [58, 19], [58.5, 21.5], [54, 22.5], [49.5, 22]]},
    ],
    on: 'the near left bank of the pagoda\'s shore, a way west of the pagoda', why: 'the pagoda stands on a rise of the bank; this is the stone it came out of'},
];

/** The clusters, for the measuring and checking scripts. */
const PIECES = {RANGE, SHORES};
export {PIECES};

export const minami = composition([
  // Layer 0: the range, the shores and the water.
  () => mountain('range', RANGE),
  () => tongues('shore', SHORES),
  () => stream('stream', ...STREAM),
  () => shell('shell', [[14, -44, 4.2, 2], [-22, 34, 5, 5], [6, 96, 4.4, 8], [-12, 168, 5.6, 3]]),
  // Grass on both banks: blue-gold blades, two tufts carrying a small silver flower. The blades stand 15 to 18 high (about 30 units
  // of leaf): shorter ones are no longer than a few flakes of the bright ground here and their tips are lost in it. A row of fine
  // lines, as on takamaki-e rockwork, was tried at the 2-unit floor (BLADE's w) and the whole tuft was lost the same way.
  () => grassTufts('stream-grass', [bankTuft(.43, -1, 18, 5), bankTuft(.58, -1, 15, 4, true), bankTuft(.78, -1, 17, 5), bankTuft(.5, 1, 17, 4), bankTuft(.68, 1, 15, 5, true)], {on: 'stream', seed: 4}),
  // A silver plum by the hall's west roof corner.
  () => silverPlum('plum', -222, 4, 1.4, {on: 'kondo'}),
  // Slot 1: mist and stones.
  () => suyari('mist-hall', -360, -18, -34, 17, 5),
  () => suyari('mist-sky', 196, 372, -186, 15, 9),
  () => suyari('mist-far', -372, -250, -118, 13, 14),
  ...rockSteps(ROCKS),
  // Slot 2: the hall, the pagoda and the trunks. These stand up from the lid.
  () => hall('kondo', -150, -72, 104, 44),
  () => pagoda('pagoda', 176, 128),
  () => pine('pine-a', -288, 172, 150, 26, 2),
  () => pine('pine-b', -134, 190, 104, -18, 7),
  () => pine('pine-c', 300, 150, 96, -14, 5),
  // Slot 3 holds the foliage pads (from pine). The bird's two perches ride on their pines but are painted in
  // slot 1, clear of the stones and the mist, so the pad under a sleeping bird stays whole.
  () => bird('uguisu', [[-259.61, 109.28, 1, 'pine-a', 10], [-157.26, 147.52, -1, 'pine-b', 10]]),
]);
