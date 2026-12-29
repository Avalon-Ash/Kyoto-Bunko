// A ceremonial enclosure around a white court: the broad hall is its head and low galleries its open arms.
// Blossom and citrus face across the court; the bare outer rim and open entrance keep the enclosure breathing.
// There is no ground laid outside the galleries (no shore, no bank, no mountain): the court is already a floor of silver, and the Gosho is
// meant to be flat and still. Outside the galleries is bare lacquer and nashiji, and three bands of mist (behind the hall, left and right).
import {KIND, sandGarden} from './vocab.js';
import {relief, reliefBird, reliefInlay, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

/** No pieces of ground in this ward, for the measuring and checking scripts. */
const PIECES = {};
export {PIECES};

export const kamigyo = composition([
  () => sandGarden('nantei', -154, 154, -37, 142, {rake: {teeth: 1, pitch: 6.4, rest: 0, sag: 0, amp: .6}}),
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
