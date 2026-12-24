// The mist never drifts behind what is read over it (issue 2, P2): the ward caption with its two arrows, and the era panel.
import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinetKeepout, layoutBands} from '../src/studies/toji/backdrop.js';
import {lookAt, multiply, ortho} from '../src/studies/toji/geometry.js';
import {EYE, TARGET, NEAR, FAR} from '../src/studies/toji/plate/camera.js';
import {viewBox} from '../src/studies/toji/view.js';
import {WARD_ART, wardSeed} from '../src/studies/toji/ward-art.js';

// Stage size, then the caption with its arrows and the era panel, as measured on the home at 375x812, 540x1090, 1440x900 and 844x390.
// The rule under test holds for any boxes; these only make sure it is tried on shapes that occur.
/** @param {number} left @param {number} top @param {number} right @param {number} bottom */
const box = (left, top, right, bottom) => ({left, top, right, bottom});
const HOMES = [
  {w: 375, h: 713, avoid: [box(65, 55, 310, 136), box(211, 577, 359, 703)]},
  {w: 540, h: 991, avoid: [box(113, 10, 427, 78), box(376, 855, 524, 981)]},
  {w: 1440, h: 809, avoid: [box(561, 28, 879, 121), box(1198, 671, 1410, 799)]},
  {w: 844, h: 291, avoid: [box(18, 6, 561, 78), box(602, 153, 814, 281)]},
];
const layouts = () => HOMES.flatMap(({w, h, avoid}) => {
  const v = viewBox(w / h), keep = cabinetKeepout(multiply(ortho(v.left, v.right, v.bottom, v.top, NEAR, FAR), lookAt(EYE, TARGET)), w, h);
  return Object.keys(WARD_ART).map(ward => ({name: `${ward} ${w}x${h}`, w, h, avoid, bands: layoutBands(w, h, keep, wardSeed(ward), avoid)}));
});

test('no band reaches the controls anywhere in its drift', () => {
  for (const {name, avoid, bands} of layouts()) for (const b of bands) for (const c of avoid) {
    const apart = b.y + b.h / 2 <= c.top || b.y - b.h / 2 >= c.bottom || b.x1 + b.drift <= c.left || b.x0 - b.drift >= c.right;
    assert.ok(apart, `${name}: band at y ${Math.round(b.y)} runs behind ${JSON.stringify(c)}`);
  }
});

test('making room moves the mist, it does not clear the stage of it', () => {
  for (const {name, h, bands} of layouts()) {
    if (h > 400) assert.ok(bands.length >= 3, `${name} keeps ${bands.length} bands`);
    for (const [i, a] of bands.entries()) for (const b of bands.slice(i + 1)) {
      const apart = Math.abs(a.y - b.y) > (a.h + b.h) / 2 || a.x1 + a.drift < b.x0 - b.drift || b.x1 + b.drift < a.x0 - a.drift;
      assert.ok(apart, `${name}: two bands touch`);
    }
  }
});
