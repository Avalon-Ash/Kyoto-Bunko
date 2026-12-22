// Spring: first leaves on the maples and the ginkgo; the citrus has no fruit; nothing has fallen but petals. See ../season.js.

// Ao-kin is the greenish alloy of gold and silver; the trunk's class keeps its metal in every season (ADR 0040).
const maple = {gold: 'hyomonAokin', red: 'gold', silver: 'silver'};

export default {
  W_HIGASHIYAMA: {mats: {'maple-a': maple, 'maple-b': maple, 'maple-c': maple, 'momiji-west': null, 'momiji-east': null}},
  W_KAMIGYO: {mats: {'ukon-tachibana': {gold: 'gold', silver: 'silver', red: 'gold'}, 'tachibana-fall': null}},
  W_SHIMOGYO: {mats: {'great-ginkgo': {gold: 'hyomonAokin', silver: 'silver'}, 'ginkgo-fall': null, 'ginkgo-fall-east': null}},
  W_UKYO: {mats: {'near-maple': maple, 'near-leaves': null}},
  W_YAMASHINA: {mats: {'west-maple': maple, 'east-maple': maple, 'west-leaves': null, 'east-leaves': null}},
};
