// Summer: full green leaf, nothing on the ground. See ../season.js.

// Ao-kin is the greenish alloy of gold and silver; the trunk's class keeps its metal in every season (ADR 0040).
const maple = {gold: 'hyomonAokin', red: 'hyomonAokin', silver: 'silver'};
const tachibana = {gold: 'gold', silver: 'silver', red: 'gold'};
/** Arashiyama's trees and those at its foot: the pines keep their gold, the maples (red) and the cherries (silver) are in leaf. */
const grove = {gold: 'roofPowder', red: 'hyomonAokin', silver: 'hyomonAokin'};

export default {
  W_HIGASHIYAMA: {light: 'higashiyama-summer', mats: {'maple-a': maple, 'maple-c': maple, sakura: maple, 'momiji-west': null, 'sakura-fall': null}},
  W_KAMIGYO: {light: 'kamigyo-summer', mats: {'sakon-sakura': {gold: 'gold', silver: 'hyomonAokin', red: 'hyomonAokin'}, 'ukon-tachibana': tachibana, 'sakura-fall': null, 'tachibana-fall': null}},
  W_MINAMI: {mats: {plum: {gold: 'hyomonAokin', dark: 'lacquer'}}},
  W_SHIMOGYO: {light: 'shimogyo-summer', mats: {'great-ginkgo': {gold: 'hyomonAokin', silver: 'silver'}, 'ginkgo-fall': null, 'ginkgo-fall-east': null}},
  W_UKYO: {light: 'ukyo-summer', mats: {'arashiyama-trees': grove, 'shore-trees': {...grove, dark: 'silver'}, 'shore-maple': {red: 'hyomonAokin', silver: 'silver'}, 'drift-a': null, 'drift-b': null, 'drift-c': null, 'drift-d': null}},
  W_YAMASHINA: {light: 'yamashina-summer', mats: {'west-maple': maple, 'east-maple': maple, 'west-leaves': null, 'east-leaves': null}},
};
