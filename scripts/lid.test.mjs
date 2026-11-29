// The lid's geometry and the pieces' pose numbers are written once (src/studies/toji/plate/lid.js, docs/adr/0029): the JS,
// the GLSL and the CPU mirror of the vertex motion all read it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LID} from '../src/studies/toji/plate/lid.js';
import {PLATE} from '../src/studies/toji/plate/vocab.js';
import {LID_HALF_X, LID_HALF_Z} from '../src/studies/toji/interaction.js';

const read = path => readFileSync(new URL(`../src/studies/toji/${path}`, import.meta.url), 'utf8');
/** Source without comments: the fence looks at code only. */
const code = src => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
/** A number in any spelling JS or GLSL may use (360, 360., 360.0; .35, 0.35, 0.350), and not the start of another number. */
const N = v => {
  const [whole, frac = ''] = String(Math.abs(v)).split('.');
  return `(?<![\\d.])${whole === '0' ? '0?' : whole}${frac ? `\\.${frac}0*` : '(?:\\.0*)?'}(?![\\d.])`;
};
const re = (...parts) => new RegExp(parts.join(''));
const {picture: pic, rim} = LID;
/** @type {[RegExp, string][]} The lid's numbers as the files spelt them before ADR 0029, and their equivalents. */
const LID_LITERALS = [
  [re('vec2\\(\\s*', N(pic.halfW), '\\s*,\\s*', N(pic.halfH), '\\s*\\)'), 'picture as a vec2'],
  [re('\\[\\s*', N(pic.halfW), '\\s*,\\s*', N(pic.halfH), '\\s*\\]'), 'picture as an array'],
  [re('halfW:\\s*', N(pic.halfW), '\\s*,\\s*halfH:\\s*', N(pic.halfH)), 'picture as an object'],
  [re('/\\s*', N(rim.halfW)), 'over the rim (x)'], [re('/\\s*', N(rim.halfH)), 'over the rim (z)'],
  [re('LID_HALF_[XZ]\\s*=\\s*\\d'), 'rim for taps'], [re('hx:\\s*', N(rim.halfW)), 'rim of the box top'],
  [re(N(LID.dome), '\\s*\\*'), 'dome height'], [re('SWELL\\s*=\\s*', N(LID.swell)), 'swell'],
  [re('(?:HALF|PICTURE)[^,()]*-\\s*', N(LID.fade.from)), 'fade from'], [re('(?:HALF|PICTURE)[^,()]*-\\s*', N(LID.fade.to)), 'fade to'],
  [re('uOpening\\s*\\*\\s*', N(LID.open.lift)), 'opening lift'], [re('uOpening\\s*\\*\\s*', N(LID.open.slide)), 'opening slide'],
  [re('vec3\\(\\s*0?\\.?0*\\s*,\\s*-\\s*', N(-LID.pivotY)), 'pivot in GLSL'], [re('[+-]\\s*', N(-LID.pivotY)), 'pivot in JS'],
  [re('smooth(?:step)?\\(\\s*', N(LID.standUp[0]), '\\s*,\\s*', N(LID.standUp[1]), '\\s*,\\s*A(?:\\.y|\\[1\\])'), 'stand-up range (of the stand state A.y; other .1-.7 ramps are not this)'],
  [re('\\beps\\s*=\\s*', N(LID.slopeStep)), 'slope step'],
  [re('(?:B\\.z|B\\[2\\])\\s*\\+\\s*', N(LID.rest.part)), 'part / mist rest'], [re('(?:B\\.z|B\\[2\\])\\s*\\+\\s*', N(LID.rest.tree)), 'tree rest'],
];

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
  const files = {
    'three-pack.js': read('plate/three-pack.js'), 'export-glb.js': read('plate/export-glb.js'), 'box.js': read('plate/box.js'),
    'three-renderer.js': read('plate/three-renderer.js'), 'interaction.js': read('interaction.js'),
  };
  for (const [name, src] of Object.entries(files)) {
    for (const [re, what] of LID_LITERALS) assert.doesNotMatch(code(src), re, `${name}: ${what}`);
  }
  assert.doesNotMatch(files['three-pack.js'], /\bDOME_GLSL\b/, 'the dead DOME_GLSL is gone');
});

// The fence itself: it must catch the old spellings and the equivalent ones a later edit might write, and must not trip
// on comments or on a different number that starts with the same digits.
test('lid: the fence catches equivalent spellings and lets other numbers and comments pass', () => {
  const caught = [
    'const vec2 K_HALF=vec2(360.,230.);', 'const HALF = [360, 230]', 'PLATE = {halfW: 360, halfH: 230}',
    'p.y+=uOpening*360.;', 'p.y+=uOpening*360;', 'p.z-=uOpening * 650.0;', 'vec3 centre=vec3(0.,-48.,0.);', 'vec3(0., -48, 0.)',
    'c.anchor[1] + 48', 'tilt[7] * z - 48', 'smoothstep(.1,.7,A.y)', 'smoothstep(0.1, 0.7, A.y)', 'smooth(.1, .7, A[1])',
    'float eps=1.5;', 'eps = 1.50', '3.2*(1.-(p.x/370.)', '(px / 370) ** 2', '(pz / 240.0) ** 2', 'LID_HALF_X=370', 'LID_HALF_Z = 240',
    'hx: 370, hz: 240', 'K_SWELL=17.;', 'SWELL = 17', 'smoothstep(K_HALF-44.,K_HALF-6.,abs(c))', 'smooth(HALF[0] - 44, HALF[0] - 6, x)',
    'gy+B.z+.35,foot', 'gy + B[2] + 0.35 +', 'gy+B.z+.6,foot', 'gy + B[2] + .6 +',
  ];
  const passed = ['// the box leans about -48 on its centre line', '/* opening 360 */', 'SWELL = 17.5', 'smoothstep(.1,.7,Ht)','p.y+=uOpening*3600.;', 'eps = 1.25', 'x / 3700'];
  for (const text of caught) assert.ok(LID_LITERALS.some(([re]) => re.test(code(text))), `not caught: ${text}`);
  for (const text of passed) assert.ok(!LID_LITERALS.some(([re]) => re.test(code(text))), `caught by mistake: ${text}`);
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
