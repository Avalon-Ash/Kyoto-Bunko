// Borrowed scenery in three depths: the near hall looks across a broad pond to rocks and a distant ridge.
// The empty foreground below the hall lets the eye cross the water before climbing into the mountain.
// The ground (doha.js) is drawn piece by piece, every outline written here as control points:
//   Arashiyama   ONE body of four rounded heads at the upper right, behind the pond: the borrowed scenery itself. Its tallest head stands
//                over the pond's middle, clear of the pines, so that the view from the hall across the water ends in the peak.
//   Kameyama     two low pale heads at the far upper left, over the hall's west end.
//   the shores   a long bank in front of the hall, a crescent along the pond's north (the stones), a tongue under each pine and the
//                maple; a thin silver waterline laid over the north crescent.
import {KIND, pond, branchPine as pine, branchMaple as maple} from './vocab.js';
import {tongues} from './doha.js';
import {relief, reliefBird, reliefHill, reliefInlay, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

// Arashiyama, far to near. Why: the mountain is what the garden borrows; the farthest head is the paler, the tallest stands behind the pond.
const ARASHIYAMA = [
  // 1 (blue-gold, the farthest) behind the pond's west half: a full arc, its peak a little right of the middle
  {ridge: [[-60, -120], [-44, -152], [-18, -180], [20, -190], [62, -182], [100, -156], [126, -122]], depth: 78, tone: 'blue'},
  // 2 (gold) the tallest, over the pond's east half: climbs slowly from the left, falls steeply at the right
  {ridge: [[60, -124], [90, -160], [128, -192], [170, -214], [212, -218], [250, -196], [282, -144]], depth: 104},
  // 3 (gold) in front on the right, the last head of the range, its peak toward the right
  {ridge: [[222, -110], [240, -138], [262, -152], [286, -146], [306, -160], [334, -150], [352, -122]], depth: 74},
  // 4 (gold) a low head in front of the first two, over the pond's north bank
  {ridge: [[-10, -104], [12, -122], [40, -134], [66, -137], [90, -130], [108, -114], [118, -102]], depth: 52},
];
// Kameyama, at the far upper left: two low pale heads, the second in front and to the right of the first.
const KAMEYAMA = [
  {ridge: [[-372, -124], [-366, -152], [-350, -170], [-324, -176], [-290, -164], [-250, -146], [-214, -124]], depth: 54, tone: 'blue'},
  {ridge: [[-270, -114], [-246, -128], [-220, -140], [-190, -150], [-160, -162], [-134, -146], [-114, -116]], depth: 46},
];
/// The shores, far to near. Each outline is written round the piece as a few broad lobes (a big lobe 40-70 wide, a small one 15-25) with bays of different depths between.
// The pond's length: the shores that lie along it are drawn firm at the water and thin away from it (doha.js tongueFade).
const POND = [[80, 49], [143, 49], [210, 49]];
const SHORES = [
  // west, under the old pine behind the hall: a big lobe, a small one and a mid one along its back, two lobes below with a shallow bay
  {p: [[-348, -54], [-340, -76], [-322, -85], [-302, -88], [-290, -80], [-284, -88], [-274, -91], [-266, -82], [-260, -77], [-252, -86], [-238, -84], [-226, -72], [-222, -58],
    [-232, -46], [-246, -38], [-268, -34], [-290, -36], [-300, -42], [-306, -49], [-314, -44], [-324, -35], [-336, -38], [-347, -42]], tone: 'gold', seed: 51},
  // east, under the pine at the pond's back right: reaches round the pond's north-east corner; a big lobe and a small one on top, a mid and a small one below
  {p: [[214, -70], [224, -90], [244, -100], [266, -96], [276, -88], [284, -93], [292, -101], [304, -104], [313, -98], [320, -92], [328, -97], [343, -86], [352, -66], [354, -50], [346, -34],
    [336, -27], [320, -21], [302, -24], [290, -32], [284, -37], [278, -31], [268, -24], [260, -31], [254, -40], [246, -45], [232, -51], [220, -59]], toward: POND, tone: 'gold', seed: 52},
  // north: the crescent along the pond's back where the two stones lie, thick in the middle, its lower edge on the water: two big lobes above, two small ones, a long lower edge of lobes of every size
  {p: [[-8, 8], [-5, -16], [4, -34], [22, -52], [32, -74], [54, -84], [78, -82], [92, -72], [97, -69], [102, -78], [112, -90], [124, -88], [131, -80], [138, -90], [160, -100], [186, -98], [204, -88], [210, -78], [218, -84], [228, -86], [236, -76], [242, -68], [252, -62], [266, -46], [276, -30], [284, -12], [284, 4],
    [278, 2], [270, -16], [258, -30], [244, -32], [234, -44], [226, -50], [214, -58], [204, -58], [196, -66], [184, -62], [160, -58], [140, -60], [128, -62], [118, -68], [110, -62], [98, -54], [90, -58], [80, -50], [62, -40], [44, -36], [34, -40], [28, -33], [20, -24], [8, -14]], toward: POND, tone: 'gold', seed: 53},
  // the silver waterline on the north crescent, laid over the gold along its lower edge: a hand's breadth between the gold and the water
  {p: [[130, -67], [144, -65], [160, -62], [182, -66], [194, -70], [202, -63], [212, -62], [220, -59], [216, -69], [205, -74], [189, -77], [161, -71], [143, -73], [129, -74]], tone: 'silver', seed: 54},
  // the long bank in front of the hall: the veranda stands on it; five lobes along its back and six below, its right end reaching the pond's west tip
  {p: [[-338, 110], [-336, 104], [-328, 88], [-308, 80], [-286, 80], [-268, 88], [-260, 96], [-254, 86], [-244, 78], [-234, 84], [-228, 92], [-222, 90], [-214, 82], [-190, 74], [-160, 72], [-134, 78], [-118, 88], [-112, 92], [-104, 84], [-88, 76], [-72, 80], [-64, 88], [-58, 92], [-52, 80], [-36, 78], [-20, 84], [-8, 94], [-2, 108], [-4, 118],
    [-8, 124], [-18, 133], [-38, 137], [-56, 133], [-64, 126], [-70, 122], [-76, 126], [-86, 134], [-98, 130], [-104, 122], [-112, 128], [-134, 136], [-166, 138], [-188, 132], [-198, 126], [-204, 120], [-210, 126], [-218, 132], [-226, 126], [-232, 118], [-240, 124], [-262, 134], [-290, 134], [-310, 128], [-316, 120], [-322, 118], [-330, 126], [-340, 121]], tone: 'gold', seed: 55},
  // south, under the red maple: a round tongue in the near corner where the leaves fall; a big lobe, two small ones and a mid one on its back
  {p: [[198, 196], [202, 176], [224, 168], [250, 166], [266, 172], [272, 178], [280, 172], [292, 166], [304, 172], [310, 178], [316, 172], [334, 180], [344, 198],
    [342, 210], [334, 220], [314, 222], [296, 217], [288, 212], [280, 216], [270, 222], [248, 224], [230, 220], [222, 213], [214, 218], [204, 212]], toward: POND, tone: 'gold', seed: 56},
];
// Rocks (docs/plans/2026-11-16-doha.md §15.1, §18.1): the crag, the same upright sharp cluster as Fushimi and Nakagyo. A cluster is one large
// crag of three or four blocks (a ridge each: [dx, dz, height, radius]; a block listed later lies in front of the one before), one small crag
// beside it, fine grain lines, flat pebbles at the foot, and on a few of them a small group of cut-gold squares. Everything is relative to
// (x, z). on: what it stands against; why: the reason it is there.
export const ROCKS = [
  // 04-table-side.webp, trace-ukyo-dragon-stone.py: left shoulder, summit, lower ledge (far to near).
  {id: 'dragon-stone', x: 60, z: -55, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', mat: 'gold', stray: .35, fade: {x: [-28, -1], from: .6, to: 1}, d: [[-28.0, -3.5], [-25.7, -6.8], [-21.3, -8.3], [-17.2, -10.9], [-12.8, -16.2], [-9.2, -17.7], [-4.6, -17.4], [-1.0, -14.2], [-2.8, -3.8], [-8.2, 5.9], [-13.4, 8.6], [-18.0, 3.8], [-22.9, 2.7], [-25.4, 0.3]],
        rise: {ridge: [[-16, -9], [-10, -15], [-4, -12]], h: 1.13, fall: 105}, hole: {at: [-20.5, -5.3], r: [2.1, 1.5], fill: 'ring', core: {r: [1.16, 0.83]}}},
      {edge: 'crisp', stray: .12, kiri: [{at: [2, -15], size: [4, 2]}, {at: [17, -1], size: [4, 2]}], d: [[-18.0, 3.8], [-15.4, 1.2], [-12.6, -5.3], [-9.2, -11.2], [-6.2, -18.3], [-3.9, -21.9], [-1.3, -24.2], [0.8, -24.5], [3.1, -23.0], [5.4, -21.0], [7.7, -19.5], [8.7, -15.7], [11.6, -12.1], [14.9, -9.5], [16.2, -6.8], [14.6, -4.7], [16.2, 0.0], [20.5, 8.0], [24.7, 16.0], [28.0, 21.6], [25.2, 21.9], [17.2, 17.4], [9.8, 16.2], [1.5, 21.0], [-5.9, 22.2], [-13.6, 15.1], [-18.2, 9.2]],
        rise: {ridge: [[-4, -15], [2.5, -20], [6, -16], [10.5, -9.5]], h: 1.8, fall: 72}},
      {edge: 'crisp', stray: .1, d: [[-7.4, 16.5], [-5.4, 10.6], [-2.8, 5.6], [-0.5, 2.7], [1.3, 2.1], [4.1, 4.1], [9.0, 5.9], [12.1, 5.6], [15.2, 8.0], [20.5, 14.2], [23.6, 18.0], [19.5, 16.8], [14.4, 16.0], [10.3, 18.3], [6.7, 20.4], [8.5, 24.5], [3.9, 22.5], [-1.3, 20.7], [-2.1, 17.4], [0.0, 12.4], [-3.1, 18.0]],
        rise: {ridge: [[-1, 8], [4, 6], [12, 9]], h: 1.32, fall: 99}, paleRim: true},
      {edge: 'crisp', mat: 'silver', d: [[-11, 6], [-8, -3], [-3, -6], [0, -4], [5, -9], [9, -6], [13, 4], [9, 10], [6, 6], [3, 8], [-1, 4], [-6, 9]],
        kiri: [{at: [4, 0], cols: 2, rows: 2}], rise: {ridge: [[-8, 1], [-4, -3], [0, 0], [5, -6], [9, -2]], h: 1.58, fall: 76}},
    ],
    on: 'the west lobe of the north crescent, at the pond\'s back', why: 'the standing stone of the garden, the dragon gate the pond is laid out to face'},
  // 02-table-top.webp, trace-ukyo-shore-stone.py: rear shelf, east toe, front shelf (far to near).
  {id: 'shore-stone', x: 148, z: -48, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', stray: .12, d: [[-29.0, 1.8], [-27.4, -1.4], [-22.8, -5.6], [-19.4, -7.2], [-14.6, -8.2], [-11.2, -8.8], [-8.7, -9.8], [-4.3, -9.1], [-0.9, -6.6], [2.5, -5.6], [7.1, -4.3], [10.3, -1.8], [10.7, 0.5], [6.4, 2.7], [-0.2, 3.7], [-7.8, 5.0], [-12.8, 5.6], [-18.0, 7.8], [-19.0, 4.6], [-23.1, 4.0], [-26.9, 4.3]],
        rise: {ridge: [[-21, -4], [-11.5, -6.5], [-7, -6], [1, -3.5]], h: 1.55, fall: 107}},
      {edge: 'crisp', mat: 'silver', stray: .4, d: [[5.7, -4.0], [9.1, -6.6], [12.3, -8.2], [17.1, -8.8], [21.2, -8.2], [25.1, -5.9], [27.4, -4.3], [29.0, -1.4], [26.9, -0.5], [24.2, -1.8], [21.9, -1.4], [18.7, 1.4], [15.8, 1.1], [13.2, -0.8], [10.0, 1.4], [7.3, 0.2]],
        rise: {ridge: [[10, -5], [17, -7], [20, -6]], h: 1.18, fall: 74}, paleRim: true},
      {edge: 'crisp', mat: 'silver', stray: .35, kiri: [{at: [-8, 5], size: [10, 3]}], d: [[-18.5, 6.2], [-16.0, 3.0], [-12.1, 1.8], [-10.0, 0.2], [-7.3, -0.5], [-3.7, 0.5], [-1.1, 1.8], [2.1, 3.7], [0.9, 5.3], [-2.5, 5.3], [-4.8, 6.2], [-7.1, 7.8], [-10.0, 9.8], [-11.9, 8.8], [-11.2, 6.9], [-13.9, 7.5], [-16.7, 8.2]],
        rise: {ridge: [[-11, 4], [-7, 2], [-2, 4]], h: 1, fall: 82}, paleRim: true},
    ],
    on: 'the north crescent, at its lower edge beside the silver waterline', why: 'the stone at the water\'s edge: the shore keeps its line by it'},
];

/** The clusters, for the measuring and checking scripts. */
const PIECES = {ARASHIYAMA, KAMEYAMA, SHORES};
export {PIECES};

export const ukyo = composition([
  () => tongues('shore', SHORES),
  () => pond('sogen', 143, 49, 160, 115, 5),
  // The pieces whose form is a picture's (reliefs/ukyo.json), far to near: mountains and mist, then what stands.
  () => reliefHill('W_UKYO', 'kameyama', -234, -106),
  () => reliefHill('W_UKYO', 'arashiyama', 150, -92),
  () => reliefMist('W_UKYO', 'mist-ridge', -279, -178),
  () => reliefMist('W_UKYO', 'mist-pond', 130, -88),
  () => reliefMist('W_UKYO', 'mist-near', -250, 170),
  () => relief('W_UKYO', 'hojo', -164, 82, {kind: KIND.tier, layer: 2}),
  () => relief('W_UKYO', 'rock-dragon-stone', 67, -28, {kind: KIND.rock, layer: 1}),
  () => relief('W_UKYO', 'rock-shore-stone', 143, -34, {kind: KIND.rock, layer: 1}),
  () => reliefInlay('W_UKYO', 'near-leaves', 214, 224),
  () => relief('W_UKYO', 'west-pine', -299, -61),
  () => relief('W_UKYO', 'ridge-pine', 253, -67),
  () => relief('W_UKYO', 'near-maple', 291, 214),
  // The bird's two perches; preparePlate sets it on each tree's bare branch.
  () => reliefBird('W_UKYO', 'uguisu', [[-267, -100, 1, 'west-pine'], [258, 162, -1, 'near-maple']]),
]);
