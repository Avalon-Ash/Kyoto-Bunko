// An axial ascent: stone treads lead through an open gate to the hall, held between two large maple crests.
// The lower outer corners are empty ground; the mist cuts across the ridge rather than across the stair.
import {hall, sanmon, stoneSteps, lantern, branchMaple as maple, fallenLeaves, bird, suyari, grassTufts} from './vocab.js';
import {mountain, tongues} from './doha.js';
import {rockSteps} from './rock-mesh.js';
import {composition} from './compose.js';

// The ground (doha.js) is drawn piece by piece, every outline written here as control points:
//   the mountain   one body of three rounded heads behind the hall: a pale blue-gold one at the far left under the mist, the tallest with its peak to the
//                  hall roof's left (the roof's left end lies against its flank), and a lower gold one on the right, its peak beyond the roof's right end.
//   the banks      a narrow bank along each side of the stair, wider at the foot and narrowing as it climbs (the two are not alike), and a small tongue
//                  under each maple, where the leaves lie. The ground before the gate is bare.
// Heads, far to near. Why: the temple stands under its hill; the roof and the mountain show each other, neither one hides the other.
const MOUNTAIN = [
  // 1 (blue-gold, the farthest) at the far left, in the mist: a full arc, its peak toward the right
  {ridge: [[-352, -112], [-342, -142], [-322, -164], [-290, -176], [-252, -170], [-216, -148], [-184, -112]], depth: 84, tone: 'blue'},
  // 2 (gold) the tallest: its peak left of the roof; climbs fast from the left, falls slowly to the hall's roof at the right
  {ridge: [[-252, -118], [-230, -162], [-190, -198], [-136, -218], [-84, -208], [-34, -178], [6, -132]], depth: 118},
  // 3 (gold) in front on the right: climbs slowly from behind the roof, peaks past the roof's right end and falls steeply
  {ridge: [[26, -106], [48, -136], [90, -160], [138, -176], [178, -184], [218, -160], [238, -114]], depth: 96},
];
// The banks, far to near. Each outline is written round the piece as a few broad lobes and small ones, with bays of different depths.
const BANKS = [
  // the west bank of the stair: begins at the top as a point and widens at the foot; three lobes along its outer edge, the grass on the stair's edge grows on it
  {p: [[-14, 48], [-28, 50], [-40, 60], [-46, 76], [-45, 92], [-42, 103], [-49, 109], [-57, 118], [-55, 128], [-52, 134], [-64, 141], [-76, 158], [-79, 176], [-86, 190], [-84, 199], [-92, 201], [-98, 208], [-90, 214],
    [-74, 214], [-62, 212], [-51, 203], [-42, 192], [-35, 180], [-29, 167], [-24, 154], [-20, 140], [-18, 126], [-17, 112], [-18, 98], [-20, 84], [-22, 70], [-22, 58]], tone: 'gold', seed: 77},
  // the east bank of the stair: shorter, begins at the top as a blunt end, then one big lobe and a small one; its lower end is broader than the west one's
  {p: [[66, 66], [72, 72], [84, 84], [96, 98], [104, 110], [101, 121], [112, 126], [126, 142], [131, 162], [124, 180], [120, 190], [127, 196], [133, 204], [124, 213],
    [104, 214], [92, 208], [90, 186], [84, 160], [74, 134], [62, 110], [54, 92], [54, 76], [58, 68]], tone: 'gold', seed: 72},
  // under the west maple: its trunk stands on a round tongue with a small lobe in front, where the leaves gather
  {p: [[-304, 112], [-298, 98], [-280, 92], [-258, 96], [-240, 90], [-222, 98], [-206, 110], [-208, 126], [-222, 134], [-232, 142], [-248, 138], [-266, 144], [-286, 138], [-300, 128]], tone: 'gold', seed: 73},
  // under the east maple: a lower, longer tongue that runs back toward the stair's east bank
  {p: [[222, 104], [232, 90], [252, 84], [274, 88], [296, 80], [316, 90], [326, 104], [322, 118], [308, 128], [292, 126], [284, 134], [266, 124], [248, 130], [232, 124]], tone: 'gold', seed: 74},
];
// Rocks traced from the lacquer photographs, with the far planes continuing beneath the near ones.
export const ROCKS = [
  // left shore, pale double curl; 04-table-side.webp pixels in trace-yamashina-west-stone.py.
  {id: 'west-stone', x: -231, z: 185, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', mat: 'gold', stray: .5, kiri: [{at: [6, -10], size: [6, 4]}], d: [[-7.3, -5.7], [-3.3, -11.6], [-1.1, -18.0], [2.6, -22.9], [8.0, -25.4], [15.0, -24.4], [17.9, -20.4], [19.0, -14.5], [19.0, -7.1], [15.3, 0.7], [10.6, 8.6], [6.2, 13.0], [-2.9, 9.6], [-7.3, 5.2], [-7.3, -3.7]], rise: {ridge: [[0.5, -15], [7, -22], [12, -19], [16, -18]], h: 1.68, fall: 105}, paleRim: true},
      {edge: 'crisp', mat: 'gold', stray: .4, fade: {x: [2.9, 28.8], from: .6, to: 1}, d: [[2.9, 4.2], [8.0, -2.2], [15.0, -7.1], [17.9, -12.6], [21.2, -15.5], [25.9, -15.0], [28.8, -11.1], [26.3, -5.2], [22.2, 1.7], [27.0, -1.2], [25.2, 6.2], [20.8, 13.5], [16.4, 19.4], [9.5, 21.9]], rise: {ridge: [[15, -4.5], [23, -11], [26, -10]], h: 1.47, fall: 79}},
      {edge: 'crisp', stray: .35, fade: {x: [-31, 8], from: 1, to: .45}, d: [[-31.0, 11.6], [-27.7, 7.1], [-22.2, 4.7], [-16.0, 0.2], [-10.6, -0.7], [-5.1, 1.7], [-1.5, 4.7], [3.6, 6.6], [8.0, 10.6], [6.2, 13.5], [-1.5, 12.6], [-8.8, 12.1], [-15.7, 14.0], [-19.7, 17.5], [-25.5, 15.0], [-29.2, 14.5]], rise: {ridge: [[-14, 2], [-10, 1.5], [-6, 4]], h: 1.08, fall: 110}, paleRim: true},
      {edge: 'crisp', stray: .12, d: [[7.3, 19.0], [10.2, 12.1], [15.7, 6.6], [21.9, 2.2], [27.0, 2.2], [26.3, 6.2], [21.2, 11.6], [15.7, 15.5], [20.1, 15.0], [27.0, 16.5], [31.0, 20.4], [27.4, 23.4], [21.5, 22.9], [16.8, 25.4], [10.6, 24.9]], rise: {ridge: [[16, 9], [22, 8], [25, 5]], h: 0.96, fall: 74}, paleRim: true},
      {edge: 'crisp', mat: 'silver', d: [[-5, 13], [-2, 4], [3, 1], [9, 2], [12, 7], [17, 10], [15, 16], [10, 14], [7, 17], [2, 13]],
        kiri: [{at: [5, 8], cols: 2, rows: 2}], rise: {ridge: [[-2, 7], [4, 4], [8, 5], [13, 10]], h: 1.26, fall: 79}},
    ],
    on: 'the ground below the west maple, at the lower end of its fallen leaves', why: 'the stone the leaves are swept to; the maple\'s leaves lie against it'},
  // water to the right of the central rock; 02-table-top.webp pixels in trace-yamashina-east-stone.py.
  {id: 'east-stone', x: 272, z: 178, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', mat: 'silver', stray: .45, kiri: [{at: [-10, -3], size: [4, 2]}], fade: {x: [-28.5, 28.5], from: 1, to: .6}, d: [[-28.5, 2.7], [-24.2, -1.3], [-19.5, -2.7], [-15.5, -6.4], [-10.3, -8.6], [-4.9, -9.7], [1.4, -11.5], [5.7, -12.6], [10.3, -11.5], [14.9, -9.0], [18.7, -6.0], [23.9, -3.8], [27.1, -1.3], [27.1, -1.3], [28.5, 2.4], [25.5, 3.8], [18.2, 3.8], [9.5, 3.5], [4.1, 6.0], [-0.8, 7.1], [-8.7, 6.8], [-16.3, 6.0], [-23.6, 6.0], [-28.5, 5.3]], rise: {ridge: [[-8, -6], [4, -10], [10, -8], [14, -7]], h: 1.45, fall: 76}, paleRim: true},
      {edge: 'crisp', mat: 'gold', stray: .45, kiri: [{at: [-12, 5], size: [8, 3]}], d: [[-28.5, 4.9], [-25.8, 2.4], [-20.6, 0.9], [-16.8, -0.5], [-11.9, -1.3], [-7.9, -1.3], [-4.6, 1.3], [0.8, 1.6], [4.3, 2.4], [8.4, 2.0], [10.6, 3.8], [9.8, 5.7], [3.5, 5.7], [9.5, 6.0], [2.4, 7.5], [1.8, 7.8], [1.5, 9.7], [0.5, 9.6], [-0.8, 9.3], [-8.1, 9.7], [-14.7, 10.1], [-19.3, 11.2], [-24.2, 10.8], [-26.3, 9.3]], rise: {ridge: [[-18, 3], [-10, 1], [-4, 3], [5, 4]], h: 1.07, fall: 107}, paleRim: true},
      {edge: 'crisp', stray: .35, d: [[-19.5, 10.1], [-16.3, 6.8], [-11.4, 4.6], [-7.1, 4.2], [-3.3, 4.6], [-0.3, 7.1], [2.2, 9.7], [-0.3, 10.4], [-3.8, 9.0], [-7.3, 9.0], [-10.0, 11.2], [-15.2, 12.6], [-18.7, 12.3]], rise: {ridge: [[-10, 7], [-7, 5.5], [-4, 7]], h: 0.8, fall: 84}, paleRim: true},
    ],
    on: 'the ground below the east maple, at the lower end of its fallen leaves', why: 'the pair to the west stone: the two stones stand at the foot of the two maples'},
];

/** The clusters, for the measuring and checking scripts. */
const PIECES = {MOUNTAIN, BANKS};
export {PIECES};

export const yamashina = composition([
  // Layer 0: the mountain, the banks beside the stair, and the stair.
  () => mountain('mountain', MOUNTAIN),
  () => tongues('bank', BANKS),
  () => stoneSteps('climb', 20, 42, 211, 36, 73, 12),
  // Gold grass where the slope meets the stair's two edges: the steps come up out of the earth.
  () => grassTufts('climb-grass-west', [[-30, 90, 10, 4], [-45, 150, 10, 4], [-56, 200, 10, 4]], {on: 'climb', seed: 4}),
  () => grassTufts('climb-grass-east', [[70, 90, 10, 4], [85, 150, 10, 4], [96, 200, 10, 4]], {on: 'climb', seed: 5}),
  () => fallenLeaves('west-leaves', -236, 150, 92, 52, 16, 3),
  () => fallenLeaves('east-leaves', 252, 132, 84, 50, 14, 8),
  () => suyari('mist-west', -340, -163, -169, 13, 4),
  () => suyari('mist-east', 167, 339, -117, 12, 9),
  () => hall('honden', 20, -122, 112, 43, {wallH: 31}),
  () => sanmon('sanmon', 20, 40, 73),
  () => lantern('west-lantern', -114, 151, .9),
  () => lantern('east-lantern', 154, 151, .9),
  () => maple('west-maple', -252, 113, 135, 10, 2),
  () => maple('east-maple', 274, 89, 111, -8, 9),
  ...rockSteps(ROCKS),
  () => bird('uguisu', [[-220.07, 46.60, 1, 'west-maple', 12], [302.47, 33.39, -1, 'east-maple', 12]]),
]);
