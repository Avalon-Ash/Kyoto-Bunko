// Summer: full green leaf, nothing on the ground. See ../season.js.

// Ao-kin is the greenish alloy of gold and silver; the trunk's class keeps its metal in every season (ADR 0040).
const maple = {gold: 'hyomonAokin', red: 'hyomonAokin', silver: 'silver'};
const tachibana = {gold: 'gold', silver: 'silver', red: 'gold'};

export default {
  W_HIGASHIYAMA: {mats: {'maple-a': maple, 'maple-c': maple, sakura: maple, 'momiji-west': null, 'sakura-fall': null}},
  W_KAMIGYO: {mats: {'sakon-sakura': {gold: 'gold', silver: 'hyomonAokin', red: 'hyomonAokin'}, 'ukon-tachibana': tachibana, 'sakura-fall': null, 'tachibana-fall': null}},
  W_MINAMI: {mats: {plum: {gold: 'hyomonAokin', dark: 'lacquer'}}},
  W_SHIMOGYO: {mats: {'great-ginkgo': {gold: 'hyomonAokin', silver: 'silver'}, 'ginkgo-fall': null, 'ginkgo-fall-east': null}},
  W_UKYO: {mats: {'near-maple': maple, 'near-leaves': null}},
  W_YAMASHINA: {mats: {'west-maple': maple, 'east-maple': maple, 'west-leaves': null, 'east-leaves': null}},
};
