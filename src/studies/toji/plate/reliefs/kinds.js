// The trees of the valley under Kiyomizu's stage, by kind: each piece is named for its kind, so a season says once what a kind turns to.
import pieces from './higashiyama.js';

/** What the season makes of every tree of a kind; a class of material that a tree was not cut in is left out. @param {'maple' | 'sakura' | 'shii'} kind @param {Record<string, string>} mats @returns {Record<string, Record<string, string>>} */
export const valley = (kind, mats) => Object.fromEntries(Object.entries(pieces).filter(([id]) => id.startsWith(`${kind}-`))
  .map(([id, own]) => [id, Object.fromEntries(Object.entries(mats).filter(([layer]) => layer in own.mats))]));
