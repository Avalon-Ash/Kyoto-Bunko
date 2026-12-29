// UI renewal regressions (docs/archive/2026-12-21-UI_RENEWAL_ARCHITECTURE.md §6). Written by the main agent; implementers must not edit.
import test from 'node:test';
import assert from 'node:assert/strict';
import {particleSpecs, moteKind, random, onStage, openingOnStage, sheetMatrix} from '../src/studies/toji/backdrop.js';
import {ortho, lookAt, multiply, project} from '../src/studies/toji/geometry.js';
import {EYE, TARGET, NEAR, FAR} from '../src/studies/toji/plate/camera.js';
import {viewBox} from '../src/studies/toji/view.js';
import {SHOIN} from '../src/studies/toji/plate/room.js';
import {buildBox, BOX_VERTEX, PAPER_Y} from '../src/studies/toji/plate/box.js';
import {PLATES, preparePlate} from '../src/studies/toji/plate/parts.js';

/** Same camera as renderer.js cameraMatrix (which node cannot import without Vite), in its own words: three matrices of geometry.js. */
const cameraMatrix = (width, height) => { const v = viewBox(width / height); return multiply(ortho(v.left, v.right, v.bottom, v.top, NEAR, FAR), lookAt(EYE, TARGET)); };
const STAGES = [[375, 640], [390, 700], [320, 420], [768, 900], [1280, 760], [1440, 820], [1024, 280]];
// The plate renderer (three.js and the still picture) draws the box and, standing on its lid, the pieces of each ward.
// (Until 2026-12-25 this held the hull the backdrop's mist kept clear of; the mist is gone, and what is left to hold is that the box is in the frame.)
test('the home view holds the whole box and every relief piece of all eleven plates, on every stage', () => {
  const box = buildBox(), vertices = [], {stride, position} = BOX_VERTEX;
  for (let i = 0; i < box.total; i++) vertices.push(['box', i, ...box.data.slice(i * stride + position, i * stride + position + 3)]);
  for (const ward of Object.keys(PLATES)) {
    for (const {relief} of preparePlate(PLATES[ward]()).parts) {
      if (!relief) continue;
      const [x, z, rw, rh] = relief.rect, top = relief.rise + Math.max(...relief.layers.map(([, , lift]) => lift));
      for (const px of [x, x + rw]) for (const pz of [z, z + rh]) for (const y of [0, top]) vertices.push([ward, vertices.length, px, y, pz]);
    }
  }
  for (const ward of Object.keys(PLATES)) assert.ok(vertices.some(([owner]) => owner === ward), `${ward} has pieces to check`);
  for (const [w, h] of [...STAGES, [844, 291], [2560, 989], [3440, 800]]) {
    const m = cameraMatrix(w, h);
    for (const [ward, index, x, y, z] of vertices) assert.ok(project(m, [x, y, z]).slice(0, 2).every(v => Math.abs(v) <= 1), `${ward} vertex ${index} at ${w}x${h}`);
  }
});

test('the backdrop finds a point of the room where the camera does, and the sheet\'s plane with it', () => {
  const {at: [x, z], half: [w, h]} = SHOIN.sheet;
  for (const [width, height] of STAGES) {
    const m = cameraMatrix(width, height), [a, b, c, d, e, f] = sheetMatrix(width, height);
    for (const [u, v] of [[0, 0], [2 * w, 0], [2 * w, 2 * h], [300, 700]]) {
      const point = [x - w + u, PAPER_Y, z - h + v], [nx, ny] = project(m, point), seen = [(nx + 1) / 2 * width, (1 - ny) / 2 * height];
      for (const [px, py] of [onStage(width, height, point), [a * u + c * v + e, b * u + d * v + f]]) assert.ok(Math.hypot(px - seen[0], py - seen[1]) < .01, `${width}x${height}: ${point}`);
    }
  }
});

test('what floats keeps to the garden: the open stretch of the window, above the sill and off the desk', () => {
  for (const [width, height] of STAGES) {
    const opening = openingOnStage(width, height);
    assert.ok(opening, `${width}x${height}`);
    const {left, top, width: w, height: h, outline: [near, far]} = opening, {z, open, sill, deep} = SHOIN.window;
    assert.ok(left >= 0 && top === 0 && left + w <= width && h <= height);
    assert.ok(Math.abs(left - Math.max(0, near[0])) < 1e-6 && far[0] > near[0]);
    // Neither the shoji's far edge nor the post's near one is crossed: as the page looks in from the right, those are what stands furthest into the opening.
    for (const at of [z, z - deep]) { assert.ok(near[0] >= onStage(width, height, [open[0], PAPER_Y + sill, at])[0] - 1e-6); assert.ok(far[0] <= onStage(width, height, [open[1], PAPER_Y + sill, at])[0] + 1e-6); }
    for (const [i, foot] of [near, far].entries()) assert.ok(foot[1] < onStage(width, height, [open[i], PAPER_Y, z])[1], 'over where the desk ends');
  }
});

test('the seeded numbers are the same every time', () => {
  const a = random(3), b = random(3);
  for (let i = 0; i < 50; i++) { const v = a(); assert.equal(v, b()); assert.ok(v >= 0 && v < 1); }
});

test('motes: each season has its own, what falls comes from above and what rises from below, in bounded numbers', () => {
  const RISING = ['night', 'firefly'];
  assert.deepEqual([moteKind(false, null), moteKind(true, null)], [null, 'night']);
  assert.deepEqual(/** @type {const} */ (['spring', 'summer', 'autumn', 'winter']).map(season => moteKind(true, season)), ['petal', 'firefly', 'leaf', 'snow']);
  assert.deepEqual(/** @type {const} */ (['spring', 'summer', 'autumn', 'winter']).map(season => moteKind(false, season)), ['petal', null, 'leaf', 'snow'], 'nothing in the garden on a summer\'s day');
  for (const [w, h] of STAGES) for (const kind of /** @type {const} */ (['night', 'petal', 'firefly', 'leaf', 'snow'])) {
    const motes = particleSpecs(w, h, kind);
    assert.ok(motes.length >= 16 && motes.length <= 32, `${w}x${h} ${motes.length}`);
    for (const m of motes) {
      assert.ok(RISING.includes(kind) ? m.travel < 0 && m.y >= h * .45 : m.travel > 0 && m.y <= h * .4, kind);
      assert.ok(kind === 'snow' || RISING.includes(kind) ? m.spin === 0 : Math.abs(m.spin) >= 180, kind);
      assert.ok(m.x >= 0 && m.x <= w && m.duration >= 14000 && m.duration <= 28000 && m.delay <= 0 && -m.delay <= m.duration);
      assert.ok(m.peak > 0 && m.peak <= 1 && m.size > 0 && m.size <= 14);
    }
  }
  assert.deepEqual(particleSpecs(375, 698, 'night'), particleSpecs(375, 698, 'night'));
});
