import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEAD_TAG_IDS, readingOrder, wardHasAreas } from './spot-order';
import { MAKIE_LANDMARKS } from './makie-scene';
import { KITA_SCHEMA } from '../data/spots/kita';
import { KAMIGYO_SCHEMA } from '../data/spots/kamigyo';
import { NAKAGYO_SCHEMA } from '../data/spots/nakagyo';
import { SAKYO_SCHEMA } from '../data/spots/sakyo';
import { HIGASHIYAMA_SCHEMA } from '../data/spots/higashiyama';
import { SHIMOGYO_SCHEMA } from '../data/spots/shimogyo';
import { MINAMI_SCHEMA } from '../data/spots/minami';
import { UKYO_SCHEMA } from '../data/spots/ukyo';
import { NISHIKYO_SCHEMA } from '../data/spots/nishikyo';
import { YAMASHINA_SCHEMA } from '../data/spots/yamashina';
import { FUSHIMI_SCHEMA } from '../data/spots/fushimi';
import { TAG_REGISTRY } from '../data/tags';

const schemas = [KITA_SCHEMA, KAMIGYO_SCHEMA, NAKAGYO_SCHEMA, SAKYO_SCHEMA, HIGASHIYAMA_SCHEMA, SHIMOGYO_SCHEMA, MINAMI_SCHEMA, UKYO_SCHEMA, NISHIKYO_SCHEMA, YAMASHINA_SCHEMA, FUSHIMI_SCHEMA].flat(); // spots-loader needs Vite's import.meta.glob
const [heritage, classic] = LEAD_TAG_IDS;
const spots = [
  { id: 'plain', tagIds: [] }, { id: 'classic', tagIds: [classic] }, { id: 'lid', tagIds: [] },
  { id: 'heritage', tagIds: [heritage, classic] }, { id: 'from', tagIds: [] }, { id: 'plain2' },
];
const ids = (list: { id: string }[]) => list.map(spot => spot.id);

test('came-from card, then the lid place, then world heritage, classics and the given order', () => {
  assert.deepEqual(ids(readingOrder(spots, ['from', 'lid'])), ['from', 'lid', 'heritage', 'classic', 'plain', 'plain2']);
  assert.deepEqual(ids(readingOrder(spots, [undefined, 'absent'])), ['heritage', 'classic', 'plain', 'lid', 'from', 'plain2']);
});

test('the lead tags are registered and every lid place is a spot of its ward', () => {
  for (const id of LEAD_TAG_IDS) assert.ok(TAG_REGISTRY[id], id);
  for (const { wardId, spotId } of MAKIE_LANDMARKS) assert.equal(schemas.find(spot => spot.id === spotId)?.wardId, wardId, spotId);
});

test('a one-area ward has no areas to tell apart', () => {
  assert.equal(wardHasAreas(schemas, 'W_MINAMI'), false);
  assert.equal(wardHasAreas(schemas, 'W_SAKYO'), true);
});
