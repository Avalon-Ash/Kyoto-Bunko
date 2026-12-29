// Tests for the visitor's hand candle on the room behind the box (src/studies/toji/plate/room-hand.js; docs/adr/0054).
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {BOX_WALLS, PAPER_Y} from '../src/studies/toji/plate/box.js';
import {EYE, TARGET} from '../src/studies/toji/plate/camera.js';
import {GROUND_SHADOW_FRAG_GLSL, ONTO_PAGE_GLSL, READ_HOLD_GLSL, SHUT_OUT_GLSL} from '../src/studies/toji/plate/ground-shadow.js';
import {CANDLESTICK, ROOM, SHOIN} from '../src/studies/toji/plate/room.js';
import {ROOM_REF} from '../src/studies/toji/plate/static-layout.js';
import {DEVELOP_GLSL, glslFloat} from '../src/studies/toji/plate/three-pack.js';
import {
  FLAME_WIDENS, LATTICE, ROOM_HAND_VERT_GLSL, SHEET_FAR_Z,
  buildRoomHandFragment, deskColorFor, handLampPosition,
} from '../src/studies/toji/plate/room-hand.js';
import {normalize, subtract} from '../src/studies/toji/geometry.js';
import {decodePng} from './plate-diff.mjs';

/** A small room in the shape of plate/room/bare.json: the desk, a leaf's frame whose grain runs up, and the paper in it. @type {import('../src/studies/toji/plate/room-hand.js').BareRoom} */
const bare = {
  site: 'test', encoding: 'srgb', planes: [[0, 0, 0, 0], [0, 1, 0, -95.6], [0, 0, 1, -543.7], [0, 0, 1, -563.9]], grain: [0, 0, 1, 0], finish: [0, 2, 1, 0],
  finishes: [{}, {ior: 1.4357, alpha: .31}, {ior: 1.5124, along: .16, across: .42, gain: 2.45, alpha: .07, share: .41}], relief: {even: 128, span: [.05, .7, 1]},
  shoji: {z: -563.9, right: -320.8, foot: .568, color: [.5478, .519, .4545]},
};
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
  const {FINISHES, GRAIN, RELIEF_SPAN} = glslConstants(frag);
  assert.deepEqual(RELIEF_SPAN, bare.relief.span);
  assert.deepEqual(FINISHES, bare.finishes.map(f => ({alpha: 0, ior: 0, share: 0, along: 0, across: 0, gain: 0, ...f})), 'every finish as the table has it');
  assert.deepEqual(GRAIN, [[1, 0, 0], [1, 0, 0], [0, 1, 0], [1, 0, 0]]);

  // Perturbing bare changes the emitted GLSL (not hardcoded).
  const altered = structuredClone(bare);
  altered.shoji.right = -321.987;
  altered.finishes[2].ior = 1.6123;
  const altFrag = buildRoomHandFragment(altered);
  assert.ok(altFrag.includes('SHOJI_RIGHT=-321.987'));
  assert.ok(altFrag.includes('1.6123'));
  assert.ok(!frag.includes('-321.987'));
});

// What the lamp gives at single points: the shader's own functions against tools/box-trace/hand_model.py, which was held to the path tracer.
// Where the texel is .502 the finish has its own means; the others tip the film both ways, polish and dull it, on the desk and on the frame.
/** @type {[number, number[], number[], number[], number[]][]} a plane's number, the texel of bare.relief, the wood's colour, the place, the lamp's */
const POINTS = [
  [1, [.50196, .50196, .50196], [.035, .015, .0085], [-720, -95.6, -160], [-858, 70, -304]],
  [1, [.62, .44, .61], [.041, .017, .0092], [-740, -95.6, -120], [-858, 70, -304]],
  [1, [.31, .57, .38], [.021, .009, .0061], [-420, -95.6, 500], [-513, 70, 295]],
  [1, [.7, .7, .9], [.3, .2, .1], [-900, -95.6, -420], [-480, 70, -400]],
  [2, [.50196, .50196, .50196], [.091, .039, .018], [-500, 200, -543.7], [-480, 70, -400]],
  [2, [.36, .41, .50196], [.12, .05, .02], [-640, 40, -543.7], [-480, 70, -400]],
];
/** What hand_model.py --sums says of them; PYTHON=<one with NumPy> node --test scripts/room-hand.test.mjs asks it again. */
const SUMS = [
  [0.0910954, 0.0610613, 0.050244],
  [0.360063, 0.274206, 0.245482],
  [1.47091, 1.43556, 1.42693],
  [0.0199004, 0.013052, 0.00630454],
  [0.107547, 0.0674081, 0.0511984],
  [0.0760381, 0.03311, 0.0147122],
];

test('room-hand film: the shader and the NumPy model give the same light at the same points', () => {
  const eye = VIEW_TO_EYE, {flame, bright} = ROOM.hand, {spread} = ROOM.lamp, run = glslFunctions(buildRoomHandFragment(bare));
  const sums = !process.env.PYTHON ? SUMS : JSON.parse(execFileSync(process.env.PYTHON, [fileURLToPath(new URL('../tools/box-trace/hand_model.py', import.meta.url)), '--sums'],
    {input: JSON.stringify({bare, eye, flame, spread, bright, points: POINTS}), encoding: 'utf8'}));
  assert.equal(sums.length, POINTS.length);
  for (const [i, [plane, texel, albedo, at, lamp]] of POINTS.entries()) {
    const n = bare.planes[plane].slice(0, 3), to = subtract(lamp, at), d2 = to.reduce((sum, v) => sum + v * v, 0), made = run.FINISHES[run.FINISH[plane]];
    const film = run.filmAt(made, texel, n, run.GRAIN[plane]);
    const mirror = made.share > 0 ? run.shojiMirror(film, albedo, at, lamp, bright) : [0, 0, 0];
    const got = run.filmLight(film, albedo, normalize(to), d2, run.falls(d2, bright)).map((v, k) => v + mirror[k]);
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(got[k] - sums[i][k]) <= 1e-4 * Math.abs(sums[i][k]), `point ${i}, channel ${k}: the shader gives ${got[k]}, the model ${sums[i][k]}`);
  }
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

test('hand light: neither layer sends the page colour without alpha, which a browser drops when it converts for the screen (docs/adr/0054)', () => {
  for (const shader of [GROUND_SHADOW_FRAG_GLSL, buildRoomHandFragment(bare)]) {
    assert.equal(shader.split(ONTO_PAGE_GLSL).length, 2, 'the one rule for it');
    assert.deepEqual(shader.match(/gl_FragColor\s*=\s*\w+/g), ['gl_FragColor=ontoPage'], 'and no other way out');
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
    // R8 plane map (full size, no mipmap) + half-size RGBA8 albedo, night under and relief (no mipmaps).
    const bytes = fullW * fullH * 1 + 3 * halfW * halfH * 4;
    assert.ok(bytes < 20 * MB, `${shape}: ${(bytes / MB).toFixed(2)} MB exceeds 20 MB budget`);
  }
});

test('room-hand layer: asks for its pictures once, keeps them through a picture taken without the page, lets go of them by day', async t => {
  const own = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap'), fetched = [], warned = [], closed = [], drawn = [];
  const planes = readFileSync(new URL('../src/studies/toji/plate/room/bare.plane.wide.png', import.meta.url));
  t.mock.method(globalThis, 'fetch', async url => { fetched.push(url); return {ok: !url.includes('bare.plane.tall'), status: 404, blob: async () => url, arrayBuffer: async () => Uint8Array.from(planes).buffer}; });
  t.mock.method(console, 'warn', (...said) => warned.push(said));
  globalThis.createImageBitmap = /** @type {any} */ (async from => { drawn.push(from); return {width: 1, height: 1, close() { closed.push(1); }}; });
  // The room's data by name only: what is baked is for scripts/room-pictures.test.mjs to look at.
  const data = {name: 'room-data', enforce: /** @type {const} */ ('pre'), load: id => id.endsWith('/plate/room-picture.js') ? `export const roomBare = async shape => ({bare: ${JSON.stringify(bare)}, ...Object.fromEntries(['plane', 'albedo', 'relief'].map(of => [of, \`bare.\${of}.\${shape}\`]))});` : undefined};
  const server = await createServer({plugins: [data], server: {middlewareMode: true, hmr: false}, appType: 'custom', logLevel: 'silent'});
  t.after(async () => { await server.close(); if (own) Object.defineProperty(globalThis, 'createImageBitmap', own); else Reflect.deleteProperty(globalThis, 'createImageBitmap'); });
  const {createRoomHand} = await server.ssrLoadModule('/src/studies/toji/plate/room-hand-layer.js'), THREE = await server.ssrLoadModule('three');
  let ready = 0;
  const sent = [], scene = new THREE.Scene(), paper = {uHand: {}, uSheet: {}, uRead: {}, uDeskColor: {value: new THREE.Vector3()}};
  const layer = createRoomHand({renderer: {compileAsync: async () => {}, initTexture: texture => sent.push(texture)}, scene, camera: null, paper, curve: {value: new THREE.Vector4(1, 1, 1, 1)}, onReady: () => { ready++; }});
  const room = {shape: 'wide', picture: {}}, frame = {night: true, room, bright: 1, still: true, dt: .016, aspect: 1.6, zoom: 1, panX: 0, panY: 0};
  const settle = async () => { for (let i = 0; i < 400 && !ready && !warned.length; i++) await new Promise(done => setTimeout(done, 10)); };
  const shown = () => scene.children.some(mesh => mesh.visible);

  layer.update({...frame, bright: 0}); assert.equal(fetched.length, 0, 'nothing is asked for before the lamp is lit');
  layer.update(frame); assert.ok(!shown()); await settle();
  assert.deepEqual(drawn.filter(from => typeof from !== 'string' || from.includes('plane')), [room.picture], 'the planes\' numbers do not go through the browser\'s pictures: Safari changes them (png.js)');
  const map = sent.find(texture => texture.userData.source === 'bare.plane.wide').image;
  assert.ok(Buffer.from(map.data).equals(Buffer.from(decodePng(planes).data)), 'they are the file\'s own');
  assert.equal(fetched.length, 3); layer.update(frame); assert.ok(shown()); assert.deepEqual(paper.uDeskColor.value.toArray(), [0, 0, 0]);
  for (let i = 0; i < 3; i++) { layer.update({...frame, room: null, bright: 0}); assert.ok(!shown()); layer.update(frame); assert.ok(shown()); }
  assert.equal(fetched.length, 3, 'a picture taken without the page is no reason to ask again');
  layer.update({...frame, night: false}); assert.equal(scene.children.length, 0); assert.equal(closed.length, 3, 'its three pictures are let go of');

  ready = 0; const tall = {shape: 'tall', picture: {}};
  layer.update({...frame, room: tall}); await settle();
  for (let i = 0; i < 3; i++) layer.update({...frame, room: tall});
  assert.equal(warned.length, 1, 'what does not come is said once'); assert.ok(!shown()); assert.deepEqual(paper.uDeskColor.value.toArray(), deskColorFor(0), 'the desk keeps its one colour');
});

// ---- the shader's text run as JavaScript: as much of GLSL as the film's functions are written in (no loops, no matrices), vectors as arrays.
/** @typedef {any} Value a number, a vector or a struct */
const each = (f, ...of) => { const long = of.find(Array.isArray); return long ? long.map((_, i) => f(...of.map(v => Array.isArray(v) ? v[i] : v))) : f(...of); };
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const vector = n => (...of) => { const flat = of.flat(); return flat.length === 1 ? Array(n).fill(flat[0]) : flat; };
const BUILT_IN = {
  '+': (a, b) => each((x, y) => x + y, a, b), '-': (a, b) => each((x, y) => x - y, a, b), '*': (a, b) => each((x, y) => x * y, a, b), '/': (a, b) => each((x, y) => x / y, a, b),
  neg: a => each(x => -x, a), vec2: vector(2), vec3: vector(3), vec4: vector(4), dot, normalize: v => normalize(v), length: v => Math.hypot(...v),
  cross: ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d], sqrt: a => each(Math.sqrt, a), inversesqrt: a => each(x => 1 / Math.sqrt(x), a),
  min: (a, b) => each(Math.min, a, b), max: (a, b) => each(Math.max, a, b), clamp: (a, low, top) => each((x, y, z) => Math.min(Math.max(x, y), z), a, low, top),
  smoothstep: (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); },
  get: (of, name) => !Array.isArray(of) ? of[name] : name.length === 1 ? of['xyzw'.indexOf(name)] ?? of['rgba'.indexOf(name)] : [...name].map(c => of['xyzw'.indexOf(c)] ?? of['rgba'.indexOf(c)]),
};
/** GLSL's statements and expressions, one after another, as JavaScript that works on `$` (BUILT_IN, and what the shader names itself). @param {string} code */
function toJavaScript(code) {
  const tokens = code.match(/\d+\.?\d*(?:e[-+]?\d+)?|\.\d+(?:e[-+]?\d+)?|\w+|[-+*/]=|[<>=!]=|&&|\|\||[^\s]/g) ?? [], local = new Set();
  let at = 0;
  const peek = (ahead = 0) => tokens[at + ahead], take = want => { if (want && peek() !== want) throw new Error(`GLSL: ${want} expected, not ${tokens.slice(at, at + 8).join(' ')}`); return tokens[at++]; };
  const list = end => { const out = []; while (peek() !== end) { out.push(expression()); if (peek() === ',') take(); } take(end); return out; };
  const LEVELS = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/']];
  function primary() {
    if (peek() === '(') { take(); const inner = expression(); take(')'); return after(`(${inner})`); }
    if (peek() === '-') { take(); return `$.neg(${primary()})`; }
    const word = take();
    if (/^[\d.]/.test(word)) return String(Number(word));
    if (peek() === '[' && peek(3) === '(') { at += 4; return after(`[${list(')')}]`); } // type[n](...)
    if (peek() === '(') { take(); return after(`$.${word}(${list(')')})`); }
    return after(local.has(word) ? word : `$.${word}`);
  }
  function after(of) {
    for (;;) {
      if (peek() === '.') { take(); of = `$.get(${of},'${take()}')`; } else if (peek() === '[') { take(); of = `${of}[${expression()}]`; take(']'); } else return of;
    }
  }
  function binary(level) {
    if (level === LEVELS.length) return primary();
    let left = binary(level + 1);
    while (LEVELS[level].includes(peek())) { const sign = take(), right = binary(level + 1); left = level < 4 ? `(${left}${sign}${right})` : `$['${sign}'](${left},${right})`; }
    return left;
  }
  function expression() {
    const test = binary(0);
    if (peek() !== '?') return test;
    take(); const yes = expression(); take(':'); return `(${test}?${yes}:${expression()})`;
  }
  function statement() {
    if (peek() === '{') { take(); let out = '{'; while (peek() !== '}') out += statement(); take(); return `${out}}`; }
    if (peek() === 'if') { take(); take('('); const test = expression(); take(')'); const then = statement(); if (peek() !== 'else') return `if(${test})${then}`; take(); return `if(${test})${then}else ${statement()}`; }
    if (peek() === 'return') { take(); const what = expression(); take(';'); return `return ${what};`; }
    if (/^\w+$/.test(peek(1))) { // type name, name=...;
      take(); const out = [];
      do { if (peek() === ',') take(); const name = take(); local.add(name); if (peek() === '=') { take(); out.push(`${name}=structuredClone(${expression()})`); } else out.push(`${name}={}`); } while (peek() === ',');
      take(';'); return `let ${out.join(',')};`;
    }
    let to = take(); while (peek() === '.') to += take() + take();
    const sign = take(), what = expression(); take(';');
    return `${to}=structuredClone(${sign === '=' ? what : `$['${sign[0]}'](${to},${what})`});`;
  }
  return {statement, expression, local, peek, take};
}
const spoken = shader => shader.replace(/\/\/[^\n]*/g, '');
/** Every constant of a shader by its name. @param {string} shader @returns {Record<string, Value>} */
function glslConstants(shader) {
  const code = spoken(shader), $ = {...BUILT_IN};
  for (const [, name, fields] of code.matchAll(/^struct (\w+)\{float ([\w,]+);\};/gm)) $[name] = (...of) => Object.fromEntries(fields.split(',').map((key, i) => [key, of[i]]));
  for (const [, , rest] of code.matchAll(/^const (\w+) (.*);\s*$/gm)) {
    const {expression, peek, take} = toJavaScript(rest);
    while (peek()) { const name = take(); while (peek() !== '=') take(); take('='); $[name] = new Function('$', `return ${expression()}`)($); if (peek() === ',') take(); }
  }
  return $;
}
/** Those, and the functions the lamp's light on a film is worked out with. @param {string} shader @returns {Record<string, Value>} */
function glslFunctions(shader) {
  const code = spoken(shader), $ = glslConstants(shader);
  for (const name of ['falls', 'fresnel', 'ggxMask', 'filmAt', 'slant', 'underFilm', 'coatSpec', 'fibreLean', 'fibreSpec', 'filmLight', 'leafGlow', 'shojiMirror']) {
    const head = code.match(new RegExp(`^\\w+ ${name}\\(([^)]*)\\)(?=\\{)`, 'm')), names = head[1].split(',').map(a => a.trim().split(' ')[1]);
    const {statement, local} = toJavaScript(code.slice(head.index + head[0].length)); names.forEach(n => local.add(n));
    $[name] = new Function('$', ...names, statement()).bind(null, $);
  }
  return $;
}
