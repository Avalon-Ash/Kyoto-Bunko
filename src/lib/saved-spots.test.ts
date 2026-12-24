import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVED_STORAGE_KEY,
  SAVED_STORAGE_VERSION,
  addSavedDay,
  addSavedSpot,
  groupByDay,
  moveSavedDayStart,
  loadSavedSpots,
  moveSavedSpot,
  parseSavedSpots,
  removeSavedDay,
  removeSavedSpot,
  saveSavedSpots,
  serializeSavedSpots,
  toggleSavedSpot,
  type StorageLike,
} from './saved-spots';
import { buildGoogleMapsRoute, GOOGLE_MAPS_MAX_ROUTE_STOPS } from './google-maps';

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
  let days = addSavedSpot([[]], 'HG-001', VALID);
  days = addSavedSpot(days, 'SK-038', VALID);
  days = addSavedSpot(days, 'HG-001', VALID);
  days = addSavedSpot(days, 'RETIRED-999', VALID);
  assert.deepEqual(days, [['HG-001', 'SK-038']]);

  // A new save joins the last day; unsaving takes it from whichever day holds it.
  days = toggleSavedSpot(addSavedDay(days), 'NK-001', VALID);
  assert.deepEqual(days, [['HG-001', 'SK-038'], ['NK-001']]);
  days = toggleSavedSpot(days, 'SK-038', VALID);
  assert.deepEqual(days, [['HG-001'], ['NK-001']]);
  assert.equal(removeSavedSpot(days, 'MISSING'), days);
  // Nothing saved is one day again.
  assert.deepEqual(removeSavedSpot(removeSavedSpot(days, 'HG-001'), 'NK-001'), [[]]);
});

test('moving a spot past the edge of its day puts it in the next day, keeping the overall order', () => {
  const days = [['HG-001', 'SK-038'], ['NK-001']];
  assert.deepEqual(moveSavedSpot(days, 'SK-038', -1), [['SK-038', 'HG-001'], ['NK-001']]);
  assert.deepEqual(moveSavedSpot(days, 'SK-038', 1), [['HG-001'], ['SK-038', 'NK-001']]);
  assert.deepEqual(moveSavedSpot(days, 'NK-001', -1), [['HG-001', 'SK-038', 'NK-001'], []]);
  assert.equal(moveSavedSpot(days, 'HG-001', -1), days);
  assert.equal(moveSavedSpot(days, 'NK-001', 1), days);
  assert.equal(moveSavedSpot(days, 'FS-001', 1), days);
});

test('a day can be added, its start moved one spot at a time, and removed into the day before', () => {
  let days = addSavedDay([['HG-001', 'SK-038', 'NK-001']]);
  assert.deepEqual(days, [['HG-001', 'SK-038', 'NK-001'], []]);
  assert.equal(addSavedDay(days), days, 'no second empty day at the end');
  days = moveSavedDayStart(days, 1, -1);
  assert.deepEqual(days, [['HG-001', 'SK-038'], ['NK-001']]);
  assert.deepEqual(moveSavedDayStart(days, 1, 1), [['HG-001', 'SK-038', 'NK-001'], []]);
  // Nothing to take from an empty day, and the first day has no start to move.
  const gap = [[], ['HG-001']];
  assert.equal(moveSavedDayStart(gap, 1, -1), gap);
  assert.equal(moveSavedDayStart(days, 0, 1), days);
  assert.deepEqual(removeSavedDay(days, 1), [['HG-001', 'SK-038', 'NK-001']]);
  assert.equal(removeSavedDay(days, 0), days);
});

test('a list without day starts, old or rewritten by an old page, is the first day with its order intact', () => {
  const old = JSON.stringify({ version: 1, ids: ['NK-001', 'HG-001', 'FS-001', 'SK-038'] });
  assert.deepEqual(parseSavedSpots(old, VALID), [['NK-001', 'HG-001', 'FS-001', 'SK-038']]);
});

test('a page that only knows the flat list still reads every saved spot in order', () => {
  const stored = JSON.parse(serializeSavedSpots([['NK-001'], [], ['HG-001', 'SK-038']]));
  assert.equal(stored.version, 1);
  assert.deepEqual(stored.ids, ['NK-001', 'HG-001', 'SK-038']);
  assert.deepEqual(stored.dayStarts, [1, 1]);
  // One day is stored exactly as before there were days.
  assert.equal(serializeSavedSpots([['NK-001']]), '{"version":1,"ids":["NK-001"]}');
});

test('days, empty ones included, come back as they were saved', () => {
  for (const days of [[['NK-001'], [], ['HG-001', 'SK-038']], [['NK-001', 'HG-001'], ['SK-038'], []], [[], ['NK-001'], ['HG-001']]]) {
    assert.deepEqual(parseSavedSpots(serializeSavedSpots(days), VALID), days);
  }
});

test('broken day starts leave one day with every spot', () => {
  const ids = ['NK-001', 'HG-001', 'SK-038'];
  for (const dayStarts of ['1', 1, null, {}, [4], [-1], [1.5], ['1'], [2, 1]]) {
    assert.deepEqual(parseSavedSpots(JSON.stringify({ version: 1, ids, dayStarts }), VALID), [ids], JSON.stringify(dayStarts));
  }
});

test('dropping a retired, repeated or corrupt entry leaves the other spots on their own day', () => {
  const raw = JSON.stringify({ version: 1, ids: ['SK-078', 'NK-001', 42, 'HG-001', 'NK-001', 'SK-038', 'FS-001'], dayStarts: [3, 5] });
  assert.deepEqual(parseSavedSpots(raw, VALID), [['NK-001'], ['HG-001'], ['SK-038', 'FS-001']]);
});

test('parseSavedSpots safely skips corrupt JSON, wrong versions, duplicates, and retired/unknown IDs', () => {
  for (const raw of [null, '', '{not-json', 'null', '7',
    JSON.stringify({ version: 99, ids: ['HG-001'] }),
    JSON.stringify({ version: 1, ids: 'HG-001' }),
    JSON.stringify({ version: 1, ids: ['RETIRED-999'], dayStarts: [1] }),
  ]) assert.deepEqual(parseSavedSpots(raw, VALID), [[]], String(raw));
});

test('loadSavedSpots and saveSavedSpots round-trip cleanly and never throw when storage fails', () => {
  const store = memoryStorage();
  const days = [['NK-001'], ['HG-001']];
  assert.equal(saveSavedSpots(days, store), true);
  assert.equal(store.data[SAVED_STORAGE_KEY], serializeSavedSpots(days));
  assert.deepEqual(JSON.parse(store.data[SAVED_STORAGE_KEY]), { version: SAVED_STORAGE_VERSION, ids: ['NK-001', 'HG-001'], dayStarts: [1] });
  assert.deepEqual(loadSavedSpots(VALID, store), days);

  const brokenStorage: StorageLike = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); },
  };
  assert.deepEqual(loadSavedSpots(VALID, brokenStorage), [[]]);
  assert.equal(saveSavedSpots(days, brokenStorage), false);
  assert.deepEqual(loadSavedSpots(VALID, null), [[]]);
  assert.equal(saveSavedSpots(days, null), false);
});

test('each day opens a route with only its own stops, and reports its own truncation', () => {
  const spot = (n: number) => ({ id: `S-${n}`, jaName: `名所${n}`, wardId: 'W_SAKYO' });
  const spots = Array.from({ length: GOOGLE_MAPS_MAX_ROUTE_STOPS + 4 }, (_, i) => spot(i + 1));
  const ids = spots.map(s => s.id);
  const [first, second, third] = groupByDay([ids.slice(0, 2), ids.slice(2), []], spots);
  assert.deepEqual(third, []);
  const one = new URL(buildGoogleMapsRoute(first)!.url);
  assert.equal(one.searchParams.get('origin'), '名所1 左京区 京都');
  assert.equal(one.searchParams.get('destination'), '名所2 左京区 京都');
  assert.equal(one.searchParams.has('waypoints'), false);
  const two = buildGoogleMapsRoute(second)!;
  assert.equal(new URL(two.url).searchParams.get('origin'), '名所3 左京区 京都');
  assert.deepEqual([two.truncated, two.includedCount, two.omittedCount], [true, GOOGLE_MAPS_MAX_ROUTE_STOPS, 2]);
});
