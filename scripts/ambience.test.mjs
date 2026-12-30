import test from 'node:test';
import assert from 'node:assert/strict';
import {GARDEN, VOICES} from '../src/studies/toji/ambience.js';
import {SKY_SLOTS} from '../src/studies/toji/plate/room-sky.js';

test('garden: every season has its line, every voice is called for, and only in slots the window can show', () => {
  assert.deepEqual(Object.keys(GARDEN).sort(), ['autumn', 'spring', 'summer', 'winter']);
  const slots = new Set([...SKY_SLOTS.day, ...SKY_SLOTS.night].map(String)), called = new Set();
  for (const [season, {heard}] of Object.entries(GARDEN)) {
    for (const [voice, at] of Object.entries(heard)) {
      assert.ok(voice in VOICES, `${season}: ${voice}`);
      assert.ok(at.length, `${season}: ${voice} is never heard`);
      for (const slot of at) assert.ok(slots.has(slot), `${season}: ${voice} at ${slot}`);
      called.add(voice);
    }
  }
  assert.deepEqual([...called].sort(), Object.keys(VOICES).sort());
});

test('garden: a box that leaves does not silence the one that came after it', async t => {
  t.mock.timers.enable({apis: ['setTimeout', 'setInterval']});
  const made = [];
  // Never runs, so nothing is planted: only who may let the device go is asked here.
  class Context { constructor() { made.push(this); this.state = 'suspended'; this.let_go = 0; } resume() { return Promise.resolve(); } suspend() { this.let_go++; return Promise.resolve(); } }
  const before = {AudioContext: globalThis.AudioContext, OfflineAudioContext: globalThis.OfflineAudioContext, fetch: globalThis.fetch};
  t.after(() => Object.assign(globalThis, before));
  Object.assign(globalThis, {AudioContext: Context, OfflineAudioContext: class {}, fetch: () => Promise.reject(new Error('no files here'))});
  const {createSound} = await import('../src/studies/toji/sound.js');
  const scene = /** @type {const} */ ({season: 'summer', slot: 'south'}), first = createSound(), second = createSound();
  first.prepare(); first.heed(true, scene); second.heed(true, scene); first.destroy();
  t.mock.timers.tick(60_000);
  assert.equal(made.length, 1, 'one context for the page');
  assert.equal(made[0].let_go, 0, 'the second is still heard');
  second.heed(true, null);
  t.mock.timers.tick(60_000);
  assert.equal(made[0].let_go, 0, 'the garden is off, but the hand may still sound');
  second.heed(false, null);
  t.mock.timers.tick(60_000);
  assert.equal(made[0].let_go, 1, 'let go once no box is in view');
});
