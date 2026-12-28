// How the backdrop hangs the room's pictures (src/studies/toji/backdrop.js hang): one that does not come, and a light changed before the last had come.
import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mountBackdrop} from '../src/studies/toji/backdrop.js';

/** A flame of four pictures in two rows, a tenth of a second each. */
const FLAME = {url: 'flame', period: 400, pictures: 4, columns: 2, rows: 2, still: 3, at: {x: 0, y: 0, w: 30, h: 60}};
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
  const settled = t.mock.fn(), backdrop = mountBackdrop(host, {night: true, motion: false, wardId: 'W_KITA', season: 'winter', picture: async (season, light) => light, flame: async () => FLAME, onSettled: settled});
  t.after(() => { backdrop.destroy(); window.close(); if (own) Object.defineProperty(globalThis, 'getComputedStyle', own); else Reflect.deleteProperty(globalThis, 'getComputedStyle'); });
  backdrop.resize(1440, 809);
  return {
    backdrop, host, settled, shown: () => [...host.querySelectorAll('.room-picture img')].map(image => image.className),
    settle: async (light, came = true) => { await turn(); const image = waiting.get(light); (came ? image.onload : image.onerror)(); await turn(); },
  };
}

test('a picture of the room that does not come leaves the others on show', async t => {
  const {shown, settle} = stage(t);
  await settle('night', false); await settle('flame'); await settle('moon');
  assert.deepEqual(shown(), ['moon']);
});

test('the flame alone is no room: what is on show stays', async t => {
  const {shown, settle, host} = stage(t);
  await settle('night', false); await settle('moon', false); await settle('flame');
  assert.deepEqual(shown(), []); assert.equal(host.querySelectorAll('.room-picture').length, 0);
});

test('the light changed before the last pictures came: only the light in hand is hung', async t => {
  const {backdrop, shown, settle} = stage(t);
  await turn(); backdrop.setNight(false);
  await settle('day'); assert.deepEqual(shown(), ['day']);
  await settle('moon'); await settle('flame'); await settle('night');
  assert.deepEqual(shown(), ['day'], 'the night that came late is dropped');
});

test('the flame burns over the night, at rest one picture of it, and fades in with the candle', async t => {
  const {backdrop, host, settle} = stage(t);
  await settle('moon'); await settle('flame'); await settle('night');
  const [flame] = host.querySelectorAll('.flame'), [sheet] = flame.children;
  assert.equal(sheet.style.transform, 'translate(-50%,-50%)', 'the fourth of two by two');
  assert.equal(flame.style.height, `${(parseFloat(flame.style.width) * 2).toFixed(2)}px`, 'as tall to its width as a picture of it');
  backdrop.setBurn(0); assert.equal(flame.style.opacity, '0');
  backdrop.setBurn(1); assert.equal(flame.style.opacity, '');
});

test('the room says it is settled once its pictures are up, and as well when none of them comes', async t => {
  const {backdrop, settled, settle} = stage(t);
  await settle('night'); await settle('flame');
  assert.equal(backdrop.settled(), false); assert.equal(settled.mock.callCount(), 0);
  await settle('moon');
  assert.equal(backdrop.settled(), true); assert.equal(settled.mock.callCount(), 1);
  backdrop.setNight(false); await turn();
  assert.equal(backdrop.settled(), false);
  await settle('day', false);
  assert.equal(backdrop.settled(), true); assert.equal(settled.mock.callCount(), 2);
});
