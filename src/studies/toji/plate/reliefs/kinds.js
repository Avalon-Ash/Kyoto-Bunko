// The trees of a lid by kind: each piece is named for its kind, so a season says once what a kind turns to.
import higashiyama from './higashiyama.js';
import kita from './kita.js';

/**
 * What a season makes of every tree of a kind on one lid; a class of material that a tree was not cut in is left out.
 * @param {Record<string, {mats: Record<string, string>}>} pieces
 * @returns {(kind: 'maple' | 'sakura' | 'shii', mats: Record<string, string>) => Record<string, Record<string, string>>}
 */
const turning = pieces => (kind, mats) => Object.fromEntries(Object.entries(pieces).filter(([id]) => id.startsWith(`${kind}-`))
  .map(([id, own]) => [id, Object.fromEntries(Object.entries(mats).filter(([layer]) => layer in own.mats))]));
/** The valley under Kiyomizu's stage. */
export const valley = turning(higashiyama);
/** The bank of Kyoko-chi, on both sides of the pavilion. */
export const bank = turning(kita);
