// Arashiyama seen from the Saga side of the river (docs/plans/2026-12-31-ward-compositions.md): one stands in the bamboo at the near left, level with the water.
// Near: the bamboo grove, a temple's roof behind it, the bank running out of the picture. Middle: Togetsukyo going over the Oi, an empty boat,
// the season's leaves on the water. Far: the trees of the other shore, and Arashiyama itself, whose trees say what season it is.
// The bamboo, the temple and the bridge lie one over another, so they are one scene (docs/adr/0070). Every piece but the mist, the leaves and
// the bird is cut out of one picture of the whole lid and lies where it was drawn (reliefs/ukyo.json, place).
import {KIND} from './vocab.js';
import {banks} from './doha.js';
import {placed, relief, reliefBird, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

/** The far shore, the land the bridge comes to and the near bank: each a ridge that catches the light and falls away into the lacquer below it. */
const FAR_SHORE = [
  {ridge: [[-150, 9, .2], [-120, -2, .6], [-90, -8, .75], [-60, -8, .75], [-30, -3, .7], [-4, 5, .5], [16, 11, .2]], depth: 19, tone: 'gold', seed: 51},
  {ridge: [[-34, 13, .2], [-14, 5, .5], [2, 0, .7], [22, 1, .6], [40, 7, .45], [64, 9, .35], [92, 14, .15]], depth: 14, tone: 'gold', seed: 52},
  {ridge: [[12, 16, .2], [48, 4, .6], [86, -3, .75], [128, -6, .75], [170, -10, .75], [208, -13, .7], [250, -6, .3]], depth: 26, tone: 'gold', seed: 53},
];
// Its slopes come down to the water one before the other, like the folds of a rock.
const LANDING = [
  {ridge: [[186, 34, .15], [206, 20, .5], [226, 14, .6], [252, 2, .75], [276, -9, .8], [304, -14, .8], [334, -8, .8], [360, -1, .7]], depth: 58, tone: 'gold', seed: 54},
  {ridge: [[204, 56, .15], [216, 43, .45], [232, 33, .65], [250, 30, .7], [272, 35, .6], [290, 37, .5], [318, 50, .15]], depth: 25, tone: 'gold', jitter: 0, seed: 55},
  {ridge: [[238, 68, .15], [258, 56, .4], [274, 43, .65], [294, 36, .75], [318, 39, .7], [340, 34, .7], [360, 27, .55]], depth: 36, tone: 'gold', jitter: 0, seed: 56},
];
const NEAR_BANK = [
  // behind the grove, under the temple and the end of the bridge
  {ridge: [[-360, 92, .5], [-344, 80, .6], [-322, 69, .7], [-300, 68, .7], [-280, 80, .6], [-262, 86, .65], [-244, 100, .55], [-230, 122, .4], [-214, 138, .15]], depth: 56, tone: 'gold', taper: .14, seed: 57},
  // a sandbar off the grove
  {ridge: [[-216, 147, .15], [-200, 139, .45], [-186, 130, .65], [-168, 128, .7], [-150, 135, .5], [-136, 139, .45], [-112, 151, .15]], depth: 15, tone: 'gold', seed: 58},
  // the grove's own ground: its crest falls to the right and leaves the picture
  {ridge: [[-360, 153, .6, .9], [-336, 147, .64, .9], [-312, 147, .67, .9], [-288, 152, .7, .9], [-262, 152, .7, .9], [-238, 147, .7, .9], [-212, 152, .72, .87], [-186, 166, .74, .82], [-158, 176, .74, .78], [-130, 179, .74, .72], [-102, 188, .74, .68], [-74, 190, .74, .66], [-48, 185, .74, .66], [-20, 187, .7, .6], [8, 197, .65, .5], [38, 203, .58, .38], [70, 215, .45, .24], [104, 222, .2, .1]], depth: 57, tone: 'gold', taper: .03, seed: 59},
];
/** Their crests are round, in plate units: a knife edge catches the window behind it by candlelight. */
const ROUND = {rear: 5};
/** The clusters, for the measuring and checking scripts. */
const PIECES = {FAR_SHORE, LANDING, NEAR_BANK};
export {PIECES};

/** Where the bridge's piers meet the water: it runs into the picture as it goes over. */
const PIERS = [[-222, 116.3], [-172, 105.9], [-124, 95.2], [-75, 87], [-28, 77], [18, 69.4], [65, 63.6], [108, 58.8], [150, 53.2], [190, 51.5]];
const GROVE = {scene: 'grove'};
/** The bamboo's size against its picture, which is cut by the lid's far edge: asleep it leans a little (STAND_REST), and its tops come to that edge just so. */
const BAMBOO = .87;
/** The way the river goes past the boat and the leaves, and how slowly. */
const downstream = (length, seconds) => ({to: /** @type {[number, number]} */ ([length, length * .16]), seconds, sinks: true, turn: .35, rise: 4});

export const ukyo = composition([
  () => placed('W_UKYO', 'arashiyama', {kind: KIND.hill, layer: 1}),
  () => banks('far-shore', FAR_SHORE, ROUND),
  () => banks('landing', LANDING, ROUND),
  () => banks('near-bank', NEAR_BANK, ROUND),
  () => placed('W_UKYO', 'oi', {kind: KIND.water, layer: 1}),
  () => placed('W_UKYO', 'arashiyama-trees', {kind: KIND.still, layer: 1}),
  () => reliefMist('W_UKYO', 'mist-sky', -118, -156),
  () => reliefMist('W_UKYO', 'mist-foot', 248, -54),
  () => reliefMist('W_UKYO', 'mist-near', 270, 132),
  () => placed('W_UKYO', 'temple', {kind: KIND.tier, layer: 2, ...GROVE}),
  () => placed('W_UKYO', 'bridge', {kind: KIND.tier, layer: 2, footLine: PIERS, over: 10, ...GROVE}),
  () => relief('W_UKYO', 'bamboo', -249, 207, {over: 20, scale: BAMBOO, ...GROVE}),
  () => placed('W_UKYO', 'grass-grove', GROVE),
  () => placed('W_UKYO', 'grass-bank'),
  () => placed('W_UKYO', 'grass-end', {shift: [8, 2]}),
  () => placed('W_UKYO', 'shore-trees', {shift: [0, -4]}),
  () => placed('W_UKYO', 'shore-maple', {shift: [12, 0]}),
  () => placed('W_UKYO', 'boat', {kind: KIND.drift, layer: 2, flow: {to: [26, 4], seconds: 46, turn: .03, rise: 13}}),
  () => relief('W_UKYO', 'drift-a', -84, 132, {kind: KIND.drift, layer: 1, flow: downstream(70, 58)}),
  () => relief('W_UKYO', 'drift-b', 110, 142, {kind: KIND.drift, layer: 1, flow: downstream(90, 66)}),
  () => relief('W_UKYO', 'drift-c', 40, 172, {kind: KIND.drift, layer: 1, flow: downstream(60, 52)}),
  () => relief('W_UKYO', 'drift-d', 196, 150, {kind: KIND.drift, layer: 1, flow: downstream(80, 74)}),
  // The bird's two perches: a bare twig of the grove, and the maple over the river.
  () => reliefBird('W_UKYO', 'uguisu', [[-187, 27, 1, 'bamboo'], [274, -20, -1, 'shore-maple']]),
]);
