import assert from 'node:assert/strict';
import test from 'node:test';
import { fold, matches, searchPlaces, tagMatches } from './place-search';

test('spellings that differ only in form compare equal', () => {
  for (const [a, b] of [['稻荷', '稲荷'], ['圓山', '円山'], ['龍安寺', '竜安寺'], ['燈籠 臺', '灯籠台'], ['三年坂ヶ', '三年坂ケ'],
    ['ＪＲ 稲荷', 'jr稲荷'], ['ｶﾌｪ', 'カフェ'], ['らーめん', 'ラーメン'],
    ['咖啡', '珈琲'], ['祗園', '祇園'], ['琉璃光院', '瑠璃光院']]) assert.equal(fold(a), fold(b), `${a} ${b}`);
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

test('the everyday words for a coffee house mean 喫茶', () => {
  for (const query of ['咖啡廳', '珈琲廳', '喫茶店']) {
    assert.ok(matches(['喫茶若山'], query), query);
    assert.ok(tagMatches(['喫茶', '喫茶'], query), query);
    assert.deepEqual(searchPlaces([{ id: 'a', name: '前田喫茶' }, { id: 'b', name: '喫茶若山' }], query).map(p => p.id), ['b', 'a'], query);
  }
  assert.ok(matches(['咖啡館 火裏蓮花'], '咖啡館'));
});

test('a typed word that holds a tag name finds the tag; one-character names are not looked for inside words', () => {
  assert.ok(tagMatches(['庭園', '庭園'], '嵐山庭園'));
  assert.ok(tagMatches(['抹茶', '抹茶'], '宇治 抹茶冰'));
  assert.ok(tagMatches(['山岳', '山'], '山'));
  assert.ok(!tagMatches(['山岳', '山'], '嵐山'));
  assert.ok(!tagMatches(['庭園', '庭園'], ' '));
});
