import test from 'node:test';
import assert from 'node:assert/strict';
import { GARDEN_SOUND_AT_FIRST, GARDEN_SOUND_KEY, keepGardenSound, readGardenSound } from './garden-sound';

const shelf = () => {
  const kept = new Map<string, string>();
  return { kept, getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
};

test('garden sound: the visitor\'s choice is kept, and a page never touched writes nothing', () => {
  const store = shelf();
  assert.equal(readGardenSound(store), GARDEN_SOUND_AT_FIRST);
  keepGardenSound(GARDEN_SOUND_AT_FIRST, store);
  assert.equal(store.kept.size, 0);
  for (const heard of [!GARDEN_SOUND_AT_FIRST, GARDEN_SOUND_AT_FIRST]) {
    keepGardenSound(heard, store);
    assert.equal(readGardenSound(store), heard);
    assert.ok(store.kept.has(GARDEN_SOUND_KEY));
  }
});

test('garden sound: a browser that keeps nothing still opens', () => {
  const closed = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  assert.equal(readGardenSound(closed), GARDEN_SOUND_AT_FIRST);
  assert.doesNotThrow(() => keepGardenSound(!GARDEN_SOUND_AT_FIRST, closed));
});
