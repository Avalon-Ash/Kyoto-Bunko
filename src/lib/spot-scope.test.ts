import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WARD_KEYS } from '../data/wards';
import { TYPES } from '../data/types';
import { TAG_REGISTRY } from '../data/tags';
import { ALL_TYPES, countTypes, filterSpots, inScope, orderSavedSpots, scopeKey, tagsInScope, wardsToLoad, type ScopedSpot, type SpotScope, countWards } from './spot-scope';
import { WARD_KEY_LIST } from './ward-keys';
import type { WardKey } from '../types';

// The spots come from the schema files, not spots-loader.ts: the loader uses import.meta.glob, which only Vite resolves.
// Scope and filters read wardId, typeId and tagIds, which the schema rows carry as they are.
type Row = ScopedSpot & { id: string };
const byWard = new Map<string, Row[]>();
for (const ward of WARD_KEYS) {
  const name = ward.replace('W_', '');
  const module = await import(`../data/spots/${name.toLowerCase()}.ts`);
  byWard.set(ward, module[`${name}_SCHEMA`]);
}
const all = [...byWard.values()].flat();
const ids = (spots: Row[]) => spots.map(spot => spot.id);
const typeTabs = [ALL_TYPES, ...Object.keys(TYPES).filter(type => type !== ALL_TYPES)];

test('the schema files load and every ward has spots', () => {
  assert.equal(byWard.size, WARD_KEYS.length);
  for (const [ward, rows] of byWard) assert.ok(rows.length > 0, ward);
});

// The equivalence with the engine's code from before ADR 0032 was checked on the branch (commit 4555af7) and the
// reference copy removed after the merge; these tests pin the rules themselves.
test('a ward volume holds its ward, and every filter narrows it', () => {
  for (const [ward, loaded] of byWard) {
    const scope: SpotScope = { kind: 'ward', id: ward as WardKey };
    assert.deepEqual(wardsToLoad(scope), [ward]);
    const mine = loaded.filter(spot => spot.wardId === ward);
    const counts = countTypes(loaded, scope);
    assert.equal(counts[ALL_TYPES], mine.length, ward);
    assert.equal(Object.entries(counts).filter(([type]) => type !== ALL_TYPES).reduce((n, [, c]) => n + c, 0), mine.length, ward);
    for (const type of typeTabs) {
      const ofType = filterSpots(loaded, scope, type, null);
      assert.ok(ofType.every(spot => spot.wardId === ward && (type === ALL_TYPES || spot.typeId === type)), `${ward} ${type}`);
      for (const tag of tagsInScope(loaded, scope, type)) {
        const tagged = filterSpots(loaded, scope, type, tag);
        assert.ok(tagged.length > 0 && tagged.every(spot => ofType.includes(spot) && spot.tagIds?.includes(tag)), `${ward} ${type} ${tag}`);
      }
    }
  }
});

test('a tag volume holds that tag across every ward', () => {
  for (const tag of Object.keys(TAG_REGISTRY)) {
    const scope: SpotScope = { kind: 'tag', id: tag };
    assert.deepEqual(wardsToLoad(scope), WARD_KEY_LIST);
    const tagged = all.filter(spot => spot.tagIds?.includes(tag));
    assert.deepEqual(ids(filterSpots(all, scope, ALL_TYPES, null)), ids(tagged), tag);
    assert.equal(countTypes(all, scope)[ALL_TYPES] ?? 0, tagged.length, tag);
    // The volume's own tag is on every card, so it is not offered as a chip.
    const chips = tagsInScope(all, scope, ALL_TYPES);
    assert.ok(!chips.includes(tag), tag);
    for (const chip of chips) assert.ok(filterSpots(all, scope, ALL_TYPES, chip).length > 0, `${tag} ${chip}`);
  }
});

test('a spot without tags is in its ward and in no tag volume', () => {
  const ward = WARD_KEY_LIST[0];
  const spot = { wardId: ward, typeId: typeTabs[1] };
  assert.ok(inScope(spot, { kind: 'ward', id: ward }));
  assert.ok(!inScope(spot, { kind: 'tag', id: Object.keys(TAG_REGISTRY)[0] }));
  assert.ok(!inScope(spot, { kind: 'saved', ids: ['HG-001'] }));
});

test('a saved volume holds only its saved IDs, loads no wards when empty, and preserves saved order', () => {
  const empty: SpotScope = { kind: 'saved', ids: [] };
  assert.deepEqual(wardsToLoad(empty), []);
  assert.equal(scopeKey(empty), 'saved');
  assert.deepEqual(filterSpots(all, empty, ALL_TYPES, null), []);

  const pick = [all[20], all[3], all[10]];
  const savedOrder = pick.map(spot => spot.id);
  const scope: SpotScope = { kind: 'saved', ids: savedOrder };
  assert.deepEqual(wardsToLoad(scope), WARD_KEY_LIST);
  assert.equal(scopeKey(scope), 'saved');
  const matched = filterSpots(all, scope, ALL_TYPES, null);
  assert.equal(matched.length, pick.length);
  assert.deepEqual(ids(orderSavedSpots(matched, savedOrder)), savedOrder);
  assert.equal(countTypes(all, scope)[ALL_TYPES], pick.length);
});

test('countWards lists only the wards the saved itinerary reaches, in the cabinet order, with counts', () => {
  const spots = [
    { id: 'a', wardId: 'W_FUSHIMI', typeId: 'T_TEMPLE' },
    { id: 'b', wardId: 'W_HIGASHIYAMA', typeId: 'T_TEMPLE' },
    { id: 'c', wardId: 'W_HIGASHIYAMA', typeId: 'T_FOOD' },
    { id: 'd', wardId: 'W_KITA', typeId: 'T_FOOD' },
  ];
  assert.deepEqual(countWards(spots, { kind: 'saved', ids: ['a', 'b', 'c'] }), [['W_HIGASHIYAMA', 2], ['W_FUSHIMI', 1]]);
  assert.deepEqual(countWards(spots, { kind: 'saved', ids: [] }), []);
});
