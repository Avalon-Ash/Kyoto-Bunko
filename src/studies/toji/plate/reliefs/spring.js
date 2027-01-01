// Spring: the cherries in bloom, first leaves on the maples, the ginkgo and the plum; the citrus has no fruit; nothing has fallen but petals. See ../season.js.
import kamigyo from './kamigyo-spring.js';
import {bank, valley} from './kinds.js';
import ukyo from './ukyo-spring.js';

// Ao-kin is the greenish alloy of gold and silver; the trunk's class keeps its metal in every season (ADR 0040).
const maple = {gold: 'hyomonAokin', red: 'gold', silver: 'silver'};

export default {
  W_HIGASHIYAMA: {mats: {...valley('maple', {gold: 'hyomonAokin', red: 'hyomonAokin', silver: 'hyomonGold', dark: 'lacquer'}), ...valley('sakura', {gold: 'sakuragai', silver: 'hyomonGold', dark: 'lacquer'})}},
  W_KAMIGYO: {name: 'kamigyo-spring', pieces: kamigyo},
  W_KITA: {mats: bank('maple', {gold: 'hyomonAokin', red: 'hyomonAokin', silver: 'hyomonGold', dark: 'lacquer'})},
  W_MINAMI: {mats: {plum: {gold: 'hyomonAokin', dark: 'lacquer'}}},
  W_SHIMOGYO: {light: 'shimogyo-summer', mats: {'great-ginkgo': {gold: 'hyomonAokin', silver: 'silver'}, 'ginkgo-fall': null, 'ginkgo-fall-east': null}},
  W_UKYO: {name: 'ukyo-spring', pieces: ukyo},
  W_YAMASHINA: {light: 'yamashina-summer', mats: {'west-maple': maple, 'east-maple': maple, 'west-leaves': null, 'east-leaves': null}},
};
