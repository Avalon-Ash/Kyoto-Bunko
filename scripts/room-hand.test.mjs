// Tests for the visitor's hand candle on the room behind the box (src/studies/toji/plate/room-hand.js; docs/adr/0054).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'vite';
import {BOX_WALLS, PAPER_Y} from '../src/studies/toji/plate/box.js';
import {EYE, TARGET} from '../src/studies/toji/plate/camera.js';
import {GROUND_SHADOW_FRAG_GLSL, READ_HOLD_GLSL, SHUT_OUT_GLSL} from '../src/studies/toji/plate/ground-shadow.js';
import {CANDLESTICK, ROOM, SHOIN} from '../src/studies/toji/plate/room.js';
import {ROOM_REF} from '../src/studies/toji/plate/static-layout.js';
import {DEVELOP_GLSL, glslFloat} from '../src/studies/toji/plate/three-pack.js';
import {
  FLAME_WIDENS, LATTICE, ROOM_HAND_VERT_GLSL, SHEET_FAR_Z,
  buildRoomHandFragment, deskColorFor, handLampPosition,
} from '../src/studies/toji/plate/room-hand.js';
import {normalize, subtract} from '../src/studies/toji/geometry.js';

const bare = JSON.parse(readFileSync(new URL('../src/studies/toji/plate/room/bare.json', import.meta.url), 'utf8'));
const VIEW_TO_EYE = normalize(subtract(EYE, TARGET));

test('handLampPosition: matches the paper formula on the sheet and never crosses past the sheet far edge or window', () => {
  const paperFormula = (x, z) => [
    x + VIEW_TO_EYE[0] / VIEW_TO_EYE[1] * PAPER_Y,
    ROOM.lamp.height,
    z + VIEW_TO_EYE[2] / VIEW_TO_EYE[1] * PAPER_Y,
  ];
  for (const [x, z] of [[0, 0], [-200, 120], [320, -150], [-400, -250], [180, 340]]) {
    const expected = paperFormula(x, z);
    assert.ok(expected[2] >= SHEET_FAR_Z, `test point (${x}, ${z}) should lie on the sheet side of SHEET_FAR_Z`);
    const got = handLampPosition(x, z);
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(got[k] - expected[k]) < 1e-9, `coord ${k} at (${x}, ${z})`);
  }
  for (const z of [-400, -600, -900, -1500, -3000]) {
    const [, ly, lz] = handLampPosition(-300, z);
    assert.ok(lz >= SHEET_FAR_Z, `lamp z=${lz} must not cross SHEET_FAR_Z=${SHEET_FAR_Z}`);
    assert.ok(lz > SHOIN.window.z, `lamp z=${lz} must stay in front of SHOIN.window.z=${SHOIN.window.z}`);
    assert.ok(ly >= ROOM.lamp.height, `lamp y=${ly} must never dip below ROOM.lamp.height`);
  }
  const [, highY] = handLampPosition(-300, -1200);
  assert.ok(highY > ROOM.lamp.height + 100, 'lamp rises once the sight line hits past the window plane');
});

test('handLampPosition: moves continuously along a line from the desk onto the window without jumping', () => {
  const steps = 400;
  const from = [120, 300], to = [-680, -1300];
  const stepSpan = Math.hypot(to[0] - from[0], to[1] - from[1]) / steps;
  // Worst-case Lipschitz slope is along the window plane: sqrt((vx/vz)^2 + (vy/vz)^2) + horizontal motion, well under 2x stepSpan.
  const limit = stepSpan * 2;
  let prev = handLampPosition(from[0], from[1]);
  let maxJump = 0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const cur = handLampPosition(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t);
    const jump = Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]);
    maxJump = Math.max(maxJump, jump);
    assert.ok(jump <= limit, `step ${i}: jump ${jump.toFixed(3)} exceeded ${limit.toFixed(3)}`);
    assert.ok(cur[2] > SHOIN.window.z, `step ${i}: z=${cur[2]} went behind window`);
    prev = cur;
  }
  assert.ok(maxJump > 0, 'lamp actually moved');
});

test('buildRoomHandFragment: pulls every geometry, room and bare.json constant from its source of truth', () => {
  const frag = buildRoomHandFragment(bare);
  assert.ok(frag.includes(SHUT_OUT_GLSL), 'reuses shutOut from ground-shadow.js');
  assert.ok(frag.includes(READ_HOLD_GLSL), 'reuses readHold from ground-shadow.js');
  assert.ok(frag.includes(DEVELOP_GLSL), 'reuses DEVELOP_GLSL from three-pack.js');
  assert.equal((frag.match(/\buniform\s+vec4\s+uProbeCurve\b/g) ?? []).length, 1, 'uProbeCurve declared once');

  // Room, box and model constants match their tables.
  assert.ok(frag.includes(`LAMP_SPREAD=${glslFloat(ROOM.lamp.spread)}`));
  assert.ok(frag.includes(`HAND_FLAME=${glslFloat(ROOM.hand.flame)}`));
  assert.ok(frag.includes(`FLAME_WIDENS=${glslFloat(FLAME_WIDENS)}`));
  assert.ok(frag.includes(`PAPER_Y=${glslFloat(PAPER_Y)}`));
  assert.ok(frag.includes(`WINDOW_Z=${glslFloat(SHOIN.window.z)}`));
  assert.ok(frag.includes(`BODY_HALF=vec2(${glslFloat(BOX_WALLS.body.halfW)},${glslFloat(BOX_WALLS.body.halfH)})`));
  assert.ok(frag.includes(`LID_HALF=vec2(${glslFloat(BOX_WALLS.lid.halfW)},${glslFloat(BOX_WALLS.lid.halfH)})`));
  assert.ok(frag.includes(`BODY_FOOT=${glslFloat(BOX_WALLS.body.foot)}`));
  assert.ok(frag.includes(`BODY_TOP=${glslFloat(BOX_WALLS.body.top)}`));
  assert.ok(frag.includes(`LID_FOOT=${glslFloat(BOX_WALLS.lid.foot)}`));
  assert.ok(frag.includes(`LID_TOP=${glslFloat(BOX_WALLS.lid.top)}`));
  assert.ok(frag.includes(`CANDLE_STAND=${glslFloat(SHOIN.stand)}`));
  assert.ok(frag.includes(`STICK_COUNT=${CANDLESTICK.length}`));
  assert.ok(frag.includes(`PLANE_COUNT=${bare.planes.length}`));
  assert.ok(frag.includes(`LATTICE_STEPS=${LATTICE.steps}`));
  assert.ok(frag.includes(`LATTICE_THICK=${glslFloat(LATTICE.thick)}`));
  assert.ok(frag.includes(`LATTICE_CLEAR=${glslFloat(LATTICE.clear)}`));
  assert.ok(frag.includes(`SHOJI_Z=${glslFloat(bare.shoji.z)}`));
  assert.ok(frag.includes(`SHOJI_RIGHT=${glslFloat(bare.shoji.right)}`));
  assert.ok(frag.includes(`SHOJI_FOOT=${glslFloat(bare.shoji.foot)}`));
  for (const f of bare.finishes) {
    if (f.alpha !== undefined) assert.ok(frag.includes(glslFloat(f.alpha)), `finish alpha ${f.alpha}`);
    if (f.ior !== undefined) assert.ok(frag.includes(glslFloat(f.ior)), `finish ior ${f.ior}`);
    if (f.share !== undefined) assert.ok(frag.includes(glslFloat(f.share)), `finish share ${f.share}`);
  }

  // Perturbing bare changes the emitted GLSL (not hardcoded).
  const altered = structuredClone(bare);
  altered.shoji.right = -321.987;
  altered.finishes[2].ior = 1.6123;
  const altFrag = buildRoomHandFragment(altered);
  assert.ok(altFrag.includes('SHOJI_RIGHT=-321.987'));
  assert.ok(altFrag.includes('1.6123'));
  assert.ok(!frag.includes('-321.987'));
});

test('room-hand shaders: free of GLSL ES 3.00 reserved identifiers and structurally balanced', () => {
  const frag = buildRoomHandFragment(bare);
  const stripComments = src => src.replace(/\/\/[^\n]*/g, '');
  for (const [name, src] of [['vert', ROOM_HAND_VERT_GLSL], ['frag', frag]]) {
    const code = stripComments(src);
    for (const word of ['half', 'flat', 'sample', 'smooth', 'common', 'filter', 'input', 'output']) {
      assert.doesNotMatch(code, new RegExp(`\\b${word}\\b`), `${name}: reserved GLSL ES 3.00 identifier "${word}"`);
    }
    const count = ch => [...code].filter(c => c === ch).length;
    assert.equal(count('{'), count('}'), `${name}: unmatched braces`);
    assert.equal(count('('), count(')'), `${name}: unmatched parens`);
    assert.equal(count('['), count(']'), `${name}: unmatched brackets`);
  }
});

test('ground-shadow: keeps SHOIN.desk as the default desk colour when the room layer is absent, and zeroes it when shown', () => {
  assert.match(GROUND_SHADOW_FRAG_GLSL, /uniform\s+vec3\s+uSheetColor\s*,\s*uDeskColor\b/);
  assert.doesNotMatch(GROUND_SHADOW_FRAG_GLSL, /\bDESK_COLOR\b/);
  assert.deepEqual(deskColorFor(0), SHOIN.desk);
  assert.deepEqual(deskColorFor(1), [0, 0, 0]);
  assert.deepEqual(deskColorFor(.5), SHOIN.desk.map(v => v * .5));
});

test('room-hand textures: stay under the 20 MB GPU memory budget for both wide and tall layouts', () => {
  const MB = 1024 * 1024;
  for (const shape of /** @type {const} */ (['wide', 'tall'])) {
    const {w, h, texel} = ROOM_REF[shape];
    const fullW = Math.round(w * texel), fullH = Math.round(h * texel);
    const halfW = Math.round(fullW / 2), halfH = Math.round(fullH / 2);
    // R8 plane map (full size, no mipmap) + half-size RGBA8 albedo (no mipmap) + half-size RGBA8 night under (no mipmap).
    const bytes = fullW * fullH * 1 + halfW * halfH * 4 + halfW * halfH * 4;
    assert.ok(bytes < 20 * MB, `${shape}: ${(bytes / MB).toFixed(2)} MB exceeds 20 MB budget`);
  }
});

test('room-hand layer: asks for its pictures once, keeps them through a picture taken without the page, lets go of them by day', async t => {
  const own = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap'), fetched = [], warned = [], closed = [];
  t.mock.method(globalThis, 'fetch', async url => { fetched.push(url); return {ok: !url.includes('bare.plane.tall'), status: 404, blob: async () => url}; });
  t.mock.method(console, 'warn', (...said) => warned.push(said));
  globalThis.createImageBitmap = /** @type {any} */ (async () => ({width: 1, height: 1, close() { closed.push(1); }}));
  const server = await createServer({server: {middlewareMode: true, hmr: false}, appType: 'custom', logLevel: 'silent'});
  t.after(async () => { await server.close(); if (own) Object.defineProperty(globalThis, 'createImageBitmap', own); else Reflect.deleteProperty(globalThis, 'createImageBitmap'); });
  const {createRoomHand} = await server.ssrLoadModule('/src/studies/toji/plate/room-hand-layer.js'), THREE = await server.ssrLoadModule('three');
  let ready = 0;
  const scene = new THREE.Scene(), paper = {uHand: {}, uSheet: {}, uRead: {}, uDeskColor: {value: new THREE.Vector3()}};
  const layer = createRoomHand({renderer: {compileAsync: async () => {}, initTexture() {}}, scene, camera: null, paper, curve: {value: new THREE.Vector4(1, 1, 1, 1)}, onReady: () => { ready++; }});
  const room = {shape: 'wide', picture: {}}, frame = {night: true, room, bright: 1, still: true, dt: .016, aspect: 1.6, zoom: 1, panX: 0, panY: 0};
  const settle = async () => { for (let i = 0; i < 400 && !ready && !warned.length; i++) await new Promise(done => setTimeout(done, 10)); };
  const shown = () => scene.children.some(mesh => mesh.visible);

  layer.update({...frame, bright: 0}); assert.equal(fetched.length, 0, 'nothing is asked for before the lamp is lit');
  layer.update(frame); assert.ok(!shown()); await settle();
  assert.equal(fetched.length, 2); layer.update(frame); assert.ok(shown()); assert.deepEqual(paper.uDeskColor.value.toArray(), [0, 0, 0]);
  for (let i = 0; i < 3; i++) { layer.update({...frame, room: null, bright: 0}); assert.ok(!shown()); layer.update(frame); assert.ok(shown()); }
  assert.equal(fetched.length, 2, 'a picture taken without the page is no reason to ask again');
  layer.update({...frame, night: false}); assert.equal(scene.children.length, 0); assert.equal(closed.length, 3, 'its three pictures are let go of');

  ready = 0; const tall = {shape: 'tall', picture: {}};
  layer.update({...frame, room: tall}); await settle();
  for (let i = 0; i < 3; i++) layer.update({...frame, room: tall});
  assert.equal(warned.length, 1, 'what does not come is said once'); assert.ok(!shown()); assert.deepEqual(paper.uDeskColor.value.toArray(), deskColorFor(0), 'the desk keeps its one colour');
});
