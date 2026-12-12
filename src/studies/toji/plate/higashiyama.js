// 東山区・清水. One mass held in the air: the hall and its stage on a lattice over the drop, Otowa behind it,
// maples in the valley. The left third is the drop itself: empty ground, the far western range and a thread of water.
// The ground (doha.js) is drawn piece by piece, every outline written here as control points:
//   Otowa-yama   ONE body of four rounded heads behind the hall; the tallest just right of the hall; two lower heads flank the hall on its left. The
//                stage is thrust out of its flank. Its foot is dissolved by a band of mist. No rocks on it.
//   the west     three low, pale heads at the far upper left (Nishiyama): the city's far side, with Yasaka's pagoda on its crest.
//   the banks    a scalloped bank the lattice stands on, an arm of it following the Otowa water down to the left, an arm
//                on the right under the maple; a thin silver ribbon under the front of the stage bank.
// The mist across the lattice's middle is what makes it hang: the ground is behind it, far below.
import {stream, suyari, hall, bird, shell, kakezukuri, stampedMaple as maple, fallenLeaves, farPagoda} from './vocab.js';
import {mountain, tongues} from './doha.js';
import {rockSteps} from './rock-mesh.js';
import {composition} from './compose.js';

// Toyama maki-e: each head is one smooth arc, [x, z] from its left foot to its right: a main peak and a shoulder or two, never the
// same either side. Far to near. Why: the Otowa hill is what the stage is built against; its crest is the brightest line on the lid.
const OTOWA = [
  // 1 (blue-gold, the farthest, at the hall's left): a round head with its peak a little left of the middle, the roof's left slope below it
  {ridge: [[-112, -112], [-88, -150], [-54, -180], [-8, -192], [34, -182], [68, -156], [86, -124]], depth: 84, tone: 'blue'},
  // 2 (gold) the tallest, standing right of the hall: climbs slowly from behind the roof, drops steeply at the right
  {ridge: [[150, -112], [178, -164], [222, -204], [270, -222], [318, -208], [346, -178], [360, -148]], depth: 92},
  // 3 (gold) in front on the left: a broad shoulder at the drop's edge that falls away to the right toward the hall
  {ridge: [[-136, -94], [-118, -124], [-94, -148], [-58, -154], [-16, -138], [22, -116], [50, -96]], depth: 92},
  // 4 (gold) in front on the right: a small head with its peak toward the right, the last of the range
  {ridge: [[226, -96], [238, -112], [258, -132], [290, -150], [324, -156], [346, -138], [356, -116]], depth: 72},
  // 5 (gold) the flank the stage is thrust out of, the nearest: it rises from under the stage's left posts, passes behind the lattice and
  // climbs to the right of the hall. Why: without it the stage stands on open ground; with it the posts stand on a falling slope
  // and the deck hangs clear of it on the left (kake-zukuri).
  {ridge: [[-28, 80], [4, 62], [48, 36], [96, 8], [146, -22], [200, -56], [252, -90], [300, -112], [336, -108], [360, -86], [370, -62]], depth: 96},
];
// Nishiyama, at the far upper left: one pale head in the blue metal, a second behind it, a small gold one in front on the right.
const WEST = [
  {ridge: [[-360, -110], [-346, -146], [-322, -162], [-290, -158], [-256, -140], [-226, -118], [-204, -102]], depth: 62, tone: 'blue'},
  {ridge: [[-292, -96], [-278, -114], [-258, -128], [-228, -134], [-200, -126], [-182, -104]], depth: 52, tone: 'blue'},
  {ridge: [[-232, -90], [-214, -116], [-190, -126], [-166, -114], [-150, -92]], depth: 46},
];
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
// Rocks traced from the lacquer photographs, with the far planes continuing beneath the near ones.
export const ROCKS = [
  // left door, crest above the hinge; 03-cabinet-doors.webp pixels in trace-higashiyama-butai-foot.py.
  {id: 'butai-foot', x: -10, z: 150, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', mat: 'silver', stray: .45, kiri: [{at: [14, -8], size: [6, 3]}], d: [[-8.3, -7.0], [-5.4, -11.3], [-2.1, -13.0], [0.8, -14.3], [3.5, -17.1], [7.6, -18.6], [10.7, -19.1], [13.9, -17.6], [22.1, -7.0], [24.0, -2.7], [23.5, 0.9], [19.9, 6.7], [17.5, 12.0], [12.4, 8.7], [6.2, 4.2], [-2.5, -1.1], [-2.5, -5.4]], rise: {ridge: [[-2, -10], [5, -14], [12, -15]], h: 1.5, fall: 71}},
      {edge: 'crisp', mat: 'silver', stray: .35, fade: {x: [-24, 14.4], from: .6, to: 1}, d: [[-24.0, 0.6], [-20.6, -2.7], [-15.3, -5.7], [-10.5, -7.5], [-3.7, -8.7], [2.1, -9.2], [7.6, -10.8], [11.5, -12.5], [11.0, -8.5], [8.8, -5.7], [10.0, -2.2], [13.1, 0.9], [14.4, 4.9], [12.7, 7.5], [6.9, 8.0], [13.4, 7.5], [6.9, 9.5], [-3.3, 8.5], [-11.9, 8.2], [-20.1, 13.0], [-24.0, 15.1]], rise: {ridge: [[-13, -3], [-7, -5.5], [-2, -5], [8, -8.5]], h: 1.62, fall: 106}, paleRim: true},
      {edge: 'crisp', stray: .15, d: [[-24.0, 14.6], [-18.5, 9.2], [-12.4, 6.7], [-8.3, 4.7], [-3.3, 4.4], [3.7, 5.4], [10.3, 7.2], [15.8, 8.5], [19.4, 12.0], [22.3, 15.6], [24.0, 18.6], [22.3, 19.1], [14.8, 15.8], [8.6, 15.3], [1.6, 17.1], [-4.0, 18.1], [-10.0, 15.6], [-16.5, 14.3], [-24.0, 15.8]], rise: {ridge: [[-8, 9], [3, 7], [13, 10]], h: 1.18, fall: 82}, paleRim: true},
      {edge: 'crisp', mat: 'gold', d: [[-19, 10], [-17, 2], [-12, -4], [-8, -2], [-6, -5], [0, 0], [3, 6], [1, 11], [-7, 9], [-10, 12]],
        kiri: [{at: [-10, 4], cols: 2, rows: 2}], rise: {ridge: [[-16, 3], [-12, -1], [-9, 1], [-5, -2], [-1, 2]], h: 1.49, fall: 108}},
      {edge: 'crisp', mat: 'olive', d: [[3, 14], [4, 8], [8, 6], [10, 3], [14, 5], [18, 12], [13, 16], [10, 14], [6, 16]],
        rise: {ridge: [[6, 9], [10, 6], [13, 7], [16, 11]], h: 1.1, fall: 70}},
    ],
    on: 'the foot of the stage\'s lattice, at its left posts, on the front of the stage bank', why: 'the posts of the stage are set in stone: the rock at their foot is what the lattice stands on'},
  // dark pierced shelf below the cliff; 04-table-side.webp pixels in trace-higashiyama-east-bank.py.
  {id: 'east-bank', x: 262, z: 176, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', stray: .4, kiri: [{at: [2, -12], size: [6, 3]}], d: [[-16.1, 2.1], [-12.0, -3.4], [-5.4, -8.1], [-1.9, -15.4], [2.2, -21.8], [6.0, -23.5], [10.4, -21.8], [13.3, -17.1], [16.7, -6.0], [13.3, -0.9], [9.2, 0.0], [4.1, 2.6], [-3.5, 3.8], [-11.7, 6.4]], rise: {ridge: [[0, -13], [5, -20], [11, -16]], h: 1.48, fall: 78}, paleRim: true},
      {edge: 'crisp', mat: 'gold', stray: .5, kiri: [{at: [-18, 0], size: [6, 3]}], fade: {x: [-33.5, 27.5], from: 1, to: .4}, d: [[-30.3, 6.4], [-22.8, -0.4], [-15.8, -6.8], [-8.5, -11.9], [-3.5, -13.7], [0.6, -16.2], [4.7, -16.2], [9.2, -12.4], [13.6, -7.3], [19.3, -3.8], [23.1, -3.0], [25.9, 3.0], [23.1, 10.2], [27.5, 8.5], [23.7, 11.5], [2.8, 20.1], [-3.8, 19.2], [-10.1, 15.8], [-14.9, 19.2], [-19.3, 23.5], [-25.9, 21.8], [-33.5, 19.2]], rise: {ridge: [[-13.5, -5.5], [-7, -10], [2, -13], [10, -8]], h: 1.6, fall: 109}, paleRim: true, hole: {at: [-26.2, 9.8], r: [1.6, 1.7], fill: 'ring', core: {r: [0.88, 0.935]}}},
      {edge: 'crisp', mat: 'silver', stray: .35, fade: {x: [-14.2, 29.1], from: 1, to: .5}, d: [[-14.2, 13.7], [-10.4, 10.2], [-6.6, 4.3], [-1.3, -3.8], [3.5, -8.5], [7.3, -10.7], [11.1, -9.0], [14.9, -5.5], [21.5, -2.1], [28.1, 2.1], [29.1, 10.2], [23.1, 14.1], [16.4, 16.2], [11.1, 19.2], [6.3, 19.2], [0.0, 18.8], [0.0, 18.8], [-4.7, 17.1], [-9.8, 14.1]], rise: {ridge: [[2, -3], [7, -8], [13, -4]], h: 1.36, fall: 75}, paleRim: true},
      {edge: 'crisp', mat: 'gold', stray: .4, d: [[7.6, 19.2], [10.7, 14.5], [15.5, 12.8], [20.2, 11.5], [25.6, 8.1], [29.1, 7.7], [32.2, 9.4], [33.5, 12.4], [28.4, 14.5], [23.4, 15.4], [19.6, 18.8], [14.2, 21.3]], rise: {ridge: [[21, 13], [27, 10], [31, 11]], h: 0.88, fall: 103}, paleRim: true},
      {edge: 'crisp', mat: 'olive', d: [[-15, 7], [-12, 1], [-5, -3], [-1, 0], [3, -1], [10, 7], [12, 13], [7, 12], [3, 8], [-1, 11], [-6, 7], [-12, 9]],
        kiri: [{at: [-6, 3], cols: 2, rows: 2}], rise: {ridge: [[-12, 3], [-6, 0], [-2, 3], [3, 1], [8, 7]], h: 1.52, fall: 77}},
    ],
    on: 'the east bank, at the water side of the maple', why: 'the maple roots in the stone of its bank, and the bank ends in the stone'},
];

/** The clusters, for the measuring and checking scripts. */
const PIECES = {OTOWA, WEST, BANKS};
export {PIECES};

export const higashiyama = composition([
  // Layer 0: Otowa, the western range, the banks, and the water.
  () => mountain('otowa', OTOWA),
  () => mountain('nishiyama', WEST),
  () => tongues('bank', BANKS),
  () => stream('otowa-water', [[-80, 138], [-150, 156], [-222, 176], [-284, 204], [-330, 238]], [5, 8, 12, 17, 24]),
  () => shell('shell', [[-118, 146, 4, 2], [-196, 166, 4.8, 5], [-262, 192, 5.4, 8]]),
  // Yasaka's pagoda on the crest of the western range, very small and pale: its height is under a quarter of the hall's.
  () => farPagoda('yasaka-tower', -322, -161, 20, {on: 'nishiyama-blue'}),
  // Fallen leaves of cut gold and silver drift from the maples down the valley toward the water.
  () => fallenLeaves('momiji', -60, 192, 240, 34, 30, 7),
  // Slot 1: mist and stones. The mist across the lattice is the void under the stage; the others cut the feet of the two ranges.
  () => suyari('mist-under', -150, 290, 50, 17, 5),
  () => suyari('mist-west', -352, -176, -88, 11, 11),
  () => suyari('mist-hall', 210, 352, -70, 12, 8),
  ...rockSteps(ROCKS),
  // Slot 2: the stage. Lattice, deck, hall and roof are one solid standing on the lattice's foot.
  () => kakezukuri('butai', -40, 252, -8, 104, {posts: 8}),
  () => hall('hondo', 106, -44, 132, 60, {wallH: 33, bays: 9, group: 'butai', order: 2}),
  () => maple('maple-a', -134, 216, 96, 10, 2),
  () => maple('maple-b', 150, 218, 78, -8, 9),
  () => maple('maple-c', 316, 122, 72, -6, 4),
  () => bird('uguisu', [[-111.57, 167.13, 1, 'maple-a', 12], [335.44, 83.92, -1, 'maple-c', 12]]),
]);
