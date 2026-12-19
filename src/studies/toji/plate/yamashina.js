// An axial ascent: stone treads lead through an open gate to the hall, held between two large maple crests.
// The lower outer corners are empty ground; the mist cuts across the ridge rather than across the stair.
import {KIND} from './vocab.js';
import {tongues} from './doha.js';
import {relief, reliefBird, reliefHill, reliefInlay, reliefMist} from './reliefs.js';
import {composition} from './compose.js';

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
/** The clusters, for the measuring and checking scripts. */
const PIECES = {BANKS};
export {PIECES};

export const yamashina = composition([
  () => tongues('bank', BANKS),
  // The pieces whose form is a picture's (reliefs/yamashina.json), far to near: mountains and mist, then what stands.
  () => reliefHill('W_YAMASHINA', 'mountain', -56, -92),
  () => reliefMist('W_YAMASHINA', 'mist-west', -279, -184),
  () => reliefMist('W_YAMASHINA', 'mist-east', 268, -100),
  () => relief('W_YAMASHINA', 'honden', 20, -90, {kind: KIND.tier, layer: 2}),
  () => relief('W_YAMASHINA', 'sanmon', 20, 40, {kind: KIND.tier, layer: 2}),
  () => relief('W_YAMASHINA', 'west-lantern', -114, 151, {kind: KIND.tier, layer: 2}),
  () => relief('W_YAMASHINA', 'east-lantern', 154, 151, {kind: KIND.tier, layer: 2, piece: 'west-lantern'}),
  () => relief('W_YAMASHINA', 'climb-grass', -42, 98, {layer: 1}),
  () => relief('W_YAMASHINA', 'climb-grass-west', -68, 198, {layer: 1, piece: 'climb-grass', scale: 1.1}),
  () => relief('W_YAMASHINA', 'climb-grass-east', 108, 198, {layer: 1, piece: 'climb-grass'}),
  () => reliefInlay('W_YAMASHINA', 'climb', 20, 211),
  () => reliefInlay('W_YAMASHINA', 'west-leaves', -169, 206),
  () => reliefInlay('W_YAMASHINA', 'east-leaves', 222, 196),
  () => relief('W_YAMASHINA', 'west-maple', -294, 113),
  () => relief('W_YAMASHINA', 'east-maple', 301, 89),
  () => relief('W_YAMASHINA', 'rock-west-stone', -219, 211, {kind: KIND.rock, layer: 1}),
  () => relief('W_YAMASHINA', 'rock-east-stone', 265, 198, {kind: KIND.rock, layer: 1}),
  // The bird's two perches; preparePlate sets it on each tree's bare branch.
  () => reliefBird('W_YAMASHINA', 'uguisu', [[-202, 26, 1, 'west-maple'], [252, 12, -1, 'east-maple']]),
]);
