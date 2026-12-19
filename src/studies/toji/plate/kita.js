// A horizontal mirror: three gold storeys rise from the north bank, their broken image lies in still water.
// The island pine balances the pavilion; the entire lower-left quarter stays bare lacquer and nashiji.
// The ground (doha.js) is drawn piece by piece, every outline written here as control points:
//   Kinugasa-yama  one low, wide body of three round heads behind the pavilion, with the pavilion standing in the saddle
//                  between the two left heads so that its roofs and phoenix are read against the lacquer, not against powder.
//   the suhama     the pond's shore: thick on the north (the pavilion stands on it) and the west, a thin silver ribbon along the
//                  north waterline, a thin gold tongue from the south-east that carries the island pine.
import {KIND, MAT, blob, pond, storey, roof, branchPine as pine} from './vocab.js';
import {tongues} from './doha.js';
import {relief, reliefBird, reliefHill, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

// The outline pond() draws for 'kyoko' (same arguments): the reeds are set on its north-west bank.
/** @type {[number, number, number, number, number]} */
const POND = [-5, 68, 244, 82, 3];
const shore = blob(...POND, .055, 80);
/**
 * A reed clump on the shore at index i, rooted a little inland, leaning out over the water.
 * @returns {[number, number, number, number, number]}
 */
function reed(i, h, n, lean) {
  const [x, z] = shore[i];
  return [x, z - 1.2, h, n, lean];
}

// Kinugasa, far to near. Why: it is the green hill behind the Golden Pavilion; low, so it answers the pavilion instead of competing.
const KINUGASA = [
  // 1 (blue-gold, the farthest) at the far left: a full arc, its peak a little left of the middle
  {ridge: [[-340, -118], [-316, -152], [-276, -176], [-232, -182], [-190, -170], [-160, -146], [-142, -118]], depth: 70, tone: 'blue'},
  // 2 (gold) the broadest, right of the pavilion: climbs slowly and drops at the right
  {ridge: [[-60, -110], [-34, -142], [10, -168], [72, -182], [134, -176], [186, -152], [214, -122]], depth: 78},
  // 3 (gold) in front on the right: a low shoulder with its peak toward the right
  {ridge: [[120, -100], [148, -112], [182, -128], [218, -146], [252, -150], [286, -138], [324, -118], [352, -100]], depth: 66},
];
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
// Rocks (docs/plans/2026-12-06-rocks-v4.md §5.2): lobed rocks (rock-mesh.js), each lobe a silhouette written here point by point,
// far to near: a later lobe lies over the ones before it. Both clusters are traced off the user's photos of the Hatsune furnishings
// (2026-12-10, .shots/ref/rock3, .shots/p4/trace-kita.py; not the Minami photo, so no cluster repeats another): rounded slabs laid one
// over another (a far lobe runs on under the nearer ones, as the Minami tracing does), a pale-rimmed hole, cut gold on the broad faces. Each lobe carries its rise (rock-mesh.js). Everything is relative to
// (x, z); -z is up the picture. on: what it stands against; why: the reason it is there.
export const ROCKS = [
  // the north bank's west end (traced plane by plane off the low dark rock at the water's left on the right-hand lid, 01-lids-pair,
  // .shots/p4/trace-sw2.py; traced outlines, stacked far to near as the island): a small pale piece behind at the left, the broad hump,
  // the lower hump at its right holding a rimmed hole, the long low slab across the front and a foot under its left end. A farther
  // piece runs on under the nearer ones, so no seam falls to the lid. Its face is Maki's (2026-12-10, .shots/v4-rocks-line/
  // ask-maki-sw-answer.md, local): one dark mass with light round it, the broad hump the largest and darkest (bare lacquer, a
  // small group of cut gold under its ridge), the hole its one eye; the warm piece behind, the lower hump a step paler, the slab
  // olive at its left end ground back to the bare lacquer toward the hump, the small pale foot closing the corner.
  // One change from her table: the hump's cut-gold group is 4 x 2, not 12 x 5. A piece's share of cut gold also decides where it
  // shows its powder (CRISP_FACE.full) and spreads LOBE_FACE.reach past the group, so her group lit the hump's whole top olive.
  {id: 'shore-west', x: -246, z: 18, scale: 1.2, body: 'olive',
    lobes: [
      {edge: 'crisp', d: [[-16.2, -6.8], [-12.9, -8.8], [-9.5, -7.7], [-7.6, -4.1], [-8.1, 4.7], [-13.1, 5.2], [-18, 6.6], [-17.1, -2.7]],
        mat: 'gold', stray: .2, rise: {ridge: [[-15, -5], [-13, -7], [-10.5, -6]], h: 1.04, fall: 109}},
      {edge: 'crisp', d: [[-10, -2.7], [-8.6, -6.8], [-4.8, -12.3], [0, -14.2], [4.8, -13.7], [8.3, -11.2], [10, -7.4], [11, -2.7], [10, 2.7],
        [7.1, 7.1], [5, 8.8], [2.4, 7.7], [-3.6, 6.3], [-8.6, 4.1]],
        kiri: [{at: [3, -9], size: [4, 2]}], stray: .1, rise: {ridge: [[-4.5, -8.5], [-2, -11], [4, -11], [6.5, -9]], h: 1.66, fall: 97}},
      {edge: 'crisp', mat: 'silver', d: [[6.2, -4.1], [9, -6], [13.1, -5.7], [16.7, -4.1], [19.5, -1.4], [20.7, 1.9], [19, 4.4], [14.3, 6.3], [9, 7.4], [5.2, 6.8], [4.8, 0]],
        hole: {at: [8.8, 1.6], r: [1.7, 1.6], fill: 'ring', core: {r: [.9, .8]}}, kiri: [{at: [15.5, 1], size: [7, 6]}], stray: .35,
        rise: {ridge: [[8, -2], [12, -4], [16, -2]], h: 1.32, fall: 71}, paleRim: true},
      {edge: 'crisp', d: [[-24.3, 9.6], [-21.4, 7.1], [-15.5, 4.7], [-9.5, 3.6], [-3.6, 4.4], [1.9, 6.3], [5.7, 8.5], [3.6, 10.1], [-2.4, 9.6], [-9.5, 9], [-13.5, 11.8],
        [-16.2, 11.8], [-22.6, 11.5]],
        stray: 1, fade: {x: [-24.3, 5.7], from: .6, to: .15}, rise: {ridge: [[-19, 8], [-13, 6], [-7, 5.5], [1, 8]], h: 1.06, fall: 108}, paleRim: true},
      {edge: 'crisp', d: [[-24.8, 11.2], [-22.4, 8.5], [-17.1, 9.6], [-14.3, 12.3], [-18.6, 14], [-23.8, 13.4]], mat: 'silver', stray: .2,
        rise: {ridge: [[-22, 10], [-18, 11]], h: 0.81, fall: 79}, paleRim: true},
    ],
    on: 'the west end of the north bank, at the corner where it turns into the west crescent', why: 'a stone at a corner of the shore: where the bank turns, the water is held by a stone'},
  // the island (traced plane by plane off the low isle group under the cliff on the table's side, 04-table-side; traced outlines): a
  // tall head with a pale-rimmed hole, its lip curling over a lower jaw, a gold lobe in the mouth whose foot is notched where the
  // dark base shows through, a pale lobe behind its neck at the left, a long low slab across the front and its rimmed front lobe.
  // The ridges sit just inside the traced back edges. Slopes overlap without an abrupt drop at the joins.
  // Its face is Maki's definition (2026-12-10, .shots/v4-rocks-line/ask-maki-define-answer.md, local): the head bare on its left half
  // and powdered on its right (fade), the jaw bare, the gold yellow, the pale piece the palest and most powdered, cut gold where
  // each piece's groups say (size: an area in units), the inlay a dark ring round a pale core.
  // The pale near rims are in the pattern. All slopes meet the lacquer.
  {id: 'island', x: 214, z: 143, scale: 1.5, body: 'olive',
    lobes: [
      {edge: 'crisp', mat: 'silver', d: [[-23.7, -4.8], [-23.1, -7.4], [-21.3, -8.6], [-18.6, -9.3], [-15.7, -9.7], [-14.1, -8.6], [-13.8, -3.7], [-14.4, 1.9], [-16, 3.4], [-17.8, 2.6], [-19.7, .4], [-21.8, -1.9]],
        kiri: [{at: [-19, -4], size: [7, 8], turn: .1}], stray: .5, rise: {ridge: [[-22, -6], [-19, -7.5], [-16, -7]], h: 0.95, fall: 110}, paleRim: true},
      {edge: 'crisp', d: [[-18.6, -9.7], [-16.5, -11.2], [-14.1, -13], [-12.5, -15.3], [-10.6, -17.9], [-8.5, -19.4], [-6.6, -20.5], [.5, -20.5], [1.6, -19.7], [3.2, -19], [5.3, -16.8], [6.9, -15.3], [8.5, -14.9], [9.6, -13.4], [8.5, -11.2], [8.2, -8.6], [8.5, -4], [6.6, -2.5], [4.2, -2.6], [4, -5], [4, -7.3], [2.7, -9.2], [0, -10.7], [-2.7, -11.4], [-5.3, -10.7], [-8, -8.8], [-9.5, -6.6], [-9.5, -2.5], [-11.2, 1.9], [-13.8, 3], [-14.9, -1.9], [-16, -7.4]],
        hole: {at: [-4.8, -16.8], r: [1.6, 1.4], fill: 'ring', core: {r: [.9, .8]}}, kiri: [{at: [5, -11], size: [7, 13], turn: 0}], stray: .2,
        fade: {x: [-2, 1], from: 0, to: 1},
        rise: {ridge: [[-11, -12], [-5, -16], [1.5, -17], [6, -13]], h: 1.71, fall: 77}},
      {edge: 'crisp', d: [[-10.6, -7.4], [-8, -10.8], [-5.3, -12.3], [-2.7, -13], [0, -12.3], [2.7, -10.8], [4, -9.3], [5.2, -5], [1.3, -5.4], [-2.7, -5.4], [-6.6, -5.1], [-9.3, -4]],
        stray: 0, rise: {ridge: [[-7, -9.5], [-3, -11], [2, -9]], h: 1.14, fall: 101}},
      {edge: 'crisp', mat: 'gold', d: [[-11.7, -1.1], [-10.9, -3.7], [-9.3, -6], [-6.6, -7.4], [-3.5, -7.8], [0, -8.6], [3.2, -7.8], [4.5, -6.7], [5.1, -4.8], [4, -1.9], [1.3, 2], [-.6, 3.4], [-2.4, 3.6], [-2.7, -1.5], [-4, -2.2], [-5.3, -1.9], [-5.6, 0], [-6.6, 2.2], [-9.3, 1.9], [-12, 1.5]],
        kiri: [{at: [-1, -5], size: [10, 5.5], turn: 0}], stray: .1, rise: {ridge: [[-8, -4.5], [-2, -6], [2.5, -6]], h: 1.26, fall: 87}, paleRim: true},
      {edge: 'crisp', d: [[-2.1, 3.7], [0, 0], [3.2, -2.2], [6.6, -3.7], [9.8, -4.1], [14.9, -3.7], [18.6, -2.2], [21.8, .7], [20.7, 3], [16, 3.5], [10.6, 4], [5.3, 4.6], [1.3, 3.7], [-1.3, 4.8]],
        kiri: [{at: [4.5, 1], size: [11, 4], turn: 0}], stray: .2, fade: {x: [9, 12], from: 1, to: .3}, rise: {ridge: [[5, -1], [11, -2], [15, -1], [17.5, -0.5]], h: 1.29, fall: 72}, paleRim: true},
      {edge: 'crisp', d: [[4, 4.5], [6.6, 2.2], [10.6, 1.9], [16, 2.2], [20.7, 3.4], [21.8, 5.6], [17.3, 7.4], [10.6, 7.8], [5.3, 7.4]],
        kiri: [{at: [12, 5.5], size: [7, 2], turn: 0}], stray: .1, rise: {ridge: [[9, 4], [15, 3.5], [19, 4.5]], h: 0.93, fall: 106}, paleRim: true},
    ],
    on: 'the front edge of the thin gold tongue that carries the island pine, below the pine, at the lid (the tongue ends just behind it)', why: 'the island pine roots in a stone; this is the stone at the near end of its tongue'},
];

/** The clusters, for the measuring and checking scripts. */
const PIECES = {KINUGASA, SHORE};
export {PIECES};

/** The pavilion: three storeys, each a wall and its roof. */
function kinkaku() {
  const pavilion = [];
  for (let i = 0; i < 3; i++) {
    const eave = -45 - i * 48, w = 94 - i * 17;
    pavilion.push(...storey(`kinkaku-wall-${i}`, -85, eave + 1, eave + 26, w * .73,
      {group: 'kinkaku', order: i * 2, mat: i ? MAT.gold : MAT.lacquer, windowMat: i ? MAT.lacquer : MAT.lamp}));
    pavilion.push(...roof(`kinkaku-roof-${i}`, -85, eave, w, 27,
      {group: 'kinkaku', order: i * 2 + 1, ridgeHalf: w * .48, motionWith: `kinkaku-wall-${i}`}));
  }
  return pavilion;
}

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
