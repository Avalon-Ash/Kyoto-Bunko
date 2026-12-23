import test from 'node:test';
import assert from 'node:assert/strict';
import { mapStaysWhileLoading } from './map-mount';

test('a drawn map stays up only while its own volume reloads', () => {
  assert.equal(mapStaysWhileLoading('ward:W_KITA', 'ward:W_KITA', 3), true); // the other language
  assert.equal(mapStaysWhileLoading('ward:W_HIGASHIYAMA', 'saved', 2), false); // spots left over from the former volume
  assert.equal(mapStaysWhileLoading(null, 'saved', 2), false);
  assert.equal(mapStaysWhileLoading('saved', 'saved', 0), false);
});
