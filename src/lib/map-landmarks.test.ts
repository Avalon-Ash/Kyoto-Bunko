import test from 'node:test';
import assert from 'node:assert/strict';
import { isMinorLandmark, landmarkArt, landmarkRank } from './map-landmarks';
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

test('a type other than temple carrying 打卡 ranks with the temples', () => {
  const temple = landmarkRank({ typeId: 'T_TEMPLE' });
  for (const typeId of ['T_MODERN', 'T_NATURE', 'T_SHOP']) {
    assert.equal(landmarkRank({ typeId, tagIds: ['打卡'] }), temple, typeId);
    assert.equal(isMinorLandmark({ typeId, tagIds: ['打卡'] }), false, typeId);
    assert.ok(landmarkRank({ typeId }) > temple, typeId);
  }
});

test('collision order: heritage of any type, then temples, then stations, facilities and nature', () => {
  const order = [
    { typeId: 'T_HUB' },
    { typeId: 'T_TEMPLE' },
    { typeId: 'T_MODERN', tagIds: ['國寶'] },
    { typeId: 'T_NATURE' },
    { typeId: 'T_TEMPLE', tagIds: ['世界遺產'] },
    { typeId: 'T_MODERN' },
  ].sort((a, b) => landmarkRank(a) - landmarkRank(b));
  assert.deepEqual(order.map(s => s.typeId), ['T_TEMPLE', 'T_MODERN', 'T_TEMPLE', 'T_HUB', 'T_NATURE', 'T_MODERN']);
  assert.deepEqual(order.map(isMinorLandmark), [false, false, false, true, true, true]);
});
