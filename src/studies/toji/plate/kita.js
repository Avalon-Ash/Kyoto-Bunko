// A horizontal mirror: three gold storeys rise from the north bank, their broken image lies in still water.
// The island pine balances the pavilion; the entire lower-left quarter stays bare lacquer and nashiji.
// The ground (doha.js) is drawn piece by piece, every outline written here as control points:
//   Kinugasa-yama  one low, wide body of three round heads behind the pavilion, with the pavilion standing in the saddle
//                  between the two left heads so that its roofs and phoenix are read against the lacquer, not against powder.
//   the suhama     the pond's shore: thick on the north (the pavilion stands on it) and the west, a thin silver ribbon along the
//                  north waterline, a thin gold tongue from the south-east that carries the island pine.
import {KIND, pond} from './vocab.js';
import {tongues} from './doha.js';
import {relief, reliefBird, reliefHill, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

// The outline pond() draws for 'kyoko' (same arguments): the reeds are set on its north-west bank.
/** @type {[number, number, number, number, number]} */
const POND = [-5, 68, 244, 82, 3];
// The pond's shore, listed far to near (a later piece lies over an earlier one).
const SHORE = [
  // north: the thick gold bank the pavilion stands on; its upper edge behind the pavilion in low waves, its lower edge a little over the water
  {p: [[-326, -30], [-312, -42], [-292, -48], [-270, -44], [-250, -52], [-226, -56], [-202, -50], [-178, -57], [-150, -60], [-122, -54], [-96, -58], [-68, -56], [-40, -50], [-28, -55], [-14, -49], [0, -54], [12, -47], [26, -52], [38, -44], [64, -48], [76, -43], [88, -49], [98, -39], [112, -30], [124, -16],
    [118, -4], [96, -6], [76, -12], [50, -16], [26, -14], [4, -18], [-12, -10], [-30, -16], [-46, -9], [-62, -15], [-78, -6], [-96, -13], [-110, -9], [-132, -6], [-158, 8], [-170, 15], [-184, 11], [-196, 22], [-210, 20], [-222, 31], [-236, 28], [-250, 34], [-272, 26], [-296, 20], [-318, 6], [-328, -12]], tone: 'gold', seed: 71, kiri: [.5, .58]},
  // west: a thick crescent along the pond's west end, over the end of the north bank
  {p: [[-272, 28], [-252, 34], [-238, 48], [-226, 60], [-232, 72], [-224, 86], [-234, 98], [-244, 112], [-258, 126],
    [-282, 126], [-296, 112], [-304, 94], [-312, 76], [-316, 56], [-306, 40], [-290, 32]], tone: 'gold', seed: 72},
  // north waterline: the silver ribbon laid over the gold bank's lower edge, only a hand's breadth wide
  {p: [[-186, 10], [-160, 2], [-136, -6], [-110, -10], [-84, -12], [-58, -8], [-44, -13], [-30, -9], [-16, -13], [-4, -10], [22, -6], [52, -4], [74, 0],
    [66, 8], [44, 6], [18, 10], [-8, 6], [-34, 8], [-60, 4], [-86, 8], [-112, 3], [-140, 10], [-164, 16]], tone: 'silver', seed: 73},
  // south-east: a thin tongue from the shore out under the island pine, ending at the stone
  {p: [[150, 92], [164, 86], [182, 90], [200, 100], [218, 112], [234, 124], [244, 140], [236, 150], [220, 146], [204, 136], [188, 126], [172, 116], [158, 106]], tone: 'gold', seed: 74},
];
/** The clusters, for the measuring and checking scripts. */
const PIECES = {SHORE};
export {PIECES};

export const kita = composition([
  () => tongues('suhama', SHORE, {toward: [[-150, 68], [-5, 68], [140, 68]]}),
  () => pond('kyoko', ...POND, {reflection: {x: -85, z: 9, width: 78, height: 90}}),
  // The pieces whose form is a picture's (reliefs/kita.json), far to near: mountains and mist, then what stands.
  () => reliefHill('W_KITA', 'kinugasa', 0, -78),
  () => reliefMist('W_KITA', 'mist-west', -279, -150),
  () => reliefMist('W_KITA', 'mist-east', 289, -72),
  () => relief('W_KITA', 'kinkaku', -85, -19, {kind: KIND.tier, layer: 2}),
  () => relief('W_KITA', 'ho-o', -85, -175, {kind: KIND.tier, layer: 2, group: 'kinkaku', order: 1, lift: 2, motionWith: 'kinkaku', base: [-85, -19]}),
  () => relief('W_KITA', 'rock-shore-west', -238, 36, {kind: KIND.rock, layer: 1}),
  () => relief('W_KITA', 'kyoko-reeds', -197, 38, {layer: 1}),
  () => relief('W_KITA', 'rock-island', 195, 154, {kind: KIND.rock, layer: 1}),
  () => relief('W_KITA', 'island-pine', 181, 97),
  () => relief('W_KITA', 'west-pine', -304, -28),
  // The bird's two perches; preparePlate sets it on each tree's bare branch.
  () => reliefBird('W_KITA', 'uguisu', [[-305, -74, 1, 'west-pine'], [172, 56, -1, 'island-pine']]),
]);
