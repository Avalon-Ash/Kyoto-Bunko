import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WARD_KEYS } from '../data/wards';
import { TYPES } from '../data/types';
import { TAG_REGISTRY } from '../data/tags';
import { ALL_TYPES, countTypes, filterSpots, inScope, tagsInScope, wardsToLoad, type ScopedSpot, type SpotScope } from './spot-scope';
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

// The engine's code before ADR 0032, kept here as the reference the new functions must match (ward mode and the
// home tag overlay). Delete it once the split has landed and this test has passed on main.
const before = {
  filter: (loaded: Row[], id: string, type: string, tag: string | null) => {
    let result = loaded.filter(spot => spot.wardId === id);
    if (type !== 'T_ALL') result = result.filter(spot => spot.typeId === type);
    if (tag) result = result.filter(spot => spot.tagIds?.includes(tag));
    return result;
  },
  globalTag: (everything: Row[], tag: string) => everything.filter(s => s.tagIds?.includes(tag)),
  typeCounts: (loaded: Row[], id: string) => {
    const base = loaded.filter(spot => spot.wardId === id);
    if (base.length === 0) return {};
    const counts: Record<string, number> = { T_ALL: base.length };
    base.forEach(spot => { counts[spot.typeId] = (counts[spot.typeId] || 0) + 1; });
    return counts;
  },
  localTags: (loaded: Row[], id: string, type: string) => {
    const tagSet = new Set<string>();
    loaded.filter(s => s.wardId === id && (type === 'T_ALL' || s.typeId === type)).forEach(s => s.tagIds?.forEach(tag => tagSet.add(tag)));
    return Array.from(tagSet);
  },
};

test('the schema files load and every ward has spots', () => {
  assert.equal(byWard.size, WARD_KEYS.length);
  for (const [ward, rows] of byWard) assert.ok(rows.length > 0, ward);
});

test('a ward volume filters, counts and lists tags as the engine did before', () => {
  for (const [ward, loaded] of byWard) {
    const scope: SpotScope = { kind: 'ward', id: ward as WardKey };
    assert.deepEqual(wardsToLoad(scope), [ward]);
    assert.deepEqual(countTypes(loaded, scope), before.typeCounts(loaded, ward), ward);
    for (const type of typeTabs) {
      const tags = before.localTags(loaded, ward, type);
      assert.deepEqual(tagsInScope(loaded, scope, type), tags, `${ward} ${type}`);
      for (const tag of [null, ...tags]) {
        assert.deepEqual(ids(filterSpots(loaded, scope, type, tag)), ids(before.filter(loaded, ward, type, tag)), `${ward} ${type} ${tag}`);
      }
    }
  }
});

test('a tag volume shows what the home tag overlay showed, across every ward', () => {
  for (const tag of Object.keys(TAG_REGISTRY)) {
    const scope: SpotScope = { kind: 'tag', id: tag };
    assert.deepEqual(wardsToLoad(scope), WARD_KEY_LIST);
    assert.deepEqual(ids(filterSpots(all, scope, ALL_TYPES, null)), ids(before.globalTag(all, tag)), tag);
    const counts = countTypes(all, scope);
    assert.equal(counts[ALL_TYPES] ?? 0, before.globalTag(all, tag).length, tag);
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
});
