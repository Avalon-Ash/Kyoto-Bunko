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
// far to near: a later lobe lies over the ones before it. Tall lobes behind, low ones at the foot, every outline with its own
// shoulders and notches; cut gold in one uneven group on each broad lobe; a hole or two with a rim. lean is the way a lobe
// thickens toward its roll where that is not straight up the picture. Everything is relative to (x, z); -z is up the picture.
// on: what it stands against; why: the reason it is there.
export const ROCKS = [
  // the first east tongue: a tall head with a notch between two tops, a shoulder at its right falling to the right, a broad low lobe
  // with a gold-floored hole at its left, a front lobe over the head's foot and two at the foot; a small pair stands off to the right
  {id: 'stream-east', x: 56, z: 64, scale: 1.4, body: 'olive',
    lobes: [
      {d: [[-5, -1], [-6.5, -5], [-6, -9.5], [-4, -13], [-1.5, -15.5], [.5, -14], [2, -16.8], [4.5, -17.5], [6.5, -15.5], [8.5, -12], [9.5, -8.5], [9, -4.5], [6.5, -2.5], [2.5, -1.5], [-1, -.5]],
        kiri: [{at: [2.6, -8.4], cols: 2, rows: 3, turn: .2, drop: [1, 4]}]},
      {d: [[6, -4], [7.5, -9.9], [10.5, -13.3], [13, -11.6], [14.5, -14.1], [17, -9.9], [17.5, -4], [16, -.5], [12, 1.5], [8.5, 1]], lean: [.4, -1]},
      {d: [[-16, 1.5], [-15.5, -3.7], [-13, -7.9], [-10, -8.7], [-8, -6.2], [-6.5, -10.4], [-4, -8.7], [-2, -3.7], [-1.5, 1.5], [-3.5, 5], [-7, 6.5], [-10, 5.5], [-13, 6.5], [-15.5, 5]],
        hole: {at: [-10.5, -1], r: [2.2, 1.8], turn: .3, fill: 'gold'}, kiri: [{at: [-6.1, 1.6], cols: 2, rows: 2, turn: .5, drop: [3]}]},
      {d: [[-4.5, 4.5], [-1.5, -.4], [1.5, -2.9], [5, -2.1], [7, -4.6], [10, -2.1], [11, 3.5], [9.5, 7], [6, 8.5], [3, 7.5], [0, 8.8], [-4, 7.5]],
        kiri: [{at: [4, 3.2], cols: 3, rows: 2, turn: .1, drop: [0, 5]}]},
      {d: [[-13, 8.5], [-11.5, 3.9], [-8.5, 3], [-6.5, 5.5], [-4.5, 4.7], [-2.5, 8], [-3.5, 10.5], [-6.5, 11.5], [-10, 11.2], [-12.5, 10.6]]},
      {d: [[7, 8], [9, 4.3], [12.5, 2.6], [15.5, 4.3], [17.5, 7.5], [16.5, 10], [13, 10.8], [10, 10.2]], lean: [.3, -1]},
      {mat: 'silver', d: [[22.5, 7], [23.5, 3.5], [26, 2], [28.5, 2.8], [30.5, 2], [32, 4.5], [31, 8], [28, 9.5], [24.5, 9.2]], kiri: [{at: [27, 5.5], cols: 1, rows: 1, turn: .4}]},
      {d: [[30, 9.5], [31.5, 6.4], [34.5, 5.9], [36, 8.9], [35, 11], [32, 11.4]], lean: [.3, -1]},
    ],
    on: 'the first east tongue, on the water side of the stream', why: 'a stone the bank keeps for the water: the stream is held on this side by it'},
  // the west near arm along the stream: tall and narrow, a head with two tops and a notch, a shoulder at its left falling to the left,
  // a broad lobe before them and two small ones at its foot
  {id: 'stream-west', x: -44, z: 116, scale: 1.4, body: 'gold',
    lobes: [
      {d: [[-1.5, -4], [-3.5, -9], [-3, -14], [-1, -18.5], [1.5, -21], [3, -19.5], [4.5, -21.5], [7, -20], [8.5, -16], [8, -12], [9, -8], [7, -4], [3.5, -2.5]],
        kiri: [{at: [3, -12.5], cols: 1, rows: 3, turn: .1, drop: [1]}]},
      {d: [[-10.5, -1], [-11.5, -5], [-10, -11], [-7.5, -14.4], [-5.5, -12.7], [-3.5, -15.2], [-1.5, -10.2], [-1, -4], [-3, -.5], [-7, .8]], lean: [-.4, -1]},
      {d: [[-7, 4.5], [-8, .5], [-3, -5.6], [.5, -4.8], [3, -7.3], [6.5, -5.6], [9.5, -2.3], [10.5, 3], [9, 6.5], [5, 8.5], [1.5, 7.5], [-2, 9], [-5.5, 8]],
        kiri: [{at: [2, 2.5], cols: 3, rows: 2, turn: .25, drop: [2, 3]}]},
      {d: [[-12, 6.5], [-11, 1.8], [-8.5, .1], [-6, 2.6], [-4.5, 6.5], [-5.5, 9.5], [-8.5, 10.5], [-11, 9.5]], lean: [-.3, -1]},
      {d: [[6.5, 7.5], [8.5, 4.3], [11, 3.8], [13, 5.9], [12.5, 8.8], [10, 10], [7.5, 9.6]]},
    ],
    on: 'the west near arm, at the stream\'s edge', why: 'the stone the water turns against, where the arm of the shore meets it'},
  // the near left bank of the pagoda's shore: the largest, drawn from the measured piece (rock-front.jpg, plan §5.1 M1-M4): a notched
  // head with a hole; a broad lobe at its left with a hole and one at its right; a low lobe with a piece of blue shell under the left,
  // one over the middle, four at the foot; and a pair set apart at the right
  {id: 'pagoda-bank', x: 52, z: 177, scale: 1.5, body: 'olive',
    lobes: [
      {d: [[-4.6, -9.5], [-4.4, -13.4], [-3.2, -16.4], [-2.5, -18.9], [-1.1, -21.8], [1.1, -23.1], [3.2, -23.9], [5.2, -22.7], [6.9, -23.5], [9, -22.3], [10.5, -19.7], [11.8, -17.6], [13, -15.1], [14.3, -13.4], [15.3, -11.3], [13.9, -9.2], [9.5, -8], [4.2, -7.6], [-.4, -7.8]],
        hole: {at: [2.5, -17.4], r: [2.4, 2.2], turn: .2, fill: 'gold'}, kiri: [{at: [7, -18.4], cols: 3, rows: 1, turn: .35}]},
      {d: [[-19.7, -8.5], [-17.9, -14], [-14.7, -16.1], [-10.9, -17.5], [-7.4, -18.3], [-4.2, -17.1], [-2.1, -14], [-1.1, -9.1], [-2.1, -5], [-3.6, -1.6], [-7.1, -.8], [-11.3, -.4], [-15.1, .4], [-18.1, .8], [-20.2, -2.1], [-20.6, -5]],
        lean: [-.3, -1], hole: {at: [-14.3, -8.4], r: [2.3, 1.7], turn: -.1, fill: 'gold'}, kiri: [{at: [-7.6, -7.4], cols: 3, rows: 2, turn: -.2, drop: [0]}]},
      {d: [[-1.5, -8.5], [.6, -13.3], [3.2, -15.1], [5.9, -14.1], [8.4, -15.5], [11.6, -13.3], [13.7, -10.3], [14.7, -6.3], [15.8, -2.1], [15.1, .4], [16.4, 2.3], [16.8, 4.6], [14.3, 6.1], [9.5, 4.6], [4.2, 3.4], [-1, 2.2], [-4.4, -1.6], [-3.4, -4.6]],
        lean: [.3, -1], kiri: [{at: [9.2, -4.1], cols: 3, rows: 2, turn: .15, drop: [3]}]},
      {d: [[-23.1, 3.4], [-22.1, .1], [-18.9, -1.7], [-15.8, -2.4], [-13.7, -4.9], [-11.8, -6.5], [-10.5, -4.2], [-9.2, -3.9], [-7.4, -4.2], [-4.4, -1.2], [-4.2, 3.2], [-5, 6.3], [-6.7, 8.4], [-10.5, 9.2], [-14.7, 8.4], [-18.9, 9.2], [-21.8, 7.6]],
        hole: {at: [-11.6, 1.6], r: [2.6, 2.3], turn: .4, fill: 'aogai'}, kiri: [{at: [-18, 3.7], cols: 2, rows: 2, turn: .6, drop: [1]}]},
      {d: [[-5, 5.5], [-5.8, .4], [-2.1, -1.9], [1.1, -3.2], [4.2, -4.3], [7.4, -2.5], [10.5, -.5], [13, 2.9], [13.7, 5.9], [11.6, 7.6], [7.4, 8], [3.2, 6.7], [-1.1, 7.6], [-3.6, 7.6]]},
      {d: [[-19.3, 10.5], [-18.3, 6.6], [-15.8, 4.4], [-12.6, 5.9], [-9.6, 7.8], [-7.4, 10.1], [-6.3, 12.2], [-7.4, 13.9], [-10.5, 14.3], [-13.7, 13.2], [-16.8, 13.7], [-18.9, 12.6]], lean: [-.2, -1]},
      {d: [[-8.6, 9.4], [-5.9, 5.4], [-3.6, 4.4], [-1.1, 6.3], [0, 10.1], [-.8, 12.6], [-3.2, 13.4], [-5.7, 12.6]]},
      {d: [[1.3, 10.9], [3.2, 7.1], [6.3, 6.1], [9.5, 8.1], [10.9, 11.8], [9.5, 13.9], [5.9, 14.3], [2.7, 13.2]]},
      {d: [[11.3, 7.2], [13.7, 4.3], [16.8, 2.8], [21, 5], [24.2, 6], [24.8, 9.5], [23.1, 11.6], [18.9, 12.2], [14.7, 11.8], [12.2, 10.1]], lean: [.5, -1], kiri: [{at: [18.6, 8.8], cols: 2, rows: 1, turn: .2}]},
      {mat: 'silver', d: [[31, 15], [32.5, 12], [36, 10.5], [40, 11], [43.5, 12.8], [45, 15.5], [43, 18], [39, 18.6], [35, 18.4], [32.5, 17.4]], lean: [.3, -1], kiri: [{at: [38.5, 14.6], cols: 2, rows: 1, turn: .3}]},
      {d: [[41, 18.6], [43.5, 15.6], [46, 15.4], [49, 14.9], [51.5, 17.3], [51, 19.6], [48, 20.4], [45, 20]]},
    ],
    on: 'the near left bank of the pagoda\'s shore, a way west of the pagoda', why: 'the pagoda stands on a rise of the bank; this is the stone it came out of'},
];

// Grass at the rocks' feet (plan §5.2 草; §8 item 3, the user 2026-12-09: the fine-line grass could not be seen, so the broad
// blade of the banks, only placed): short tufts on the dark ground just in front of each cluster's foot, their blades reaching up
// to it (a scene may not lie on a solid: each root is the nearest place where its tips stop at the rock's outline). [x, z, height, blades, lean].
/** @type {Record<string, Array<[number, number, number, number, number]>>} */
const ROCK_GRASS = {
  'stream-east': [[44, 91, 6, 4, -.2], [61, 85, 5, 3, .1], [73, 90, 6, 4, .3]],
  'stream-west': [[-51, 142, 6, 4, -.3], [-37, 138, 5, 3, .2]],
  'pagoda-bank': [[39, 209, 6, 4, -.2], [57, 209, 5, 3, 0], [73, 206, 6, 4, .3]],
};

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
  ...Object.entries(ROCK_GRASS).map(([rock, spots], i) => () => grassTufts(`grass-at-${rock}`, spots, {on: `rock-${rock}`, seed: 11 + i})),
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
