import test from 'node:test';
import assert from 'node:assert/strict';
import { isMainLandmark, landmarkArt, landmarkRank } from './map-landmarks';
import { makieIcon, typeMotifs } from './makie-icons';
import { TYPE_KEYS } from '../data/types';

test('temples keep the pagoda; every other type wears its filter-row icon', () => {
  for (const typeId of TYPE_KEYS.filter(id => id !== 'T_ALL')) {
    const art = landmarkArt(typeId);
    assert.equal(art.line, typeId !== 'T_TEMPLE', typeId);
    if (art.line) assert.equal(art.svg, makieIcon(typeMotifs[typeId]), typeId);
    else assert.match(art.svg, /viewBox="0 0 24 24"/);
  }
});

test('the main layer is temples, shrines, heritage and 地標; 打卡 alone is not enough', () => {
  assert.equal(isMainLandmark({ typeId: 'T_TEMPLE' }), true);
  for (const tag of ['世界遺產', '國寶', '地標']) assert.equal(isMainLandmark({ typeId: 'T_MODERN', tagIds: [tag] }), true, tag);
  for (const typeId of ['T_HUB', 'T_MODERN', 'T_NATURE', 'T_SHOP']) assert.equal(isMainLandmark({ typeId, tagIds: ['打卡'] }), false, typeId);
});

test('order: heritage of any type, the rest of the main layer, then 打卡, others and stations', () => {
  const order = [
    { id: 'station', typeId: 'T_HUB' },
    { id: 'temple', typeId: 'T_TEMPLE' },
    { id: 'treasure', typeId: 'T_MODERN', tagIds: ['國寶'] },
    { id: 'park', typeId: 'T_NATURE' },
    { id: 'world', typeId: 'T_TEMPLE', tagIds: ['世界遺產'] },
    { id: 'museum', typeId: 'T_MODERN', tagIds: ['打卡'] },
    { id: 'tower', typeId: 'T_MODERN', tagIds: ['地標'] },
  ].sort((a, b) => landmarkRank(a) - landmarkRank(b));
  assert.deepEqual(order.map(s => s.id), ['world', 'treasure', 'temple', 'tower', 'museum', 'park', 'station']);
});
