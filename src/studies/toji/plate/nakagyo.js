// Six modest roofs descend in a goose-flight staircase, each with its own clear interval; there is no keep.
// The cusped gate anchors the open left court, while the masonry and moat underline the entire procession.
// The ground is suhama (doha.js): tongues of gold and silver, laid one beside and over another, each hall on its own. Every
// outline is written here, point by point, round the piece (x, z from its centre `at`). Four clusters: the staircase of halls,
// the forecourt of the gate, the east pine, the west pine. A few rocks, each against something: see ROCKS.
import {KIND, karamon, branchPine as pine} from './vocab.js';
import {tongues} from './doha.js';
import {relief, reliefBird, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

// The ground is one shore (岸) along the moat and the stone wall, laid as a gold bank over a thin silver ribbon over a front gold
// bank, with a long gold arm up the east side to the pine. Their outlines are the scalloped waves of a Shioyama-style suhama: a
// run of round lobes with sharp coves between. The halls rise out of mist (suyari), not out of pieces of ground.
// Listed far to near; kiri: [from, to], a string of cut gold along the outline between those fractions of its length.
const SHORE = [
  // silver: a thin ribbon sandwiched between the two gold banks; only a hand's breadth of it shows
  {p: [[-358,172],[-300,170],[-240,173],[-170,171],[-90,173],[0,171],[90,172],[180,171],[260,173],[330,171],[358,174],[358,198],[300,201],[220,199],[130,201],[40,199],[-50,201],[-140,199],[-230,201],[-310,199],[-358,198]], tone: 'silver', seed: 51},
  // the long gold bank: its upper edge scalloped, a lobe at the left that rises to the west pine, its lower edge in gentler waves
  {p: [[-352,180],[-338,184],[-320,187],[-302,185],[-288,180],[-269,187],[-244,189],[-219,186],[-200,180],[-185,183],[-165,186],[-145,185],[-130,180],[-109,185],[-82,188],[-55,185],[-34,180],[-18,186],[2,187],[22,184],[38,180],[56,185],[80,189],[104,187],[122,180],[137,184],[155,186],[173,184],[188,180],[205,186],[227,188],[249,185],[266,181],[284,184],[310,187],[334,185],[352,181],[358,168],[352,152],[334,158],[322,166],[309,159],[292,154],[275,154],[262,163],[247,153],[227,148],[207,152],[192,159],[179,151],[163,146],[147,148],[134,156],[116,144],[94,139],[72,144],[54,151],[39,142],[21,136],[3,137],[-12,147],[-23,139],[-36,135],[-49,138],[-60,145],[-76,132],[-97,127],[-118,133],[-134,140],[-148,132],[-165,126],[-182,127],[-196,137],[-208,125],[-223,121],[-238,126],[-250,134],[-258,112],[-266,92],[-280,68],[-304,52],[-330,56],[-348,76],[-356,110],[-357,150]], tone: 'gold', seed: 52, kiri: [.52, .62]},
  // the front gold bank at the water: low waves, its lower edge under the stone wall
  {p: [[-352,197],[-339,194],[-323,192],[-307,193],[-294,197],[-278,192],[-257,191],[-236,193],[-220,197],[-206,194],[-189,192],[-172,193],[-158,197],[-139,193],[-115,191],[-91,193],[-72,197],[-57,193],[-39,192],[-21,194],[-6,197],[9,194],[29,191],[49,192],[64,197],[77,193],[94,192],[111,193],[124,197],[140,192],[160,191],[180,193],[196,197],[207,194],[222,192],[237,193],[248,196],[262,192],[284,193],[300,197],[322,192],[340,193],[352,196],[353,204],[200,205],[0,204],[-200,205],[-353,204]], tone: 'gold', seed: 53},
  // the east arm: a long gold bank up the right side to the foot of the east pine, its left edge scalloped
  {p: [[356,170],[358,120],[357,60],[354,10],[346,-30],[334,-62],[322,-90],[302,-108],[276,-114],[252,-108],[238,-92],[234,-72],[238,-62],[246,-44],[252,-22],[250,0],[242,18],[236,30],[240,42],[250,58],[256,80],[254,100],[246,114],[242,120],[248,132],[262,146],[270,160],[274,172],[300,176],[330,176]], tone: 'gold', seed: 54, kiri: [.34, .5]},
];

// Rocks (docs/plans/2026-11-16-doha.md §15.1): each against something it belongs to, on the shore. A cluster is one large crag of
// three or four blocks (a ridge each: [dx, dz, height, radius]; a block listed later lies in front of the one before), one small
// crag beside it, fine grain lines, flat pebbles at the foot, and on a few of them a small group of cut-gold squares. Everything is
// relative to (x, z). on: what it stands against; why: the reason it is there.
export const ROCKS = [
  // 01-lids-pair.webp, trace-nakagyo-east-pine.py: upper crown, standing shoulder, low shelf (far to near).
  {id: 'east-pine', x: 257, z: -66, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', stray: .1, d: [[-10.5, 6.3], [-7.0, -2.0], [-2.2, -7.5], [4.0, -7.5], [4.6, -14.2], [5.7, -18.6], [9.8, -21.3], [14.3, -24.1], [16.7, -23.3], [20.1, -19.8], [25.9, -18.2], [27.3, -13.4], [28.0, -8.3], [26.6, -4.7], [23.2, -2.8], [22.5, 0.0], [16.7, 5.9], [16.0, 9.1], [18.4, 13.0], [21.5, 17.0], [19.1, 21.7], [11.2, 24.1], [4.6, 21.3], [-2.9, 16.2], [-9.1, 13.0]],
        rise: {ridge: [[7, -11], [15, -19], [22, -16], [25, -11]], h: 1.63, fall: 72}},
      {edge: 'crisp', mat: 'silver', stray: .2, kiri: [{at: [-15, 8], size: [6, 3]}], d: [[-22.8, 4.7], [-18.4, -1.6], [-13.6, -3.6], [-9.8, -5.9], [-7.7, -10.3], [-5.7, -12.2], [-2.6, -11.9], [0.5, -9.5], [3.3, -6.3], [5.3, -0.4], [4.0, 5.9], [2.2, 12.2], [1.2, 17.8], [-3.3, 19.8], [-9.4, 16.6], [-13.9, 12.6], [-18.0, 10.7], [-23.5, 11.9]],
        rise: {ridge: [[-12, -2], [-6, -9], [2, -4]], h: 1.43, fall: 108}, hole: {at: [-3.3, -1.6], r: [2.7, 4.0], fill: 'ring', core: {r: [1.49, 2.2]}}},
      {edge: 'crisp', mat: 'gold', stray: .4, d: [[-28.0, 18.2], [-26.3, 11.5], [-23.5, 8.3], [-18.4, 6.7], [-14.3, 6.3], [-9.8, 7.9], [-5.3, 11.5], [-3.3, 15.0], [-2.2, 18.6], [-3.6, 21.7], [-8.4, 19.4], [-12.5, 17.0], [-17.0, 16.2], [-19.1, 19.0], [-22.8, 20.1], [-25.2, 19.4]],
        rise: {ridge: [[-21, 10], [-15, 8], [-11, 10]], h: 1.04, fall: 80}, paleRim: true},
      {edge: 'crisp', mat: 'gold', d: [[-7, 15], [-3, 9], [3, 5], [6, -1], [12, -2], [18, 6], [16, 12], [10, 17], [4, 15], [0, 18]],
        kiri: [{at: [9, 7], cols: 2, rows: 2}], rise: {ridge: [[-3, 11], [4, 7], [8, 1], [12, 2], [15, 6]], h: 1.54, fall: 105}},
    ],
    on: 'the roots of the east pine, on the east arm of the shore', why: 'the pine grips a stone; the stone is what holds its foot'},
  // 02-table-top.webp, trace-nakagyo-west-pine.py: summit, middle slope, left shoulder, lower fold (far to near).
  {id: 'west-pine', x: -279, z: 74, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', mat: 'silver', stray: .3, fade: {x: [-13.4, 14.3], from: .6, to: 1}, d: [[-12.5, -22.4], [-11.0, -25.1], [-7.7, -26.3], [-4.2, -29.8], [-1.2, -30.2], [1.2, -28.6], [3.6, -28.6], [5.1, -26.3], [5.4, -23.2], [8.0, -20.5], [12.2, -17.0], [13.1, -14.7], [14.3, -10.1], [12.8, -7.4], [11.6, -3.9], [11.6, -1.5], [9.8, -0.8], [7.7, -2.3], [3.9, -9.7], [0.3, -13.5], [-3.0, -14.3], [-6.0, -10.1], [-8.9, -5.4], [-9.2, 1.2], [-10.1, 0.8], [-10.1, -9.7], [-11.6, -11.6], [-13.4, -12.0], [-10.7, -19.3]],
        rise: {ridge: [[-9, -21], [-2, -27], [3.5, -22]], h: 1.57, fall: 79}},
      {edge: 'crisp', mat: 'gold', stray: .4, kiri: [{at: [2, 0], size: [8, 3]}], d: [[-9.8, 1.2], [-9.8, -5.8], [-6.8, -10.4], [-3.3, -13.9], [-1.5, -15.9], [1.5, -15.5], [4.2, -12.8], [6.0, -10.1], [6.8, -6.2], [9.5, -1.9], [13.4, 0.4], [17.3, 3.5], [19.9, 5.4], [21.7, 5.0], [22.0, 9.7], [19.3, 11.6], [18.8, 17.4], [14.9, 15.1], [11.6, 10.4], [7.4, 8.9], [2.4, 6.6], [-1.5, 5.0], [-6.0, 7.7], [-9.8, 8.1]],
        rise: {ridge: [[-6, -8], [1, -12], [4.5, -7.5]], h: 1.43, fall: 105}, paleRim: true, hole: {at: [19.3, 8.5], r: [1.2, 1.5], fill: 'ring', core: {r: [0.66, 0.83]}}},
      {edge: 'crisp', stray: .12, d: [[-21.7, 9.7], [-20.8, 7.4], [-18.5, 6.6], [-16.1, 5.0], [-14.0, 3.5], [-11.6, 2.7], [-10.1, 1.9], [-8.6, 1.9], [-8.0, 3.5], [-8.3, 6.6], [-9.8, 9.3], [-7.4, 11.2], [-5.1, 13.5], [-3.9, 14.3], [-5.1, 22.1], [-9.2, 24.4], [-11.9, 24.8], [-14.0, 23.2], [-15.8, 18.6], [-17.3, 14.3], [-18.2, 13.9], [-20.5, 13.9], [-21.7, 12.8]],
        rise: {ridge: [[-19, 8.5], [-13, 5], [-9.5, 6]], h: 0.95, fall: 108}, paleRim: true},
      {edge: 'crisp', mat: 'silver', stray: .45, kiri: [{at: [4, 16], size: [10, 3]}], d: [[-11.6, 10.4], [-8.9, 5.8], [-5.7, 3.9], [-3.9, 0.0], [-2.1, -1.2], [0.3, -0.4], [4.2, 3.9], [8.6, 8.1], [13.7, 12.0], [17.3, 14.3], [19.0, 15.9], [16.1, 17.8], [13.7, 20.9], [12.5, 24.8], [9.5, 28.6], [6.5, 30.6], [6.5, 24.8], [4.8, 19.7], [2.7, 15.9], [0.0, 14.3], [-3.0, 14.7], [-7.4, 15.9], [-10.1, 14.7]],
        rise: {ridge: [[-7, 7], [-2, 1], [3, 6]], h: 1.12, fall: 74}, paleRim: true},
    ],
    on: 'the roots of the west pine, on the left lobe of the shore', why: 'a tall thin stone leaning at the pine, as a lantern stone stands by an old tree'},
  // 02-table-top.webp, trace-nakagyo-karamon-foot.py: back slab, middle shelf, front lip (far to near).
  {id: 'karamon-foot', x: -86, z: 173, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', mat: 'silver', stray: .3, fade: {x: [-29, 26.4], from: 1, to: .5}, d: [[-29.0, 0.2], [-27.7, -3.1], [-24.9, -5.2], [-20.0, -7.4], [-14.8, -8.8], [-9.9, -9.2], [-5.8, -8.5], [-3.7, -9.9], [-0.1, -8.5], [2.4, -6.3], [6.1, -6.3], [8.1, -8.1], [9.9, -9.9], [12.2, -9.9], [14.6, -7.0], [16.4, -5.6], [21.3, -4.5], [25.1, -2.7], [26.4, 0.5], [23.8, 3.1], [17.4, 4.2], [9.2, 3.8], [1.2, 3.4], [-6.3, 7.0], [-9.9, 8.1], [-14.6, 6.7], [-15.6, 4.2], [-19.7, 3.4], [-24.6, 3.4], [-27.5, 2.7]],
        rise: {ridge: [[-22, -3], [-11, -2], [1, -4], [12, -3]], h: 1.29, fall: 104}},
      {edge: 'crisp', mat: 'silver', stray: .4, kiri: [{at: [8, 4], size: [14, 3]}], d: [[-15.1, 4.9], [-12.5, 2.0], [-9.2, 0.2], [-5.3, -1.6], [-2.2, -2.3], [3.0, -1.6], [8.6, -2.3], [13.3, -1.3], [19.5, -0.9], [24.4, -0.2], [28.5, 1.6], [29.0, 4.2], [24.9, 5.2], [23.3, 7.0], [19.7, 6.3], [15.6, 6.0], [11.5, 6.7], [7.1, 8.1], [2.4, 9.6], [0.9, 7.4], [-4.0, 8.1], [-7.9, 8.5], [-9.2, 7.4], [-8.4, 5.2], [-11.5, 6.0], [-14.1, 6.3]],
        rise: {ridge: [[-6, 2], [7, 0], [12, 1], [20, 1]], h: 1.01, fall: 77}, paleRim: true},
      {edge: 'crisp', mat: 'silver', stray: .55, kiri: [{at: [13, 7], size: [10, 2]}], d: [[2.4, 8.1], [4.8, 6.3], [8.1, 4.5], [12.0, 3.8], [15.6, 3.8], [19.7, 4.5], [23.6, 6.0], [24.6, 7.0], [22.8, 8.1], [19.7, 7.4], [15.3, 7.0], [12.2, 7.8], [8.4, 9.6], [6.1, 9.9], [6.1, 8.8], [3.5, 9.6]],
        rise: {ridge: [[10, 6], [16, 5], [19, 6]], h: 0.77, fall: 82}, paleRim: true},
    ],
    on: 'the footing of the cusped gate, at its east side, on the bank', why: 'the gate foot is steadied by a stone, the way a garden gate has one'},
];

/** The clusters, for the measuring and checking scripts. */
const PIECES = {SHORE};
export {PIECES};

/** The halls of the staircase, far to near (z grows toward the viewer): [x, z, width]. */
const ROOMS = [[-248, -172, 62], [-161, -110, 64], [-74, -48, 66], [13, 14, 62], [100, 76, 58], [187, 138, 58]];

export const nakagyo = composition([
  () => tongues('shore', SHORE),
  // The pieces whose form is a picture's (reliefs/nakagyo.json), far to near: mountains and mist, then what stands.
  () => reliefMist('W_NAKAGYO', 'mist-court', -95, -190),
  () => reliefMist('W_NAKAGYO', 'mist-far', -294, -112),
  () => reliefMist('W_NAKAGYO', 'mist-near', 264, 64),
  () => relief('W_NAKAGYO', 'ninomaru-0', -248, -150, {kind: KIND.tier, layer: 2}),
  () => relief('W_NAKAGYO', 'ninomaru-1', -161, -88, {kind: KIND.tier, layer: 2}),
  () => relief('W_NAKAGYO', 'ninomaru-2', -74, -26, {kind: KIND.tier, layer: 2}),
  () => relief('W_NAKAGYO', 'ninomaru-3', 13, 36, {kind: KIND.tier, layer: 2, piece: 'ninomaru-0', scale: 0.96}),
  () => relief('W_NAKAGYO', 'ninomaru-4', 100, 98, {kind: KIND.tier, layer: 2, piece: 'ninomaru-1', scale: 0.96}),
  () => relief('W_NAKAGYO', 'ninomaru-5', 187, 160, {kind: KIND.tier, layer: 2, piece: 'ninomaru-2', scale: 0.96}),
  () => relief('W_NAKAGYO', 'karamon', -172, 184, {kind: KIND.tier, layer: 2}),
  () => relief('W_NAKAGYO', 'ishigaki', -1, 219, {kind: KIND.tier, layer: 2}),
  () => relief('W_NAKAGYO', 'west-pine', -328, 62),
  () => relief('W_NAKAGYO', 'east-pine', 306, -79),
  () => relief('W_NAKAGYO', 'rock-east-pine', 260, -34, {kind: KIND.rock, layer: 1}),
  () => relief('W_NAKAGYO', 'rock-west-pine', -278, 116, {kind: KIND.rock, layer: 1}),
  () => relief('W_NAKAGYO', 'rock-karamon-foot', -76, 186, {kind: KIND.rock, layer: 1}),
  // The bird's two perches; preparePlate sets it on each tree's bare branch.
  () => reliefBird('W_NAKAGYO', 'uguisu', [[-279, 24, 1, 'west-pine'], [257, -127, -1, 'east-pine']]),
]);
