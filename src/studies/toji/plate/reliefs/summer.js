// Summer: full green leaf, nothing on the ground. See ../season.js.
import {bank, valley} from './kinds.js';

// Ao-kin is the greenish alloy of gold and silver; the trunk's class keeps its metal in every season (ADR 0040).
const maple = {gold: 'hyomonAokin', red: 'hyomonAokin', silver: 'silver'};
/** Arashiyama's trees and those at its foot: the pines keep their gold, the maples (red) and the cherries (silver) are in leaf. */
const grove = {gold: 'roofPowder', red: 'hyomonAokin', silver: 'hyomonAokin'};

export default {
  W_HIGASHIYAMA: {mats: {...valley('maple', {gold: 'hyomonAokin', red: 'hyomonAokin', silver: 'hyomonGold', dark: 'lacquer'}), ...valley('sakura', {gold: 'rockCrispOlive', silver: 'hyomonGold', dark: 'lacquer'})}},
  W_KAMIGYO: {light: 'kamigyo-summer', mats: {'sakon-sakura': maple, 'ukon-tachibana': {gold: 'rockCrispGold', silver: 'silver', dark: 'rockLobeOlive', red: 'aogai'}, 'sakura-fall': null}},
  W_KITA: {mats: bank('maple', {gold: 'hyomonAokin', red: 'hyomonAokin', silver: 'hyomonGold', dark: 'lacquer'})},
  W_MINAMI: {mats: {plum: {gold: 'hyomonAokin', dark: 'lacquer'}}},
  W_SHIMOGYO: {light: 'shimogyo-summer', mats: {'great-ginkgo': {gold: 'hyomonAokin', silver: 'silver'}, 'ginkgo-fall': null, 'ginkgo-fall-east': null}},
  W_UKYO: {light: 'ukyo-summer', mats: {'arashiyama-trees': grove, 'shore-trees': {...grove, dark: 'silver'}, 'shore-maple': {red: 'hyomonAokin', silver: 'silver'}, 'drift-a': null, 'drift-b': null, 'drift-c': null, 'drift-d': null}},
  W_YAMASHINA: {light: 'yamashina-summer', mats: {'west-maple': maple, 'east-maple': maple, 'west-leaves': null, 'east-leaves': null}},
};
