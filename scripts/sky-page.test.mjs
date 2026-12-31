// The page's side of Kyoto's hour (docs/agent-runs/2026-12-28-sky-on-the-box-brief.md): one slot for the room behind the box, the box's mirror, its sun
// and the paper. The manifest and the pictures here are small stand-ins in the format both sides share, keyed by SKY_SLOTS.
import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import * as THREE from 'three';
import {DAYS} from '../src/studies/toji/plate/kyoto-sky.js';
import {SKY_SLOTS, STEADY, skyAt, skyMoment, skyOf, opensAtNight} from '../src/studies/toji/plate/room-sky.js';
import {createRoomProbe, roomSet, roomSetName, ROOM_PROBE_FACE_SIZE} from '../src/studies/toji/plate/room-probe.js';
import {PART_VERTEX, sunPlanes, stretchWithin} from '../src/studies/toji/plate/mesh-geometry.js';
import {mountBackdrop} from '../src/studies/toji/backdrop.js';
import {writePng} from './lib/write-png.mjs';

const SEASONS = /** @type {import('../src/studies/toji/plate/kyoto-sky.js').Season[]} */ (Object.keys(DAYS)), LIGHTS = /** @type {const} */ (['day', 'night']);
const SUN_RECT = [-800, -600, 800, 600];
/** A sun picture's numbers: one lit place, and the rest in shade. */
const SUN = {width: 4, height: 4, data: Uint8Array.from({length: 16}, (_, i) => i === 6 ? 200 : 0)};
const turn = () => new Promise(resolve => setTimeout(resolve, 5));

/** box.json as the baker writes it: a map and a calibration for every slot, a sun picture for every slot with a Sun or a Moon. */
function manifest() {
  const sh = Array.from({length: 9}, () => [.1, .1, .1]), code = {sh, scale: [1, 1, 1], split: [.5, .5, .5], knee: [1, 1, 1], max: [2, 2, 2]};
  const maps = {candle: {file: 'candle.avif', ...code}}, calibration = {};
  for (const season of SEASONS) {
    calibration[season] = {day: {}, night: {}};
    for (const light of LIGHTS) for (const slot of SKY_SLOTS[light]) {
      const name = roomSetName(season, light, slot);
      maps[name] = {file: `${name}.avif`, ...code};
      calibration[season][light][slot] = {exposure: 2, sheet: [.5, .5, .5], desk: [.1, .1, .1], matt: [.3, .3, .3], window: [.5, .5, .5], low: [.1, .1, .1], round: [.1, .1, .1], white: [1, 1, 1], curve: [1, 1, 1, 0], ...(light === 'day' ? {shojiUp: [.1, .1, .1], fall: [.1, 0, 0, 0, 0]} : {}),
        sun: skyOf(season, slot) ? {file: `${name}.sun.png`, rect: SUN_RECT, light: [3, 2, 1], over: [6, 5, 4], desk: [3, 2, 1]} : null};
    }
  }
  return {coords: {size: [4 * ROOM_PROBE_FACE_SIZE, 2 * ROOM_PROBE_FACE_SIZE]}, box: {min: [-1, -1, -1], max: [1, 1, 1]}, origin: [0, 0, 0], maps, calibration};
}

/** A probe with a graphics card and a network that are only there as far as it asks; a held file waits until `come` lets it through. */
function probe(t, box, {held = /** @type {(file: string) => boolean} */ (() => false), missing = /** @type {(file: string) => boolean} */ (() => false)} = {}) {
  const waiting = [], asked = [];
  t.mock.method(console, 'warn', () => {});
  t.mock.method(THREE.PMREMGenerator.prototype, 'fromEquirectangular', () => new THREE.WebGLRenderTarget(4, 4));
  const originals = ['fetch', 'createImageBitmap'].map(key => [key, globalThis[key]]);
  globalThis.fetch = /** @type {any} */ (async url => {
    const file = String(url).split('/').pop();
    asked.push(file);
    if (file === 'box.json') return {ok: true, json: async () => box};
    if (held(file)) await new Promise(resolve => waiting.push({file, resolve}));
    return {ok: !missing(file), status: 404, blob: async () => file, arrayBuffer: async () => Uint8Array.from(writePng(SUN.width, SUN.height, 1, SUN.data)).buffer};
  });
  globalThis.createImageBitmap = async file => file.endsWith('.sun.png') ? {width: SUN.width, height: SUN.height, close() {}} : {width: box.coords.size[0], height: box.coords.size[1], close() {}};
  t.after(() => { for (const [key, value] of originals) globalThis[key] = value; });
  const doc = {createElement: () => ({getContext: () => ({drawImage() {}, getImageData: (x, y, w, h) => ({data: new Uint8ClampedArray(w * h * 4).fill(255)})})})};
  const renderer = {getContext: () => ({isContextLost: () => false}), getRenderTarget: () => null, setRenderTarget() {}, render() {}};
  const room = createRoomProbe(renderer, doc, () => {});
  t.after(() => room.dispose());
  const draw = night => room.update(night, 1, 1, {x: 0, y: 100, z: 100}, [1, 1, 1]);
  return {room, asked, draw, come: async file => { for (const w of waiting.filter(w => w.file === file)) w.resolve(); await turn(); }};
}
const arrive = async () => { await turn(); await turn(); };

test('every slot of every season has its set in the shared format, and the old manifest has none', () => {
  const box = manifest();
  for (const season of SEASONS) for (const light of LIGHTS) for (const slot of SKY_SLOTS[light]) assert.ok(roomSet(box, season, light, slot), `${season} ${light} ${slot}`);
  const old = {maps: {'winter.day': {}}, calibration: {winter: {day: {exposure: 1}, night: {exposure: 1}}}};
  assert.equal(roomSet(old, 'winter', 'day', 'noon'), null);
  assert.equal(roomSet(old, 'winter', 'night', 'south'), null);
});

test('the next hour takes the place of the one on show only when its panorama and its sun picture have both come', async t => {
  const next = 'winter.day.dusk';
  const {room, asked, draw, come} = probe(t, manifest(), {held: file => file.startsWith(next)});
  room.select('winter', {day: 'noon', night: 'south'});
  await arrive();
  assert.equal(draw(false), true);
  assert.equal(room.shown(false).slot, 'noon');
  assert.deepEqual(asked.filter(file => file !== 'box.json').sort(), ['candle.avif', 'winter.day.noon.avif', 'winter.day.noon.sun.png', 'winter.moon.south.avif', 'winter.moon.south.sun.png']);
  assert.deepEqual(room.uniforms.uSun.value.toArray(), [6, 4, 2], 'light by the exposure');
  assert.deepEqual(room.uniforms.uSunRect.value.toArray(), [-800, -600, 1 / 1600, 1 / 1200]);
  assert.deepEqual(room.uniforms.uSunAt.value.toArray(), skyOf('winter', 'noon').toward);
  assert.equal(room.sunPlanes().length, 3);

  room.select('winter', {day: 'dusk', night: 'south'});
  assert.equal(room.settled(), false);
  await come(`${next}.avif`);
  assert.equal(draw(false), true, 'no falling back to the plainer room meanwhile');
  assert.equal(room.shown(false).slot, 'noon', 'the sun picture is still to come');
  await come(`${next}.sun.png`);
  assert.equal(draw(false), true);
  assert.equal(room.shown(false).slot, 'dusk');
  assert.deepEqual(room.uniforms.uSunAt.value.toArray(), skyOf('winter', 'dusk').toward);
  assert.equal(room.settled(), true);
});

test('by night the Moon goes the same way as the Sun, and a night without one has no sun picture', async t => {
  const {room, asked, draw} = probe(t, manifest());
  room.select('winter', {day: 'noon', night: 'south'});
  await arrive();
  assert.equal(draw(true), true);
  assert.deepEqual(room.uniforms.uSunAt.value.toArray(), skyOf('winter', 'south').toward);
  assert.deepEqual([room.uniforms.uSunPaper, room.uniforms.uSunDesk].map(u => u.value.toArray()), [[6, 5, 4], [3, 2, 1]]);
  assert.ok(room.uniforms.uPaperRest.value.x <= 1);
  const moonless = SKY_SLOTS.night.at(-1);
  room.select('winter', {day: 'noon', night: moonless});
  await arrive();
  assert.equal(draw(true), true);
  assert.equal(room.shown(true).slot, moonless);
  assert.deepEqual(room.uniforms.uSunPaper.value.toArray(), [0, 0, 0]);
  assert.equal(room.sunPlanes(), null);
  assert.ok(!asked.includes(`winter.moon.${moonless}.sun.png`));
});

test('where the sun does not come is told by the file\'s own numbers, whatever the browser makes of a picture', async t => {
  const {room, draw} = probe(t, manifest()); // its canvas gives every texel as lit, as Safari\'s may give a 0 as a 1 (png.js)
  room.select('winter', STEADY);
  await arrive();
  assert.equal(draw(false), true);
  assert.deepEqual(Array.from(room.uniforms.uSunMap.value.image.data), Array.from(SUN.data));
  assert.deepEqual(room.sunPlanes(), sunPlanes(SUN.data, SUN.width, SUN.height, SUN_RECT, skyOf('winter', STEADY.day).toward));
});

test('a slot that does not come leaves the one on show, and is not asked for again', async t => {
  const {room, asked, draw} = probe(t, manifest(), {missing: file => file === 'winter.day.dusk.sun.png'});
  room.select('winter', STEADY);
  await arrive();
  for (let i = 0; i < 3; i++) room.select('winter', {day: 'dusk', night: STEADY.night});
  await arrive();
  assert.equal(room.settled(), true);
  assert.equal(draw(false), true);
  assert.equal(room.shown(false).slot, STEADY.day);
  assert.equal(asked.filter(file => file === 'winter.day.dusk.avif').length, 1);
});

test('a manifest of the old format leaves the plainer room, without a throw', async t => {
  const box = manifest();
  box.calibration.winter = {day: {exposure: 1}, night: {exposure: 1}};
  const {room, draw} = probe(t, box);
  room.select('winter', STEADY);
  await arrive();
  assert.equal(draw(false), false);
  assert.equal(draw(true), false);
  assert.equal(room.settled(), true);
});

test('what is drawn for the sun takes in every caster over paper it reaches, at any height', () => {
  const width = 16, height = 12, data = new Uint8Array(width * height), [x0, z0, x1, z1] = SUN_RECT;
  for (let j = 2; j < 7; j++) for (let i = 9; i < 14; i++) data[j * width + i] = 255;
  for (const slot of SKY_SLOTS.day) {
    const toward = skyOf('winter', slot).toward, planes = sunPlanes(data, width, height, SUN_RECT, toward);
    const casters = [];
    for (let j = 2; j < 7; j++) for (let i = 9; i < 14; i++) for (const up of [0, 60, 200]) {
      const x = x0 + (i + .5) * (x1 - x0) / width, z = z0 + (j + .5) * (z1 - z0) / height;
      casters.push([x + toward[0] / toward[1] * up, z + toward[2] / toward[1] * up]);
    }
    for (const [x, z] of casters) for (const [nx, nz, past] of planes) assert.ok(nx * x + nz * z >= past, `${slot}: ${x}, ${z}`);
    const mesh = new Float32Array(3 * casters.length * PART_VERTEX.stride);
    casters.forEach(([x, z], k) => { for (let v = 0; v < 3; v++) mesh.set([x, 0, z], (3 * k + v) * PART_VERTEX.stride); });
    assert.deepEqual(stretchWithin(mesh, planes, 0), [0, 3 * casters.length], slot);
  }
  assert.equal(stretchWithin(new Float32Array(3 * PART_VERTEX.stride), sunPlanes(new Uint8Array(4), 2, 2, SUN_RECT, [0, 1, 0]), 60)[1], 0, 'a dark picture draws nothing');
});

test('the hour is the clock\'s unless the address pins it, and a visit opens by Kyoto\'s own day or night', () => {
  const noon = Date.parse('2027-01-15T12:00:00+09:00'), midnight = Date.parse('2027-01-15T00:00:00+09:00');
  assert.equal(skyMoment(`?at=${noon}`), noon);
  assert.equal(skyMoment('?at=2027-01-15T12:00:00%2B09:00'), noon);
  assert.equal(skyMoment('?at=steady'), null);
  assert.deepEqual(skyAt(null), STEADY);
  assert.ok(Math.abs(skyMoment('') - Date.now()) < 1000);
  assert.deepEqual(skyAt(noon), {day: 'noon', night: STEADY.night});
  assert.equal(opensAtNight(`?at=${noon}`), false);
  assert.equal(opensAtNight(`?at=${midnight}`), true);
  assert.equal(opensAtNight(`?at=${midnight}&night=0`), false);
  assert.equal(opensAtNight('?at=steady'), true);
});

test('the room behind the box is of the slot in hand, and the one on show stays until the next has decoded', async t => {
  const {window} = new JSDOM('<div id="stage"></div>'), waiting = new Map(), wanted = [];
  Object.defineProperty(window.HTMLImageElement.prototype, 'src', {configurable: true, set(url) { waiting.set(url, this); }});
  window.HTMLCanvasElement.prototype.getContext = () => null;
  const own = Object.getOwnPropertyDescriptor(globalThis, 'getComputedStyle');
  globalThis.getComputedStyle = window.getComputedStyle.bind(window);
  const host = window.document.querySelector('#stage');
  const backdrop = mountBackdrop(host, {night: false, motion: false, wardId: 'W_KITA', season: 'winter', sky: {day: 'dawn', night: 'east'},
    picture: async (season, light, slot) => { wanted.push(`${light}.${slot}`); return `${light}.${slot}`; }});
  t.after(() => { backdrop.destroy(); window.close(); if (own) Object.defineProperty(globalThis, 'getComputedStyle', own); else Reflect.deleteProperty(globalThis, 'getComputedStyle'); });
  const room = () => host.querySelector('.backdrop').dataset.room, settle = async url => { await turn(); waiting.get(url).onload(); await turn(); };
  backdrop.resize(1440, 809);
  await settle('day.dawn');
  assert.equal(room(), 'winter,false,dawn,wide');
  backdrop.setSky({day: 'morning', night: 'east'});
  await turn();
  assert.equal(room(), 'winter,false,dawn,wide', 'stays until the next is here');
  await settle('day.morning');
  assert.equal(room(), 'winter,false,morning,wide');
  wanted.length = 0;
  backdrop.setSky({day: 'morning', night: 'west'});
  await turn();
  assert.deepEqual(wanted, [], 'the other light\'s slot changes nothing on show');
});
