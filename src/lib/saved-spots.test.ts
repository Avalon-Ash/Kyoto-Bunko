import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVED_STORAGE_KEY,
  SAVED_STORAGE_VERSION,
  addSavedSpot,
  loadSavedSpots,
  moveSavedSpot,
  parseSavedSpots,
  removeSavedSpot,
  saveSavedSpots,
  serializeSavedSpots,
  toggleSavedSpot,
  type StorageLike,
} from './saved-spots';

const VALID = new Set(['HG-001', 'SK-038', 'NK-001', 'FS-001']);

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: key => (Object.hasOwn(data, key) ? data[key] : null),
    setItem: (key, value) => { data[key] = value; },
  };
}

test('add, remove, and toggle preserve order and avoid duplicates or unknown IDs', () => {
  let ids = addSavedSpot([], 'HG-001', VALID);
  ids = addSavedSpot(ids, 'SK-038', VALID);
  ids = addSavedSpot(ids, 'HG-001', VALID);
  ids = addSavedSpot(ids, 'RETIRED-999', VALID);
  assert.deepEqual(ids, ['HG-001', 'SK-038']);

  ids = toggleSavedSpot(ids, 'NK-001', VALID);
  assert.deepEqual(ids, ['HG-001', 'SK-038', 'NK-001']);

  ids = toggleSavedSpot(ids, 'SK-038', VALID);
  assert.deepEqual(ids, ['HG-001', 'NK-001']);

  ids = removeSavedSpot(ids, 'MISSING');
  assert.deepEqual(ids, ['HG-001', 'NK-001']);
});

test('moveSavedSpot reorders up/down and leaves boundaries or absent IDs unchanged', () => {
  const start = ['HG-001', 'SK-038', 'NK-001'];
  assert.deepEqual(moveSavedSpot(start, 'SK-038', -1), ['SK-038', 'HG-001', 'NK-001']);
  assert.deepEqual(moveSavedSpot(start, 'SK-038', 1), ['HG-001', 'NK-001', 'SK-038']);
  assert.deepEqual(moveSavedSpot(start, 'HG-001', -1), start);
  assert.deepEqual(moveSavedSpot(start, 'NK-001', 1), start);
  assert.deepEqual(moveSavedSpot(start, 'FS-001', 1), start);
});

test('parseSavedSpots safely skips corrupt JSON, wrong versions, duplicates, and retired/unknown IDs', () => {
  assert.deepEqual(parseSavedSpots(null, VALID), []);
  assert.deepEqual(parseSavedSpots('', VALID), []);
  assert.deepEqual(parseSavedSpots('{not-json', VALID), []);
  assert.deepEqual(parseSavedSpots('null', VALID), []);
  assert.deepEqual(parseSavedSpots(JSON.stringify({ version: 99, ids: ['HG-001'] }), VALID), []);
  assert.deepEqual(parseSavedSpots(JSON.stringify({ version: SAVED_STORAGE_VERSION, ids: 'HG-001' }), VALID), []);

  const mixed = JSON.stringify({
    version: SAVED_STORAGE_VERSION,
    ids: ['SK-038', 42, null, 'SK-078', 'HG-001', 'SK-038', 'FS-001'],
  });
  assert.deepEqual(parseSavedSpots(mixed, VALID), ['SK-038', 'HG-001', 'FS-001']);
});

test('loadSavedSpots and saveSavedSpots round-trip cleanly and never throw when storage fails', () => {
  const store = memoryStorage();
  assert.equal(saveSavedSpots(['NK-001', 'HG-001'], store), true);
  assert.equal(store.data[SAVED_STORAGE_KEY], serializeSavedSpots(['NK-001', 'HG-001']));
  assert.deepEqual(loadSavedSpots(VALID, store), ['NK-001', 'HG-001']);

  const brokenStorage: StorageLike = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); },
  };
  assert.deepEqual(loadSavedSpots(VALID, brokenStorage), []);
  assert.equal(saveSavedSpots(['HG-001'], brokenStorage), false);
  assert.deepEqual(loadSavedSpots(VALID, null), []);
  assert.equal(saveSavedSpots(['HG-001'], null), false);
});
