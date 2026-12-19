// A ceremonial enclosure around a white court: the broad hall is its head and low galleries its open arms.
// Blossom and citrus face across the court; the bare outer rim and open entrance keep the enclosure breathing.
// There is no ground laid outside the galleries (no shore, no bank, no mountain): the court is already a floor of silver, and the Gosho is
// meant to be flat and still. Outside the galleries is bare lacquer and nashiji, and three bands of mist (behind the hall, left and right).
import {KIND, MAT, sandGarden, branchPine as pine} from './vocab.js';
import {relief, reliefBird, reliefInlay, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

// Rocks (docs/plans/2026-11-16-doha.md §15.1, §18.1): the crag, the same upright sharp cluster as Fushimi and Nakagyo. A cluster is one large
// crag of three or four blocks (a ridge each: [dx, dz, height, radius]; a block listed later lies in front of the one before), one small crag
// beside it, fine grain lines, flat pebbles at the foot, and on a few of them a small group of cut-gold squares. Everything is relative to
// (x, z). on: what it stands against; why: the reason it is there.
export const ROCKS = [
  // 02-table-top.webp, trace-kamigyo-south-west-end.py: rimmed arch, front stair, foot (far to near).
  {id: 'south-west-end', x: -320, z: 159, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', mat: 'gold', stray: .4, kiri: [{at: [14, -8], size: [10, 3]}], d: [[-17.3, 2.4], [-16.4, -12.0], [-15.1, -19.8], [-12.9, -25.8], [-8.4, -28.2], [-2.2, -27.6], [4.0, -29.4], [8.4, -30.6], [13.8, -30.0], [18.7, -28.8], [23.6, -28.2], [27.6, -23.4], [28.0, -13.2], [28.0, -4.2], [24.4, -5.4], [21.3, -7.8], [16.4, -14.4], [12.4, -18.0], [12.0, -7.2], [3.6, -3.0], [-4.0, 1.2], [-9.3, 6.0], [-12.9, 10.8], [-17.3, 12.0]],
        rise: {ridge: [[-12.5, -18], [-7, -25], [0, -24], [8, -27], [22, -23]], h: 1.76, fall: 105}, paleRim: true, hole: {at: [-5.8, -13.2], r: [3.1, 4.8], fill: 'ring', core: {r: [1.71, 2.64]}}},
      {edge: 'crisp', stray: .4, kiri: [{at: [8, 4], size: [12, 3]}], d: [[-16.0, 6.6], [-13.3, -3.6], [-7.6, -9.6], [-3.1, -12.0], [4.4, -13.2], [7.6, -18.0], [12.4, -20.4], [17.8, -19.2], [19.6, -12.6], [24.0, -9.0], [28.0, -7.8], [26.7, -0.6], [22.2, 2.4], [21.3, 14.4], [17.8, 16.8], [16.4, 3.0], [13.3, 4.2], [13.8, 22.2], [9.3, 22.8], [7.1, 10.2], [0.0, 8.4], [-4.9, 15.0], [-10.2, 15.6], [-14.7, 15.0], [-16.4, 10.8]],
        rise: {ridge: [[-6.5, -7.5], [5, -11], [11, -17], [19, -10]], h: 1.58, fall: 74}, paleRim: true},
      {edge: 'crisp', stray: .5, fade: {x: [-28, 8.4], from: .3, to: 1}, d: [[-28.0, 19.8], [-25.3, 12.6], [-19.6, 11.4], [-16.0, 7.2], [-11.1, 7.2], [-7.6, 8.4], [-2.2, 6.0], [3.6, 7.2], [8.4, 10.2], [8.0, 22.2], [4.9, 25.8], [2.7, 19.8], [1.8, 29.4], [-2.2, 30.6], [-4.0, 22.2], [-9.8, 21.6], [-12.9, 27.0], [-17.8, 26.4], [-18.2, 21.0], [-23.1, 21.6], [-24.0, 27.0], [-27.6, 26.4]],
        rise: {ridge: [[-22, 15], [-12, 11], [-7, 12], [5, 13]], h: 1.26, fall: 103}, paleRim: true},
      {edge: 'crisp', mat: 'silver', d: [[-12, 11], [-8, 2], [-4, -1], [1, 1], [5, -5], [10, -3], [15, 7], [11, 15], [6, 12], [2, 17], [-3, 10]],
        kiri: [{at: [5, 5], cols: 2, rows: 2}], rise: {ridge: [[-8, 5], [-4, 2], [1, 4], [5, -2], [9, 1], [12, 6]], h: 1.65, fall: 81}},
      {edge: 'crisp', mat: 'olive', d: [[-16, 22], [-11, 15], [-6, 16], [-2, 13], [3, 19], [2, 25], [-4, 23], [-9, 25]],
        rise: {ridge: [[-13, 21], [-10, 18], [-6, 19], [-2, 16], [1, 20]], h: 1.25, fall: 106}},
    ],
    on: 'the outside of the west end of the south range, in the bare rim', why: 'the stone a long wall ends on: the gallery is closed at its end by a stone, and the stone is all the ground this ward lays outside it'},
  // 04-table-side.webp, trace-kamigyo-south-east-end.py: rimmed crown, west shelf, blunt toe (far to near).
  {id: 'south-east-end', x: 308, z: 162, scale: 1, body: 'olive',
    lobes: [
      {edge: 'crisp', stray: .4, kiri: [{at: [-4, -4], size: [8, 3]}], d: [[-13.4, -2.5], [-9.2, -6.6], [-5.8, -11.5], [-3.1, -14.0], [2.4, -15.6], [8.6, -16.4], [13.4, -15.6], [15.4, -13.2], [18.8, -10.7], [20.2, -6.6], [22.3, -4.1], [26.4, -1.6], [25.7, 0.8], [21.6, 1.6], [18.2, 1.6], [16.8, 4.1], [14.7, 3.3], [11.3, 4.1], [3.1, 5.8], [-4.5, 4.9], [-10.6, 3.3]],
        rise: {ridge: [[-5, -8], [6, -12], [11, -13], [17, -9]], h: 1.61, fall: 77}, paleRim: true, hole: {at: [12.0, -9.0], r: [2.7, 2.5], fill: 'ring', core: {r: [1.49, 1.38]}}},
      {edge: 'crisp', stray: .5, fade: {x: [-26.4, 17.5], from: .3, to: 1}, d: [[-26.4, -4.1], [-24.3, -5.8], [-18.8, -5.8], [-15.4, -7.4], [-10.6, -6.6], [-6.5, -7.4], [-3.1, -9.0], [0.3, -8.2], [3.1, -3.3], [6.5, -0.8], [12.0, -0.8], [16.8, 1.6], [17.5, 4.1], [11.3, 5.8], [5.8, 5.8], [-0.3, 6.6], [-8.6, 8.2], [-14.7, 4.9], [-16.8, 1.6], [-22.9, 2.5], [-25.0, 0.8]],
        rise: {ridge: [[-20, -4], [-13, -5], [-9, -4], [-3, -6]], h: 1.32, fall: 111}, paleRim: true},
      {edge: 'crisp', stray: .45, kiri: [{at: [-10, 10], size: [10, 3]}], d: [[-23.6, 12.3], [-21.6, 9.9], [-16.8, 7.4], [-12.7, 6.6], [-10.6, 4.1], [-7.2, 3.3], [-3.1, 4.1], [0.3, 5.8], [2.4, 7.4], [5.1, 9.0], [5.8, 10.7], [1.7, 12.3], [-1.0, 14.8], [-4.5, 14.8], [-7.2, 13.2], [-9.9, 14.0], [-12.7, 16.4], [-16.1, 16.4], [-19.5, 15.6], [-22.3, 15.6]],
        rise: {ridge: [[-11, 8], [-6, 5], [-2, 7]], h: 0.91, fall: 80}, paleRim: true},
      {edge: 'crisp', mat: 'gold', d: [[-8, 8], [-5, 0], [-1, -2], [4, 1], [8, 0], [14, 6], [11, 10], [4, 8], [-1, 11]],
        kiri: [{at: [2, 5], cols: 2, rows: 2}], rise: {ridge: [[-5, 3], [-1, 1], [4, 4], [8, 2], [11, 5]], h: 1.32, fall: 78}},
    ],
    on: 'the outside of the east end of the south range, in the bare rim', why: 'the pair to the west stone: the two stones mark the two ends of the wall'},
];

/** No pieces of ground in this ward, for the measuring and checking scripts. */
const PIECES = {};
export {PIECES};

export const kamigyo = composition([
  () => sandGarden('nantei', -154, 154, -37, 142, {raked: false, mat: MAT.silver}),
  // The pieces whose form is a picture's (reliefs/kamigyo.json), far to near: mountains and mist, then what stands.
  () => reliefMist('W_KAMIGYO', 'mist-west', -279, -188),
  () => reliefMist('W_KAMIGYO', 'mist-back', 0, -192),
  () => reliefMist('W_KAMIGYO', 'mist-east', 274, -184),
  () => relief('W_KAMIGYO', 'shishinden', 0, -66, {kind: KIND.tier, layer: 2}),
  () => relief('W_KAMIGYO', 'west-gallery', -237, 46, {kind: KIND.tier, layer: 2}),
  () => relief('W_KAMIGYO', 'east-gallery', 237, 46, {kind: KIND.tier, layer: 2, piece: 'west-gallery'}),
  () => relief('W_KAMIGYO', 'south', 0, 167, {kind: KIND.tier, layer: 2}),
  () => relief('W_KAMIGYO', 'jomei-mon', 0, 170, {kind: KIND.tier, layer: 2, group: 'south', order: 1, lift: 5}),
  () => reliefInlay('W_KAMIGYO', 'sakura-fall', -100, 120),
  () => reliefInlay('W_KAMIGYO', 'tachibana-fall', 90, 104),
  () => relief('W_KAMIGYO', 'sakon-sakura', -102, 73),
  () => relief('W_KAMIGYO', 'ukon-tachibana', 91, 73),
  () => relief('W_KAMIGYO', 'court-grass', -322, -64, {layer: 1}),
  () => relief('W_KAMIGYO', 'court-grass-east', 318, -64, {layer: 1, piece: 'court-grass'}),
  () => relief('W_KAMIGYO', 'rock-south-west-end', -322, 190, {kind: KIND.rock, layer: 1}),
  () => relief('W_KAMIGYO', 'rock-south-east-end', 313, 182, {kind: KIND.rock, layer: 1}),
  () => relief('W_KAMIGYO', 'west-pine', -274, -84),
  () => relief('W_KAMIGYO', 'east-pine', 267, -83),
  // The bird's two perches; preparePlate sets it on each tree's bare branch.
  () => reliefBird('W_KAMIGYO', 'uguisu', [[-260, -113, 1, 'west-pine'], [269, -112, -1, 'east-pine']]),
]);
