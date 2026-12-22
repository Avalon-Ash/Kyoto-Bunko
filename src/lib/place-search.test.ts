import assert from 'node:assert/strict';
import test from 'node:test';
import { fold, matches, searchPlaces } from './place-search';

test('spellings that differ only in form compare equal', () => {
  for (const [a, b] of [['稻荷', '稲荷'], ['圓山', '円山'], ['龍安寺', '竜安寺'], ['燈籠 臺', '灯籠台'], ['三年坂ヶ', '三年坂ケ'],
    ['ＪＲ 稲荷', 'jr稲荷'], ['ｶﾌｪ', 'カフェ'], ['らーめん', 'ラーメン']]) assert.equal(fold(a), fold(b), `${a} ${b}`);
});

test('every word must be in the same name; a blank query finds nothing', () => {
  const names = ['伏見稻荷大社', '伏見稲荷大社'];
  assert.ok(matches(names, '伏見稲荷'));
  assert.ok(matches(names, '稲荷　伏見'));
  assert.ok(!matches(names, '伏見 清水'));
  assert.ok(!matches(names, ' ・ '));
});

test('the exact name leads, then the lead tags, then names that start with the query', () => {
  const place = (id: string, name: string, tagIds: string[] = []) => ({ id, name, tagIds });
  const found = searchPlaces([place('a', '東寺前'), place('b', '寺町'), place('c', '清水寺', ['經典']), place('d', '寺')], '寺');
  assert.deepEqual(found.map(p => p.id), ['d', 'c', 'b', 'a']);
});
