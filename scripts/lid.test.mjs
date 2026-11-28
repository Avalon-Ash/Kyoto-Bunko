// The lid's geometry and the pieces' pose numbers are written once (src/studies/toji/plate/lid.js, docs/adr/0029): the JS,
// the GLSL and the CPU mirror of the vertex motion all read it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LID} from '../src/studies/toji/plate/lid.js';
import {PLATE} from '../src/studies/toji/plate/vocab.js';
import {LID_HALF_X, LID_HALF_Z} from '../src/studies/toji/interaction.js';

const read = path => readFileSync(new URL(`../src/studies/toji/${path}`, import.meta.url), 'utf8');

test('lid: the JS sides read the table', () => {
  assert.equal(PLATE, LID.picture, 'PLATE is LID.picture');
  assert.deepEqual([LID_HALF_X, LID_HALF_Z], [LID.rim.halfW, LID.rim.halfH]);
});

test('lid: LID_GLSL holds the table exactly, as floats', async () => {
  const {LID_GLSL} = await import('../src/studies/toji/plate/three-pack.js');
  const value = name => {
    const m = LID_GLSL.match(new RegExp(`\\b${name}=(vec2\\(([^)]*)\\)|[^,;\\s]+)`));
    assert.ok(m, name);
    return m[2] ? m[2].split(',').map(Number) : Number(m[1]);
  };
  assert.deepEqual(value('LID_PICTURE'), [LID.picture.halfW, LID.picture.halfH]);
  assert.deepEqual(value('LID_RIM'), [LID.rim.halfW, LID.rim.halfH]);
  const floats = {
    LID_DOME: LID.dome, LID_SWELL: LID.swell, LID_FADE_FROM: LID.fade.from, LID_FADE_TO: LID.fade.to,
    LID_REST_PART: LID.rest.part, LID_REST_TREE: LID.rest.tree, LID_REST_MIST: LID.rest.mist,
    LID_STAND_FROM: LID.standUp[0], LID_STAND_TO: LID.standUp[1], LID_SLOPE_STEP: LID.slopeStep,
    LID_OPEN_LIFT: LID.open.lift, LID_OPEN_SLIDE: LID.open.slide, LID_PIVOT_Y: LID.pivotY,
  };
  for (const [name, v] of Object.entries(floats)) assert.equal(value(name), v, name);
  assert.match(LID_GLSL, /^#ifndef KYOTO_LID\b/, 'guarded, so a shader that includes it twice defines it once');
});

// Fence: these files held the lid's numbers before ADR 0029. They may name them (LID_*, LID.*), never spell them.
test('lid: no second copy of the lid in the shaders, the CPU mirror, the box, the cords or the taps', async () => {
  const {LID_GLSL} = await import('../src/studies/toji/plate/three-pack.js');
  const pack = read('plate/three-pack.js');
  const files = {
    'three-pack.js': pack, 'export-glb.js': read('plate/export-glb.js'), 'box.js': read('plate/box.js'),
    'three-renderer.js': read('plate/three-renderer.js'), 'interaction.js': read('interaction.js'),
  };
  /** @type {[RegExp, string][]} */
  const spelt = [
    [/vec2\(\s*360\.?0*\s*,\s*230\.?0*\s*\)/, 'picture 360x230'], [/\[\s*360\s*,\s*230\s*\]/, 'picture [360, 230]'],
    [/\/\s*370\b|\b370\s*\*\*|\/370\./, 'dome over the rim 370'], [/\/\s*240\b|\/240\./, 'dome over the rim 240'],
    [/\b3\.2\s*\*/, 'dome height 3.2'], [/\bSWELL\s*=\s*17\b|SWELL=17\./, 'swell 17'], [/-\s*44\.?\b/, 'fade 44'],
    [/\*\s*360\.(?!\d)/, 'opening lift 360'], [/\*\s*650\.?(?!\d)/, 'opening slide 650'], [/-48\.|\+ 48\b|- 48\b/, 'pivot 48'],
    [/smoothstep\(\.1,\.7,A\.y\)|smooth\(\.1, \.7/, 'stand-up range .1-.7'], [/eps\s*=\s*1\.5/, 'slope step 1.5'],
    [/\+\s*\.35\s*[+,]|B\.z\+\.35/, 'part rest .35'], [/B\.z\+\.6|\+ \.6 \+/, 'tree rest .6'], [/LID_HALF_X\s*=\s*370/, 'rim 370 for taps'],
  ];
  for (const [name, src] of Object.entries(files)) for (const [re, what] of spelt) assert.doesNotMatch(src, re, `${name}: ${what}`);
  assert.doesNotMatch(read('plate/three-pack.js'), /\bDOME_GLSL\b/, 'the dead DOME_GLSL is gone');
  assert.ok(LID_GLSL.length > 0);
});

test('lid: every vertex chunk that moves with the lid uses the one pose template', async () => {
  const pack = await import('../src/studies/toji/plate/three-pack.js');
  const chunks = ['PART_MOTION_GLSL', 'TREE_LIMB_MOTION_GLSL', 'TREE_STAMP_MOTION_GLSL', 'BOX_MOTION_GLSL', 'BOX_GROUND_GLSL', 'BOX_GROUND_DEPTH_GLSL', 'MAKIE_MIST_VERT_GLSL'];
  for (const name of chunks) {
    assert.ok(pack[name], name);
    assert.match(pack[name], /uOpening\*LID_OPEN_LIFT/, `${name}: opens by LID_OPEN_LIFT`);
    assert.match(pack[name], /vec3\(0\.,LID_PIVOT_Y,0\.\)/, `${name}: leans about LID_PIVOT_Y`);
  }
});
