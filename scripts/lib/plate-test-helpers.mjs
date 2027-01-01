// Shared by scripts/plate.test.mjs (behaviour tests) and scripts/plate-fences.test.mjs (scope and range fences; ADR 0014).
import {PLATES} from '../../src/studies/toji/plate/parts.js';

// Wards whose ground is already doha.js pieces (suhama tongues, banks) (hill() and gardenGround() no longer exist: every ward has been redone).
export const dohaWards = new Set(Object.keys(PLATES));
// The wards redone in the nine-wards run (docs/plans/2026-11-16-nine-wards.md): a far mountain and a shore (their rocks became crags on 2026-11-23, plan 2026-11-22 §9.12), so
// the cluster, piece-count, silver-share and rock-total ranges of the scattered pilot are not asked of them.
export const mountainWards = new Set(['W_HIGASHIYAMA', 'W_KITA', 'W_MINAMI', 'W_UKYO', 'W_SAKYO', 'W_YAMASHINA']);
// The three wards of the third run have no mountain: a shore (Nishikyo's pond, Shimogyo's long bank) or one field of raked sand from
// edge to edge (Kamigyo: the Gosho is flat and still; docs/plans/2026-12-31-ward-compositions.md). Their pieces: [lowest, highest] number of pieces.
export const flatWards = {W_NISHIKYO: [4, 6], W_KAMIGYO: [1, 1], W_SHIMOGYO: [2, 2]};
/** Percent of the lid that ground must and may take, and that must stay bare, where a ward is not held to the common share. Kamigyo's raked sand is the near half of the picture and is itself the empty part. Higashiyama's ground is two far mountains: the hall and the crowns of the valley, which stand, fill the rest. Kita's ground is two banks and a low hill round a pond, whose water is bare lacquer. */
export const GROUND_SHARE = {W_KAMIGYO: {taken: 42, bare: 30}, W_HIGASHIYAMA: {atLeast: 3}, W_KITA: {atLeast: 6}, W_SHIMOGYO: {atLeast: 4}, W_YAMASHINA: {atLeast: 5, bare: 30}};
export const nineWards = new Set([...mountainWards, ...Object.keys(flatWards)]);
