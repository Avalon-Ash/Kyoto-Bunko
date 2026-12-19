// Six modest roofs descend in a goose-flight staircase, each with its own clear interval; there is no keep.
// The cusped gate anchors the open left court, while the masonry and moat underline the entire procession.
// The ground is suhama (doha.js): tongues of gold and silver, laid one beside and over another, each hall on its own. Every
// outline is written here, point by point, round the piece (x, z from its centre `at`). Four clusters: the staircase of halls,
// the forecourt of the gate, the east pine, the west pine. A few rocks, each against something: see ROCKS.
import {KIND} from './vocab.js';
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

/** The clusters, for the measuring and checking scripts. */
const PIECES = {SHORE};
export {PIECES};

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
  () => relief('W_NAKAGYO', 'ishigaki', -1, 226, {kind: KIND.tier, layer: 2}),
  () => relief('W_NAKAGYO', 'west-pine', -328, 62),
  () => relief('W_NAKAGYO', 'east-pine', 306, -79),
  () => relief('W_NAKAGYO', 'rock-east-pine', 260, -34, {kind: KIND.rock, layer: 1}),
  () => relief('W_NAKAGYO', 'rock-west-pine', -278, 116, {kind: KIND.rock, layer: 1}),
  () => relief('W_NAKAGYO', 'rock-karamon-foot', -76, 184, {kind: KIND.rock, layer: 1}),
  // The bird's two perches; preparePlate sets it on each tree's bare branch.
  () => reliefBird('W_NAKAGYO', 'uguisu', [[-279, 24, 1, 'west-pine'], [257, -127, -1, 'east-pine']]),
]);
