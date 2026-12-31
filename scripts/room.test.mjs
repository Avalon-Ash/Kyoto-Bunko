// The room is written once (src/studies/toji/plate/room.js, docs/adr/0028): the lid's shader, the environment map the pieces
// mirror and the renderer's lights all read it.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {PART_VERTEX, stretchPast} from '../src/studies/toji/plate/mesh-geometry.js';
import {ROOM, SHOIN, CANDLESTICK, candleWaver, candleCatch, BAKED_LIGHT, DAYLIGHT} from '../src/studies/toji/plate/room.js';
import {SKY_SLOTS, STEADY, skyOf} from '../src/studies/toji/plate/room-sky.js';

const read = name => readFileSync(new URL(`../src/studies/toji/plate/${name}`, import.meta.url), 'utf8');
/** A number as a regular expression that matches any way GLSL or JS may spell it: .5, 0.5, 0.50, 1., 1.0. */
const spelt = v => { const [whole, frac = ''] = String(Math.abs(v)).split('.'); return `${v < 0 ? '-' : ''}(?<![\\d.])${whole === '0' ? '0?' : whole}${frac ? `\\.${frac}0*` : '\\.?0*'}(?![\\d])`; };
const triple = c => new RegExp(c.map(spelt).join('\\s*,\\s*'));
/** box.json's cells, as scripts/bake-box-room.py writes them: one a sky slot of each season, by day and by night. */
const cellsOf = calibration => Object.entries(calibration).flatMap(([season, times]) => Object.entries(times).flatMap(([time, slots]) =>
  Object.entries(slots).map(([slot, cell]) => ({season: /** @type {import('../src/studies/toji/plate/kyoto-sky.js').Season} */ (season), time, slot: /** @type {import('../src/studies/toji/plate/room-sky.js').SkySlot} */ (slot), cell, name: `${season}.${time === 'day' ? 'day' : 'moon'}.${slot}`}))));

// Fence: these files held the room's values before K1. They may name them (ROOM_*, ROOM.*), never spell them.
test('room: the shader pack, the renderer and the environment hold no second copy of the room', () => {
  const pack = read('three-pack.js'), renderer = read('three-renderer.js'), env = read('room-env.js');
  for (const [name, src] of [['three-pack.js', pack], ['three-renderer.js', renderer], ['room-env.js', env]]) {
    assert.doesNotMatch(src, triple(ROOM.keyDir), `${name}: key direction`);
    for (const set of ['key', 'amb']) assert.doesNotMatch(src, triple(ROOM[set].night), `${name}: ${set}.night`);
    assert.doesNotMatch(src, triple(ROOM.amb.day), `${name}: amb.day`);
    for (const light of Object.values(ROOM.direct)) for (const at of Object.values(light)) assert.ok(!src.includes(at.color), `${name}: direct colour ${at.color}`);
  }
  for (const [name, src] of [['three-pack.js', pack], ['three-renderer.js', renderer]]) assert.doesNotMatch(src, /\bRoomEnvironment\b|PMREMGenerator/, `${name}: the environment is built in room-env.js`);
  assert.doesNotMatch(env, /\bRoomEnvironment\b/, 'the environment is the room of room.js, not three\'s stock room');
  assert.doesNotMatch(pack, new RegExp(`mix\\(${spelt(ROOM.window.edge.sharp)},`), 'the window\'s edge is ROOM_WIN_EDGE_*');
  assert.doesNotMatch(pack, new RegExp(`smoothstep\\(${spelt(ROOM.sky.horizon)},`), 'the horizon is ROOM_SKY_HORIZON');
  assert.match(renderer, /else \{[^}]+scene\.environmentIntensity = ROOM_ENV\.gain/, 'the procedural gain belongs to the fallback');
});

test('room: ROOM_GLSL holds the table exactly, as floats', async () => {
  const {ROOM_GLSL, MAKIE_GROUND_PARS_GLSL} = await import('../src/studies/toji/plate/three-pack.js');
  const value = name => { const m = ROOM_GLSL.match(new RegExp(`\\b${name}=(vec3\\(([^)]*)\\)|[^,;]+)`)); assert.ok(m, name); return m[2] ? m[2].split(',').map(Number) : Number(m[1]); };
  assert.deepEqual(value('ROOM_KEY_DAY'), ROOM.key.day);
  assert.deepEqual(value('ROOM_KEY_NIGHT'), ROOM.key.night);
  assert.deepEqual(value('ROOM_AMB_DAY'), ROOM.amb.day);
  assert.deepEqual(value('ROOM_AMB_NIGHT'), ROOM.amb.night);
  assert.equal(value('ROOM_WIN_EDGE_SHARP'), ROOM.window.edge.sharp);
  assert.equal(value('ROOM_WIN_EDGE_ROUGH'), ROOM.window.edge.rough);
  assert.equal(value('ROOM_WIN_GAIN_SHARP'), ROOM.window.gain.sharp);
  assert.equal(value('ROOM_WIN_GAIN_ROUGH'), ROOM.window.gain.rough);
  assert.equal(value('ROOM_SKY_FLOOR'), ROOM.sky.floor);
  assert.equal(value('ROOM_SKY_ZENITH'), ROOM.sky.zenith);
  assert.equal(value('ROOM_SKY_HORIZON'), ROOM.sky.horizon);
  assert.doesNotMatch(ROOM_GLSL, /=-?\d+[,;]/, 'every float is written as a float');
  assert.ok(MAKIE_GROUND_PARS_GLSL.includes(ROOM_GLSL), 'the lid is given the constants');
});

test('room: the lid and the fallback map draw the same room', async () => {
  const {roomLightGlsl, ROOM_GLSL, MAKIE_GROUND_PARS_GLSL} = await import('../src/studies/toji/plate/three-pack.js');
  const {ROOM_ENV_FRAG_GLSL} = await import('../src/studies/toji/plate/room-env.js');
  const lid = roomLightGlsl({r: 'r', rough: 'rough', key: 'uKey', keyC: 'mWinC', ambC: 'mAmbC'});
  const env = roomLightGlsl({r: 'r', rough: '0.', key: 'uKey', keyC: 'ROOM_KEY_DAY', ambC: 'ROOM_AMB_DAY'});
  for (const piece of Object.values(lid)) assert.ok(MAKIE_GROUND_PARS_GLSL.includes(piece), `the lid spells out ${piece.slice(0, 30)}…`);
  for (const piece of Object.values(env)) assert.ok(ROOM_ENV_FRAG_GLSL.includes(piece), `the environment spells out ${piece.slice(0, 30)}…`);
  assert.ok(ROOM_ENV_FRAG_GLSL.includes(ROOM_GLSL), 'with the same constants');
  // Outside the shared text the environment's shader holds no number of its own but 1 (the alpha).
  let rest = ROOM_ENV_FRAG_GLSL.replace(ROOM_GLSL, '');
  for (const piece of Object.values(env)) rest = rest.replace(piece, '');
  assert.deepEqual(rest.match(/(?<![\w.])\d*\.\d+|(?<![\w.])\d+\.(?!\w)/g) ?? [], ['1.']);
});

test('room: the window is in one place for the pieces, the environment map', () => {
  const pack = read('three-pack.js'), renderer = read('three-renderer.js');
  assert.doesNotMatch(renderer, /kyotoWin\b/, 'the pieces add no window of their own');
  assert.doesNotMatch(pack + renderer, /K_WIN\b|K_WIN_SOFT|K_LACQ_WIN|K_LACQ_ROOM|ROOM_PART_WIN|ROOM_LACQ_WIN/, 'nor does the lacquer');
  assert.ok(!('partWindow' in ROOM) && !('lacquerWindow' in ROOM));
});

test('room: the environment keeps the day\'s colours by day and turns the window\'s way by night', async () => {
  const {roomTint, ROOM_ENV, roomEnvScale} = await import('../src/studies/toji/plate/room-env.js');
  assert.deepEqual(roomTint(false), [1, 1, 1]);
  const [r, , b] = roomTint(true), day = ROOM.key.day, night = ROOM.key.night;
  assert.ok(Math.abs(b / r - (night[2] / night[0]) / (day[2] / day[0])) < 1e-12, 'blue over red moves by exactly what the lid\'s window does');
  assert.ok(b / r > 1.2);
  assert.ok(ROOM_ENV.gain.day > ROOM_ENV.gain.night && ROOM_ENV.gain.night > 0);
  assert.equal(roomEnvScale() * ROOM.window.gain.sharp, ROOM_ENV.window, 'the middle of the window comes out at ROOM_ENV.window');
});

test('room: the legacy tint seam keeps its tint, gain and lamp falloff', async () => {
  const {patchRoomTint} = await import('../src/studies/toji/plate/room-env.js');
  const shader = {uniforms: {}, fragmentShader: '#include <common>\n#include <lights_pars_begin>\nvoid main(){\n#include <lights_fragment_begin>\n#include <lights_fragment_maps>\n}'};
  const tint = {value: [1, 1, 1]}, gain = {value: 1.4}, keyAt = {value: [0, 1, 0, 0]};
  patchRoomTint(shader, tint, gain, keyAt);
  assert.equal(shader.uniforms.uKeyFrom, keyAt, 'the key light comes from where the lid takes it from');
  assert.match(shader.fragmentShader, /if \( UNROLLED_LOOP_INDEX == 0 && uKeyFrom\.w > 0\. \) \{[^}]*directLight\.color \*= dot\( uKeyFrom\.xyz, uKeyFrom\.xyz \) \/ dot\( toKey, toKey \)/, 'and falls off from there by night');
  assert.equal(shader.uniforms.uRoomTint, tint); assert.equal(shader.uniforms.uRoomGain, gain);
  assert.match(shader.fragmentShader, /radiance \*= uRoomTint \* uRoomGain/);
  assert.match(shader.fragmentShader, /iblIrradiance \*= uRoomTint \* uRoomGain/);
  // The lamp is one lantern: on the pieces it falls off as it does on the lid, never as three's point (1 / d², which burnt gold white close up).
  assert.ok(shader.fragmentShader.includes(`1.0 / ( 1.0 + pow( lightDistance, decayExponent ) / ${ROOM.lamp.spread.toFixed(1)} )`), 'the pieces take ROOM.lamp.spread');
  assert.match(read('three-pack.js'), /uPresence\/\(1\.\+d2\/ROOM_LAMP_SPREAD\)/, 'and so does the lid');
  assert.throws(() => patchRoomTint({uniforms: {}, fragmentShader: '#include <common>\n#include <lights_fragment_maps>'}, tint, gain, keyAt), /lights_pars_begin/);
  assert.throws(() => patchRoomTint({uniforms: {}, fragmentShader: '#include <common>\n#include <lights_pars_begin>\n#include <lights_fragment_maps>'}, tint, gain, keyAt), /lights_fragment_begin/);
  assert.throws(() => patchRoomTint({uniforms: {}, fragmentShader: 'void main(){}'}, tint, gain), /lights_fragment_maps/);
});

test('traced room: the physical shader uses projected specular, SH diffuse and a diffuse-only shoji', async () => {
  const {ShaderLib} = await import('three');
  const {patchTracedRoom} = await import('../src/studies/toji/plate/room-env.js');
  const shader = {uniforms: {}, fragmentShader: ShaderLib.physical.fragmentShader};
  const keyAt = {value: [0, 1, 0, 0]}, light = {uProbeExposure: {value: 1}};
  const options = {probe: light, tint: {value: [1, 1, 1]}, gain: {value: 1}, keyAt, brush: true, shareReflections: true, bakedRelief: true};
  patchTracedRoom(shader, options);
  assert.equal(shader.uniforms.uProbeExposure, light.uProbeExposure);
  assert.match(shader.fragmentShader, /kyotoProbeRadiance\(kyotoWorldPosition\(\), reflectVec, roughness\)/);
  assert.match(shader.fragmentShader, /return kyotoProbeDiffuse\( worldNormal \)/);
  assert.match(shader.fragmentShader, /kyotoDirectSpecularWeight = UNROLLED_LOOP_INDEX == 0 && uProbeExposure > 0\.0 && uKeyFrom\.w == 0\.0 \? 0\.0 : 1\.0/, 'the shoji is in the mirrored room');
  assert.match(shader.fragmentShader, /UNROLLED_LOOP_INDEX == 1 && uSunPaper\.g > 0\. \) directLight\.color \*= kyotoSunBeam\( kyotoWorldPosition\(\) \)/, 'the second light is the sun, as far as it comes in');
  assert.match(shader.fragmentShader, /getIBLRadiance\( geometryViewDir, kyotoBrushNormal\(geometryNormal, geometryViewDir\), material.roughness \)/);
  assert.match(shader.fragmentShader, /kyotoProbeBase = kyotoProbePolish = iblRadiance/);
  assert.match(shader.fragmentShader, /kyotoProbePolish = clearcoatRadiance/);
  assert.match(shader.fragmentShader, /#define KYOTO_BAKED_RELIEF/);
  assert.match(shader.fragmentShader, /if \(uLightGain > 0\.0\) light = mix\(light, kyotoWhiteLid\(\) \* kyotoLidSends, .* \* vReliefStill\)/, 'below a still piece lies the lid, not the paper');
  assert.match(shader.fragmentShader, /if \(!KYOTO_LACQUER\) kyotoLidSends = vec3\(.*\);\s*clearcoatRadiance \+= [^}]*?kyotoLidSends = vec3\(1\.0\);/, 'the thin coat over metal mirrors the lid as dark as it is; the metal under it does not');
  assert.throws(() => patchTracedRoom({uniforms: {}, fragmentShader: ShaderLib.physical.fragmentShader.replace('#include <envmap_physical_pars_fragment>', '')}, options), /envmap_physical_pars_fragment/);
  const renderer = read('three-renderer.js');
  assert.equal((renderer.match(/bindRoom\(/g) ?? []).length, 2, 'bindGlow (relief pieces, box) and the cords');
  assert.doesNotMatch(renderer, /\.envMapIntensity\b/, 'per-material gain belongs to the fallback seam');
});

test('traced room: the lid samples it once for its face, once for its powder and once for each layer of chips, and no floor of light is left in it', async () => {
  const {ShaderLib} = await import('three');
  const {patchLidPars, patchLidFloors, patchLidRoom} = await import('../src/studies/toji/plate/room-env.js');
  const {MAKIE_GROUND_PARS_GLSL, MAKIE_GROUND_FRAG_GLSL} = await import('../src/studies/toji/plate/three-pack.js');
  const pars = patchLidPars(MAKIE_GROUND_PARS_GLSL), field = patchLidFloors(MAKIE_GROUND_FRAG_GLSL);
  assert.equal((pars.match(/kyotoMirror\(/g) ?? []).length, 4, 'its definition, the face, the powder, a chip');
  assert.equal((pars.match(/uniform vec3 uRoomTint/g) ?? []).length, 0, 'patchLidRoom declares it');
  assert.doesNotMatch(pars + field, /[(=]\d?\.\d+\+\d?\.\d+\*(?:k\.light|L\b|mLight\(\))/);
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader};
  patchLidRoom(shader);
  assert.match(shader.fragmentShader, /vec3 kyotoProbeLevel\(vec3 worldPos, vec3 ray, float level\) \{/);
});

test('traced room: the calibration and both background exposures are from this room bake', async () => {
  const {ROOM_PROBE_FACE_SIZE} = await import('../src/studies/toji/plate/room-probe.js');
  const probe = JSON.parse(read('room/box/box.json')), pictures = JSON.parse(read('room/manifest.json'));
  assert.equal(probe.coords.size[0] / 4, ROOM_PROBE_FACE_SIZE);
  const seasons = Object.keys(pictures), slots = Object.entries(SKY_SLOTS);
  const maps = seasons.flatMap(season => slots.flatMap(([time, of]) => of.map(slot => `${season}.${time === 'day' ? 'day' : 'moon'}.${slot}`)));
  assert.deepEqual(Object.keys(probe.maps).sort(), [...maps, 'candle'].sort(), 'a panorama a sky slot, and the candle\'s');
  for (const [season, files] of Object.entries(pictures)) {
    assert.ok(Object.values(files).every(site => site === probe.site), season);
    for (const [time, of] of slots) assert.deepEqual(Object.keys(probe.calibration[season][time]).sort(), [...of].sort(), `${season} ${time}`);
    assert.ok(probe.calibration[season].day[STEADY.day].exposure > probe.calibration[season].night[STEADY.night].exposure, season);
  }
  for (const {season, time, slot, cell, name} of cellsOf(probe.calibration)) {
    // The box is developed as the room's picture is (bake-room.py tone()): straight at first, and without a crease or a clip up to the light it is given.
    const {exposure, white, curve: [bend, scale, shoulder, hue], sheet, sun} = cell, shown = x => { const low = Math.min(x, bend); return low / (1 + shoulder * low) + scale * Math.log1p((x - low) / scale) / (1 + shoulder * bend) ** 2; };
    assert.ok(exposure > 0 && white.every(v => v > 0) && bend > 0 && scale > 0 && hue > 0 && hue < 1, name);
    assert.ok(shown(bend * 1.01) > shown(bend) && shown(bend * 4) < 1, name);
    assert.ok([...sheet, ...cell.desk].every(v => v > 0), name);
    assert.ok(cell.matt.every(v => v > 0 && v <= 1), name);
    // The four ways the light from out of doors comes: the fourth, the high shoji's, is what these three leave.
    for (const c of [0, 1, 2]) assert.ok(cell.window[c] > 0 && cell.low[c] > 0 && cell.round[c] >= 0 && cell.window[c] + cell.low[c] + cell.round[c] < 1, `${name}: more light than there is`);
    if (time === 'day') for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1]]) { // the fit is of the sheet out of the sun: at its corners it neither goes dark nor runs away
      const [a, b, c, d, e] = cell.fall, there = 1 + a * u + b * v + c * u * u + d * u * v + e * v * v;
      assert.ok(there > .3 && there < 2, `${name}: ${there.toFixed(2)} of the middle at ${u}, ${v}`);
    }
    if (time === 'day') assert.ok(cell.shojiUp.every(v => v > 0), name);
    else assert.deepEqual(white, [1, 1, 1], `${name}: candlelight is not taken for white`);
    if (!skyOf(season, slot)) assert.equal(sun, null, `${name}: no moon, no light of it`);
    if (!sun) continue;
    const file = readFileSync(new URL(`../src/studies/toji/plate/room/box/${sun.file}`, import.meta.url));
    const [width, height, bits, kind] = [file.readUInt32BE(16), file.readUInt32BE(20), file[24], file[25]], [x0, z0, x1, z1] = sun.rect;
    assert.equal(sun.file, `${name}.sun.png`);
    assert.ok(bits === 8 && kind === 0 && file.length <= 8192, `${name}: 8-bit grey, within 8 KB (${file.length} B)`);
    assert.ok(x1 > x0 && z1 > z0 && Math.abs((x1 - x0) / width - (z1 - z0) / height) < 1e-3, `${name}: square texels`);
    assert.ok([...sun.light, ...sun.over, ...sun.desk].every(v => v > 0), name);
    if (time === 'day') assert.ok(sun.over.every((v, c) => v > sun.desk[c]), `${name}: the desk mirrors the room, so the sun is less of what it sends than of what the paper does`);
  }
  // At noon the low sun comes to the box and the highest does not; spring's, between them, only the paper under the lid slid open.
  const lit = season => Boolean(probe.calibration[season].day[STEADY.day].sun);
  assert.deepEqual([lit('winter'), lit('autumn'), lit('summer')], [true, true, false]);
});

// By night one candle lights everything (docs/adr/0052): the lid, the pieces, the shadow on the paper, and the room, whose light is traced ahead into its pictures (docs/adr/0053).
test('room: the candle is one place and one colour for all it lights, and burns without pulsing', () => {
  const pack = read('three-pack.js'), renderer = read('three-renderer.js'), shadow = read('ground-shadow.js'), backdrop = readFileSync(new URL('../src/studies/toji/backdrop.js', import.meta.url), 'utf8');
  for (const [name, src] of Object.entries({pack, renderer, shadow, backdrop})) for (const set of ['at', 'color']) assert.doesNotMatch(src, triple(ROOM.candle[set]), `${name}: candle ${set}`);
  assert.match(renderer, /uShadeFrom: shared\.uKeyAt/); assert.match(renderer, /keyAt: shared\.uKeyAt/);
  assert.match(renderer, /roomProbe\.update\(night, lampLit, KEY\[1\], shared\.uKeyAt\.value, ROOM\.candle\.color\)/);
  // The page paints no light of its own on the room: it lays the picture traced from ROOM by candlelight over the one before the candle is lit, as far as it burns.
  assert.doesNotMatch(backdrop, /ROOM\.(?:key|amb|shadow|lamp|shelf)|candle\.(?:color|lid|pieces)|createImageData|putImageData/);
  assert.match(backdrop, /images\.night\.style\.opacity/); assert.match(readFileSync(new URL('./room-places.mjs', import.meta.url), 'utf8'), /import \{ROOM,/);
  const flame = JSON.parse(read('room/flame.json'));
  assert.deepEqual(candleWaver(null, flame), [0, 0, 0], 'still when nothing may move');
  assert.deepEqual(candleWaver(0, flame), candleWaver(flame.period, flame), 'the flame runs into itself');
  // Its place moves; the strength at the middle of the lid stays within a twentieth of what it is at rest.
  const {at} = ROOM.candle, rest = Math.hypot(...at) ** -2, swing = Array.from({length: 6000}, (_, i) => Math.hypot(...candleWaver(i * 40, flame).map((d, k) => at[k] + d)) ** -2 / rest - 1);
  assert.ok(Math.max(...swing.map(Math.abs)) <= .05, `swing ${Math.max(...swing.map(Math.abs))}`);
  assert.ok(Math.max(...swing) - Math.min(...swing) > .02, 'and it does burn');
});

test('room: the candlestick, as wide at the foot as the page leaves for it, ends under the candle, as far as its flame\'s light is over the wax', async () => {
  const {BOX_WALLS, PAPER_Y} = await import('../src/studies/toji/plate/box.js');
  // The lid's width in mm and how near the desk the foot's rim lies are the baker's too: both read them from scripts/room-places.mjs. FLAME_MM: how high over the wax the light of a warosoku's flame comes from as a whole (scripts/candle-flame.py).
  const {lidMm: LID_MM, footRimMm: FOOT_MM} = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('./room-places.mjs', import.meta.url))], {encoding: 'utf8'})), FLAME_MM = [30, 33];
  const mm = LID_MM / (2 * BOX_WALLS.lid.halfW), parts = {};
  let name = '';
  for (const line of readFileSync(new URL('./room/shokudai.obj', import.meta.url), 'utf8').split('\n')) {
    if (line.startsWith('o ')) name = line.slice(2).trim();
    else if (line.startsWith('v ')) (parts[name] ??= []).push(line.split(/\s+/).slice(1).map(Number));
  }
  // scripts/bake-room.py scales the model until its foot is SHOIN.stand wide; the wax must then end under ROOM.candle.at by that much.
  const scale = SHOIN.stand * mm / Math.max(...parts.dai.filter(([, , z]) => z < FOOT_MM).map(([x, y]) => Math.hypot(x, y)));
  const half = (ROOM.candle.at[1] - PAPER_Y) * mm - Math.max(...parts.rosoku.map(([, , z]) => z)) * scale;
  assert.ok(half >= FLAME_MM[0] && half <= FLAME_MM[1], `the flame\'s light would be ${half.toFixed(1)} mm over the wax (model x ${scale.toFixed(2)})`);
  // CANDLESTICK, by which the page leaves it out of the sheet: every point of the model within one of its rounds, and none much wider than the model there.
  const foot = Math.max(...parts.dai.map(([x, y]) => Math.hypot(x, y))), points = [...parts.dai, ...parts.rosoku].map(([x, y, z]) => [Math.hypot(x, y) / foot, z / foot]), near = .06;
  for (const [r, z] of points) assert.ok(CANDLESTICK.some(([wide, from, to]) => r <= wide + near && z >= from - near && z <= to + near), `left out: ${r.toFixed(2)} at ${z.toFixed(2)}`);
  for (const [wide, from, to] of CANDLESTICK) assert.ok(wide <= Math.max(...points.filter(([, z]) => z >= from - near && z <= to + near).map(([r]) => r)) + near, `too wide: ${wide} at ${from}`);
});

test('room: the candle catches: from nothing, a flare that sinks back, then its full light and no more', () => {
  const at = Array.from({length: 260}, (_, i) => candleCatch(i * 10));
  assert.equal(at[0], 0); assert.equal(at.at(-1), 1); assert.equal(candleCatch(1e9), 1);
  assert.ok(at.every(v => v >= 0 && v <= 1));
  const flare = Math.max(...at.slice(0, 25));
  assert.ok(flare > .2 && Math.min(...at.slice(25, 60)) < flare / 2, 'it nearly goes out once');
});

// What the pieces do to the light (docs/adr/0064): scripts/bake-light.py lays its planes out from these numbers and three-pack.js finds them by the same.
/** Every light picture, and the atlas it lies over: a season that only takes pieces off a ward's own atlas has a light and no atlas (season.js). */
const bakedLights = (/** @type {URL} */ folder) => {
  const files = readdirSync(folder);
  return files.filter(name => name.endsWith('-light.avif')).map(name => {
    const own = name.replace('-light.avif', '');
    return {name, atlas: files.includes(`${own}.avif`) ? own : own.split('-')[0]};
  });
};

test('baked light: a season that takes pieces off a ward\'s own atlas brings the light without them', async () => {
  const folder = new URL('../src/studies/toji/plate/reliefs/', import.meta.url);
  for (const season of ['spring', 'summer', 'winter']) {
    for (const [ward, {name, light, mats = {}}] of Object.entries((await import(new URL(`${season}.js`, folder).href)).default)) {
      const gone = !name && Object.values(mats).includes(null);
      assert.equal(Boolean(light), gone, `${season} ${ward}: ${gone ? 'what is gone still shades the lid' : 'its own light is there already'}`);
      if (light) assert.ok(readdirSync(folder).includes(`${light}-light.avif`), `${light}: scripts/bake-light.py`);
    }
  }
});

test('baked light: the strip covers the two walls that face the camera, and every ward\'s picture carries it', async () => {
  const {buildBox, BOX_VERTEX} = await import('../src/studies/toji/plate/box.js');
  const {BOX_MATERIALS} = await import('../src/studies/toji/plate/three-pack.js');
  const {PLATE} = await import('../src/studies/toji/plate/vocab.js');
  const {PLATES, preparePlate} = await import('../src/studies/toji/plate/parts.js'), {risesAsOne} = await import('../src/studies/toji/plate/rest-shade.js');
  const {run, top, foot, texel} = BAKED_LIGHT.box, {data, total} = buildBox(), {normal, uv, mat, stride} = BOX_VERTEX;
  for (let i = 0; i < total * stride; i += stride) {
    if (!BOX_MATERIALS[data[i + mat]]?.nashijiSide || Math.max(data[i + normal], data[i + normal + 2]) < .5) continue; // not a wall, or one that faces away
    assert.ok(data[i + uv] >= run[0] && data[i + uv] <= run[1], `along the wall: ${data[i + uv]}`);
    assert.ok(data[i + uv + 1] <= top && data[i + uv + 1] >= foot, `up the wall: ${data[i + uv + 1]}`);
  }
  const folder = new URL('../src/studies/toji/plate/reliefs/', import.meta.url);
  const sizeOf = name => { const file = readFileSync(new URL(name, folder)), at = file.indexOf('ispe'); return [file.readUInt32BE(at + 8), file.readUInt32BE(at + 12)]; };
  const lights = bakedLights(folder);
  assert.ok(lights.length > 0);
  const {UNLIT} = await import('../src/studies/toji/plate/reliefs.js'), unlit = [...UNLIT].map(ward => ward.slice(2).toLowerCase());
  for (const {name, atlas} of lights.filter(l => !unlit.includes(l.atlas.split('-')[0]))) { // drawn without its light until that is baked again
    const [w, h] = sizeOf(`${atlas}.avif`), lid = 2 * BAKED_LIGHT.lidTexel, walls = (top - foot) * texel;
    const lids = risesAsOne(preparePlate(PLATES[`W_${atlas.split('-')[0].toUpperCase()}`]()).parts).length ? 2 : 1; // as it lies, and with its scene up (docs/adr/0071)
    assert.deepEqual(sizeOf(name), [Math.max(w / 2, 2 * lid * PLATE.halfW), 2 * Math.floor(h / 6) + lids * lid * PLATE.halfH + 2 * walls], `${name}: baked again after the layout changed (scripts/bake-light.py)`);
  }
});

// The traced shade and the drawn one are two pictures of the same: on the way from one to the other a point that is dark in both stays dark.
test('baked light: by candlelight a place in the shade of a piece stays in it as the piece stands up; by day the shade goes, for a piece that stands draws none', async () => {
  const {MAKIE_GROUND_FRAG_GLSL} = await import('../src/studies/toji/plate/three-pack.js');
  const [, sum] = MAKIE_GROUND_FRAG_GLSL.match(/if\(uLightGain>0\.\)\{(mThrown=kyotoBakedLid[^}]*)\}/) ?? [];
  assert.ok(sum, 'the lid no longer reads its light picture there');
  /** @param {any} a @param {any} b @param {number} t @returns {any} */
  const mix = (a, b, t) => typeof a === 'number' ? a + (b - a) * t : Object.fromEntries(Object.keys(a).map(k => [k, mix(a[k], b[k], t)]));
  const shade = new Function('still', 'drawn', 'traced', 'night', 'mix', `let mThrown, kp, sh = drawn, open = {r: 1, g: night ? 1 : traced, b: night ? traced : 1};
    const uKeyAt = {w: night}, min = Math.min, vec3 = v => ({r: v, g: v, b: v}), kyotoBakedLid = () => 0; ${sum} return sh;`);
  for (const still of [0, .25, .5, .75, 1]) {
    assert.equal(shade(still, 0, 0, 1, mix), 0, `night, still ${still}: lit half way`);
    for (const night of [0, 1]) assert.equal(shade(still, 1, 1, night, mix), 1, `night ${night}, still ${still}: dark half way`);
    // Traced: the high shoji is as wide as a wall, and beside a pagoda that stands the lid is within 3 % of what it is with none (docs/adr/0068).
    for (const drawn of [0, 1]) assert.equal(shade(still, drawn, 0, 0, mix), 1 - still, `day, still ${still}: a shadow drawn by day`);
  }
  assert.equal(shade(1, 1, .25, 0, mix), .25, 'at rest by day the traced shade is the one');
});

// Shadows by candle spread from the flame (docs/adr/0072): all of the lid is in the view from there, with what stands on it as high as the flame.
test('the candle\'s shadow camera stands in the flame and takes in the lid, however the flame wavers', async () => {
  const {flameCamera} = await import('../src/studies/toji/plate/three-renderer.js'), {LID} = await import('../src/studies/toji/plate/lid.js'), {halfW, halfH} = LID.picture;
  const flame = JSON.parse(read('room/flame.json')), {Vector3} = await import('three'), camera = flameCamera(LID.picture), [x0, high, z0] = ROOM.candle.at;
  for (const [dx, dy, dz] of [[0, 0, 0], ...Array.from({length: 40}, (_, i) => candleWaver(i * flame.period / 40, flame))]) {
    camera.position.set(x0 + dx, high + dy, z0 + dz); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
    for (const x of [-halfW, 0, halfW]) for (const y of [0, high]) for (const z of [-halfH, 0, halfH]) {
      const at = new Vector3(x, y, z).project(camera);
      assert.ok(Math.max(Math.abs(at.x), Math.abs(at.y), Math.abs(at.z)) <= 1, `(${x}, ${y}, ${z}) is out of the view: ${at.toArray().map(v => v.toFixed(2))}`);
    }
  }
});

// A hall as wide as the lid is no tower: traced, the sand before it loses a fifth to a third of the day (docs/adr/0071).
test('baked light: where the light with the scene up is there, it comes in as the scene rises, by day for the high shoji too', async () => {
  const {MAKIE_GROUND_FRAG_GLSL} = await import('../src/studies/toji/plate/three-pack.js');
  const [, sum] = MAKIE_GROUND_FRAG_GLSL.match(/if\(uLightUp>0\.\)\{([^}]*)\}/) ?? [];
  assert.ok(sum, 'the lid no longer reads the light with its scene up there');
  const mix = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) => a + (b - a) * t;
  const lit = new Function('uLightUp', 'night', 'mix', `let mThrown = 0, sh = 1, kp; const open = {r: 1}, uKeyAt = {w: night};
    const kyotoBakedLidUp = () => .1; ${sum.replace('vec3 up;', 'const up = {r: .4, g: .6};')} return {thrown: mThrown, room: open.r, key: sh};`);
  assert.deepEqual(lit(1, 0, mix), {thrown: .1, room: .4, key: .6});
  assert.deepEqual(lit(1, 1, mix), {thrown: .1, room: .4, key: 1}, 'by candle the drawn shadow has it');
  assert.ok(lit(.5, 0, mix).key > .6 && lit(.5, 0, mix).key < 1);
});

// Toward the light a pixel's search stops where its piece's tile ends; along the line of sight it does not, and counts on the empty border instead.
test('relief shade: the line of sight does not reach past the border round a piece of the atlas', async () => {
  const {RELIEF_SHADE} = await import('../src/studies/toji/plate/three-pack.js');
  const folder = new URL('../src/studies/toji/plate/reliefs/', import.meta.url);
  const atlases = [...new Set(bakedLights(folder).map(({atlas}) => atlas))];
  for (const atlas of atlases) {
    const pieces = Object.entries((await import(new URL(`${atlas}.js`, folder).href)).default).filter(([, p]) => p && !p.powder);
    for (const [name, {tile: [u, v, du, dv], h, aspect}] of pieces) {
      const free = (/** @type {number} */ across, /** @type {number} */ down) => Math.max(across / du * h * aspect, down / dv * h); // in plate units
      const edges = [free(u, 0), free(1 - u - du, 0), free(0, v), free(0, 1 / 3 - v - dv)]; // of the atlas's first plane
      const others = pieces.filter(([other]) => other !== name).map(([, {tile: [u2, v2, du2, dv2]}]) => free(Math.max(u - u2 - du2, u2 - u - du), Math.max(v - v2 - dv2, v2 - v - dv)));
      assert.ok(Math.min(...edges, ...others) > RELIEF_SHADE.look.toward, `${atlas}: ${name} has ${Math.min(...edges, ...others).toFixed(2)} plate units round it`);
    }
  }
});

test('box walls: their finish (mFinish) has done the tone curve and the encoding, so three.js does neither again', () => {
  const side = read('three-renderer.js').split('if (spec.nashijiSide)')[1].split('} else if (spec.nashijiInner')[0];
  for (const chunk of ['tonemapping_fragment', 'colorspace_fragment']) assert.ok(side.includes(`.replace('#include <${chunk}>', '')`), chunk);
});

// The sheet's light is measured as the picture is exposed, the panorama is not: mixed up, whatever mirrored sunlit paper was 3 to 17 times too bright.
test('traced room: what mirrors the paper is exposed once, and what lies in the box sees the box and not the paper', async () => {
  const {ShaderLib} = await import('three');
  const {patchTracedRoom} = await import('../src/studies/toji/plate/room-env.js');
  const {BOX_INSIDE, BOX_VERTEX, BOX_WALLS, buildBox} = await import('../src/studies/toji/plate/box.js'), {BOX_MATERIALS} = await import('../src/studies/toji/plate/three-pack.js');
  const program = (/** @type {object} */ more) => {
    const shader = {uniforms: {}, vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader};
    patchTracedRoom(shader, {probe: {}, tint: {value: [1, 1, 1]}, gain: {value: 1}, keyAt: {value: [0, 1, 0, 0]}, ...more});
    return shader;
  };
  const {fragmentShader} = program({}), radiance = fragmentShader.split('vec3 kyotoProbeRadiance(vec3 worldPos, vec3 ray, float roughness) {')[1].split('\n}')[0];
  assert.match(radiance, /textureCubeUV\(uProbeMap, dir, roughness\)\.rgb \* uProbeExposure;/);
  assert.equal(radiance.split('uProbeExposure').length, 2, 'kyotoOnPaper is given exposed light, as the walls give it, and returns it');
  assert.doesNotMatch(fragmentShader, /#define KYOTO_IN_BOX/);
  assert.match(program({inBox: true}).fragmentShader, /#define KYOTO_IN_BOX/);
  assert.match(read('three-renderer.js'), /inBox: true/, 'the box pieces ask for it');
  const {data} = buildBox(), {position, mat, part, stride} = BOX_VERTEX, inside = [];
  for (let i = 0; i < data.length; i += stride) if (data[i + part] > 1) inside.push([data[i + position], data[i + position + 1], data[i + position + 2], BOX_MATERIALS[data[i + mat]]?.name]);
  for (const [x, y, z, name] of inside) assert.ok(Math.abs(x) <= BOX_INSIDE.halfW && Math.abs(z) <= BOX_INSIDE.halfH && y <= BOX_INSIDE.top && y >= BOX_INSIDE.floor, `${name} at ${x}, ${y}, ${z}`);
  assert.ok(BOX_INSIDE.halfW < BOX_WALLS.body.halfW && BOX_INSIDE.halfH < BOX_WALLS.body.halfH);
});

test('room: the box keeps from the paper what of the open window it stands before', async () => {
  const {daylightShade, PAPER_REACH} = await import('../src/studies/toji/plate/ground-shadow.js'), {data, width, height} = daylightShade(), HIDDEN = 2; // the third of its four numbers
  const at = (x, z) => { // between texels, as the graphics card reads it
    const u = (x / PAPER_REACH[0] + 1) / 2 * width - .5, v = (z / PAPER_REACH[1] + 1) / 2 * height - .5, i = Math.floor(u), j = Math.floor(v), t = (a, b) => data[(b * width + a) * 4 + HIDDEN];
    return (t(i, j) * (i + 1 - u) + t(i + 1, j) * (u - i)) * (j + 1 - v) + (t(i, j + 1) * (i + 1 - u) + t(i + 1, j + 1) * (u - i)) * (v - j);
  };
  // Counted apart with 1152 rays a point against the two boxes: before the box, and to its right.
  for (const [x, z, share] of [[0, 265, 1], [0, 315, .71], [0, 355, .43], [0, 405, .29], [395, 0, .31], [445, 0, .12], [535, 0, .03]]) assert.ok(Math.abs(at(x, z) - share) < .05, `${x}, ${z}: ${at(x, z)} for ${share}`);
  assert.equal(at(0, -600), 0, 'nothing past the window');
  assert.ok(data.every(v => v >= 0 && Number.isFinite(v)));
});

test('room: the high shoji the paper is shaded by is the one the pictures are baked with, and its light comes as the key does', async () => {
  const {PAPER_Y} = await import('../src/studies/toji/plate/box.js'), {HIGH_SHOJI} = await import('../src/studies/toji/plate/ground-shadow.js');
  const bake = readFileSync(new URL('./bake-room.py', import.meta.url), 'utf8'), {high, low, open} = DAYLIGHT, near = (a, b, what) => assert.ok(Math.abs(a - b) < 1, `${what}: ${a}, ${b}`);
  const [, leaves, wide, tall] = bake.match(/^KEY_LEAVES, KEY_WIDE, KEY_HIGH, KEY_CELLS = (\d+), ([\d.]+), ([\d.]+),/m).map(Number), [, left] = bake.match(/^WALL_LEFT, .* = (-[\d.]+),/m).map(Number), [, head] = bake.match(/^HEAD, .* = ([\d.]+),/m).map(Number);
  const mm = open.head / head;
  near(high.at, left * mm, 'the wall'); near(low.from, left * mm, 'the low shoji runs to it'); near(high.to - high.from, leaves * wide * mm, 'its width'); near(high.head - high.foot, tall * mm, 'its height');
  // What it sends the middle of the lid, summed over it: a light as strong as its cosine over the distance squared.
  const sum = [0, 0, 0], n = 40;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const to = [high.at, PAPER_Y + high.foot + (i + .5) / n * (high.head - high.foot), high.from + (j + .5) / n * (high.to - high.from)], d = Math.hypot(...to);
    to.forEach((v, k) => { sum[k] += v / d * -high.at / d ** 3; });
  }
  const size = Math.hypot(...sum), key = Math.hypot(...ROOM.keyDir);
  assert.ok(sum.reduce((s, v, k) => s + v / size * ROOM.keyDir[k] / key, 0) > .9999, 'keyDir');
  assert.ok(HIGH_SHOJI.slope[0] < 0 && HIGH_SHOJI.slope[1] > 0 && HIGH_SHOJI.soft.every(v => v > .2 && v < 1), 'as wide as a wall');
});

test('only what stands in the sun shades what the sun falls on: its picture reaches where the lid lies before it, and the pieces drawn for its shadows are those past its edge', async () => {
  const {BOX_WALLS, PAPER_Y} = await import('../src/studies/toji/plate/box.js'), {calibration} = JSON.parse(read('room/box/box.json'));
  const sunny = cellsOf(calibration).filter(({cell}) => cell.sun);
  assert.ok(sunny.length);
  for (const {season, slot, cell: {sun: {rect: [x0, z0, x1, z1]}}, name} of sunny) {
    const [tx, ty, tz] = skyOf(season, slot).toward, {halfW, halfH, top} = BOX_WALLS.lid, high = top - PAPER_Y;
    for (const [x, z] of [[-halfW, -halfH], [halfW, -halfH], [halfW, halfH], [-halfW, halfH]]) for (const up of [0, high]) {
      const px = x - up * tx / ty, pz = z - up * tz / ty;
      assert.ok(px > x0 && px < x1 && pz > z0 && pz < z1, `${name}: ${px.toFixed(0)}, ${pz.toFixed(0)} is off the sun's picture: bake again (bake-box-room.py --calibration)`);
    }
  }
  const corners = [0, 0, 0, 5, 0, 0, 5, 0, 0], data = new Float32Array(corners.length * PART_VERTEX.stride); // three triangles; the second reaches x = 5, the last too
  corners.forEach((value, i) => { data[i * PART_VERTEX.stride + PART_VERTEX.position] = value; });
  assert.deepEqual(stretchPast(data, 1, 0, 4), [3, 6]);
  assert.deepEqual(stretchPast(data, -1, 0, -1), [0, 9]);
  assert.equal(stretchPast(data, 1, 0, 6)[1], 0);
});
