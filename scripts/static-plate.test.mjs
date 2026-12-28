// The still pictures the cabinet shows where three.js cannot run (src/studies/toji/plate/static-plate.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {pictureLayout, REF_W as refW, REF_H as refH, ROOM_REF, ROOM_HEAD, SHADOW_REF} from '../src/studies/toji/plate/static-layout.js';
import {setSeason, loadSeason, wardSeason} from '../src/studies/toji/plate/season.js';
import {SEASONS} from '../src/data/events/seasons.ts';
import {LANDMARK_STUDIES} from '../src/studies/toji/landmarks.js';
import {BASE_HALF, HOME_RISE, viewBox} from '../src/studies/toji/view.js';
import {multiply, lookAt, ortho, project} from '../src/studies/toji/geometry.js';
import {EYE, TARGET, NEAR, FAR} from '../src/studies/toji/plate/camera.js';
import {BOX_WALLS, PAPER_Y} from '../src/studies/toji/plate/box.js';
import {ROOM} from '../src/studies/toji/plate/room.js';

const DIR = new URL('../src/studies/toji/plate/static/', import.meta.url);

const homeW = BASE_HALF.w * 2, homeH = BASE_HALF.h * 2;

test('on a stage of a pixel a unit a picture has its own size, its middle on the camera\'s target, HOME_RISE under the stage\'s', () => {
  const l = pictureLayout(homeW, homeH);
  assert.deepEqual([l.width, l.height, l.left + refW / 2, l.top + refH / 2].map(v => Math.round(v * 1e6) / 1e6), [refW, refH, homeW / 2, homeH / 2 + HOME_RISE]);
  assert.ok(l.left >= 0 && l.top >= 0 && l.left + refW <= homeW && l.top + refH <= homeH, 'all of it in the home view: plate-fallback-shots.mjs takes it from there');
  // Twice as large on screen: twice the pixels.
  const big = pictureLayout(homeW * 2, homeH * 2);
  assert.deepEqual([big.width, big.height].map(Math.round), [refW * 2, refH * 2]);
});

test('the picture lands where the camera puts the plate, at any canvas shape, zoom and pan', () => {
  // The three.js canvas shows view-box (zoom, pan) of the camera plane; a picture covers a box of its own on it: a plate's, or the room's.
  // A point of the plate must therefore sit at the same CSS pixel in the picture's layout and in the camera's own projection.
  const view = lookAt(EYE, TARGET);
  for (const [w, h, zoom, cx, cy] of [[375, 300, 1, 0, 0], [375, 700, 1, 0, 0], [1440, 820, 1, 0, 0], [800, 800, 2, 60, -30], [320, 420, 3, -90, 40]]) {
    const v = viewBox(w / h, zoom, cx, cy), matrix = multiply(ortho(v.left, v.right, v.bottom, v.top, NEAR, FAR), view);
    for (const box of [{w: refW, h: refH, y: 0}, ROOM_REF.wide, ROOM_REF.tall]) for (const point of [[0, 0, 0], [-370, 0, 240], [370, -94, -240], [72, 241, 25]]) {
      const [nx, ny] = project(matrix, point), screen = [(nx + 1) / 2 * w, (1 - ny) / 2 * h];
      // (The matrices are float32, hence the tolerance.) The reference picture holds the same point at a pixel of its own: the camera plane box of the reference frame.
      const l = pictureLayout(w, h, zoom, cx, cy, box), ref = project(multiply(ortho(-box.w / 2, box.w / 2, box.y - box.h / 2, box.y + box.h / 2, NEAR, FAR), view), point);
      const placed = [l.left + (ref[0] + 1) / 2 * l.width, l.top + (1 - ref[1]) / 2 * l.height];
      assert.ok(Math.hypot(placed[0] - screen[0], placed[1] - screen[1]) < .01, `${w}x${h} zoom ${zoom}: ${point}`);
    }
  }
});

test('the picture of the room for a stage\'s shape reaches past its edges and up behind the head, in the home view and in any close-up', () => {
  for (const [w, h] of [[375, 713], [390, 700], [320, 540], [768, 933], [1000, 1000], [1280, 924], [1440, 809], [2560, 989], [932, 331], [844, 291], [915, 313], [667, 277], [568, 222], [400, 302], [320, 470]]) {
    const {left, top, width, height} = pictureLayout(w, h, 1, 0, 0, ROOM_REF[w >= h ? 'wide' : 'tall']); // a close-up stays within the home view (view.js panLimit)
    assert.ok(left <= 1e-6 && top <= -ROOM_HEAD.head + 1e-6 && left + width >= w - 1e-6 && top + height >= h - 1e-6, `${w}x${h}: ${[left, top, width, height].map(Math.round)}`);
  }
});

/** The season the wards' own pictures are of (plate-env.mjs studyUrl); by day the light of every other season is its own. */
const OWN_SEASON = 'autumn', OTHER_DAYS = SEASONS.filter(season => season !== OWN_SEASON);

test('the shadow under every still picture: one by night and one a season by day, see-through, covering SHADOW_REF', () => {
  const lights = ['day', 'night', ...OTHER_DAYS.map(season => `${season}.day`)];
  assert.deepEqual(readdirSync(DIR).filter(name => name.startsWith('shadow')).sort(), lights.map(light => (light.includes('.') ? `shadow-${light}.webp` : `shadow.${light}.webp`)).sort());
  for (const light of lights) {
    const file = readFileSync(new URL(light.includes('.') ? `shadow-${light}.webp` : `shadow.${light}.webp`, DIR));
    assert.ok(file.length <= 20 * 1024, `${light}: ${file.length} bytes`);
    assert.ok(file[20] & 0x10, `${light}: has an alpha channel`);
    const w = (file[24] | file[25] << 8 | file[26] << 16) + 1, h = (file[27] | file[28] << 8 | file[29] << 16) + 1;
    assert.ok(Math.abs(w / h - SHADOW_REF.w / SHADOW_REF.h) < .01, `${light}: ${w}x${h}`);
  }
  // Laid with its own reference box it stays centred on the plate's picture.
  const plate = pictureLayout(1440, 809), shadow = pictureLayout(1440, 809, 1, 0, 0, SHADOW_REF);
  assert.ok(Math.abs(plate.left + plate.width / 2 - shadow.left - shadow.width / 2) < 1e-6 && Math.abs(plate.top + plate.height / 2 - shadow.top - shadow.height / 2) < 1e-6);
});

test('the picture of the shadow reaches past the end of the longest one: the lid\'s corners as the candle throws them on the paper', () => {
  const view = lookAt(EYE, TARGET), {w, h} = SHADOW_REF, frame = multiply(ortho(-w / 2, w / 2, -h / 2, h / 2, NEAR, FAR), view), {halfW, halfH, top} = BOX_WALLS.lid, {at: [x, y, z], flame} = ROOM.candle;
  // From the lowest and nearest the flame reaches: that throws them furthest.
  for (const i of [-1, 1]) for (const k of [-1, 1]) {
    const t = (y - flame - PAPER_Y) / (y - flame - top), thrown = [x + (i * halfW - x) * t, PAPER_Y, z + (k * halfH - z) * t];
    assert.ok(project(frame, thrown).slice(0, 2).every(v => Math.abs(v) < 1), `${thrown.map(Math.round)}`);
  }
});

test('every ward has a day and a night picture, a day picture of every other season, and a night one of each it has a plate for: transparent webp, each within 150 KB, and the set of any one season within 2.5 MB', async () => {
  const changed = new Set(); // <ward>-<season> where the season changes the ward
  for (const season of SEASONS) {
    setSeason(season); await loadSeason();
    for (const ward of Object.keys(LANDMARK_STUDIES)) if (wardSeason(ward)) changed.add(`${ward}-${season}`);
  }
  setSeason(null);
  const files = readdirSync(DIR).filter(name => name.endsWith('.webp') && !name.startsWith('shadow')).sort();
  const wards = Object.keys(LANDMARK_STUDIES), has = new Set([...wards.flatMap(ward => [`${ward}.day`, `${ward}.night`, ...OTHER_DAYS.map(season => `${ward}-${season}.day`)]), ...[...changed].map(ward => `${ward}.night`)]);
  assert.deepEqual(files, [...has].map(name => `${name}.webp`).sort());
  const sizeOf = name => statSync(new URL(name, DIR)).size;
  for (const name of files) {
    const size = sizeOf(name), head = readFileSync(new URL(name, DIR)).subarray(0, 32);
    assert.ok(size <= 150 * 1024, `${name}: ${size} bytes`);
    assert.equal(head.subarray(0, 4).toString(), 'RIFF');assert.equal(head.subarray(8, 12).toString(), 'WEBP');
    assert.equal(head.subarray(12, 16).toString(), 'VP8X', `${name}: extended webp`);
    assert.ok(head[20] & 0x10, `${name}: has an alpha channel`);
    // Canvas size minus one, 24 bits each: the reference frame.
    assert.equal((head[24] | head[25] << 8 | head[26] << 16) + 1, refW);assert.equal((head[27] | head[28] << 8 | head[29] << 16) + 1, refH);
  }
  // A visit is in one season, so a seasonal picture stands in for its ward's own and is not added to it.
  for (const season of SEASONS) {
    const total = wards.flatMap(ward => ['day', 'night'].map(light => sizeOf(`${has.has(`${ward}-${season}.${light}`) ? `${ward}-${season}` : ward}.${light}.webp`))).reduce((a, b) => a + b, 0);
    assert.ok(total <= 2.5 * 1024 * 1024, `${season}: ${total} bytes`);
  }
});
