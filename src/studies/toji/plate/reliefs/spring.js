// Spring: the cherries in bloom, first leaves on the maples, the ginkgo and the plum; the citrus has no fruit; nothing has fallen but petals. See ../season.js.
import higashiyama from './higashiyama-spring.js';
import kamigyo from './kamigyo-spring.js';

// Ao-kin is the greenish alloy of gold and silver; the trunk's class keeps its metal in every season (ADR 0040).
const maple = {gold: 'hyomonAokin', red: 'gold', silver: 'silver'};
const tachibana = {gold: 'gold', silver: 'silver', red: 'gold'};

export default {
  W_HIGASHIYAMA: {name: 'higashiyama-spring', pieces: higashiyama, mats: {'maple-a': maple, 'maple-c': maple}},
  W_KAMIGYO: {name: 'kamigyo-spring', pieces: kamigyo, mats: {'ukon-tachibana': tachibana}},
  W_MINAMI: {mats: {plum: {gold: 'hyomonAokin', dark: 'lacquer'}}},
  W_SHIMOGYO: {light: 'shimogyo-summer', mats: {'great-ginkgo': {gold: 'hyomonAokin', silver: 'silver'}, 'ginkgo-fall': null, 'ginkgo-fall-east': null}},
  W_UKYO: {light: 'ukyo-summer', mats: {'near-maple': maple, 'near-leaves': null}},
  W_YAMASHINA: {light: 'yamashina-summer', mats: {'west-maple': maple, 'east-maple': maple, 'west-leaves': null, 'east-leaves': null}},
};
