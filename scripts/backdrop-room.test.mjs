// How the backdrop hangs the room's pictures (src/studies/toji/backdrop.js hang): one that does not come, and a light changed before the last had come.
import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mountBackdrop} from '../src/studies/toji/backdrop.js';

const turn = () => new Promise(resolve => setTimeout(resolve, 5));

/** A stage whose pictures come (or not) when the test says so. */
function stage(t) {
  const {window} = new JSDOM('<div id="stage"></div>'), waiting = new Map();
  Object.defineProperty(window.HTMLImageElement.prototype, 'src', {configurable: true, set(url) { waiting.set(url, this); }});
  window.HTMLCanvasElement.prototype.getContext = () => null;
  const own = Object.getOwnPropertyDescriptor(globalThis, 'getComputedStyle');
  globalThis.getComputedStyle = window.getComputedStyle.bind(window);
  t.mock.method(console, 'warn', () => {});
  const host = window.document.querySelector('#stage');
  const backdrop = mountBackdrop(host, {night: true, motion: false, wardId: 'W_KITA', season: 'winter', picture: async (season, light) => light});
  t.after(() => { backdrop.destroy(); window.close(); if (own) Object.defineProperty(globalThis, 'getComputedStyle', own); else Reflect.deleteProperty(globalThis, 'getComputedStyle'); });
  backdrop.resize(1440, 809);
  return {
    backdrop, shown: () => [...host.querySelectorAll('.room-picture img')].map(image => image.className),
    settle: async (light, came = true) => { await turn(); const image = waiting.get(light); (came ? image.onload : image.onerror)(); await turn(); },
  };
}

test('a picture of the room that does not come leaves the others on show', async t => {
  const {shown, settle} = stage(t);
  await settle('night', false); await settle('moon');
  assert.deepEqual(shown(), ['moon']);
});

test('the light changed before the last pictures came: only the light in hand is hung', async t => {
  const {backdrop, shown, settle} = stage(t);
  await turn(); backdrop.setNight(false);
  await settle('day'); assert.deepEqual(shown(), ['day']);
  await settle('moon'); await settle('night');
  assert.deepEqual(shown(), ['day'], 'the night that came late is dropped');
});
