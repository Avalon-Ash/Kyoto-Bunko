import * as THREE from 'three';
import {skyOf} from './room-sky.js';
import {sunPlanes} from './mesh-geometry.js';

// The flame normalisation used by this bake (bake-room.py CANDELA and flame_scale), in plate units.
export const BAKED_FLAME_INTENSITY = 1e6;

// The fallback compiles before the manifest arrives. Both PMREMs must have the same CubeUV layout:
// r186 fromEquirectangular uses a quarter of the manifest's 512-pixel width per face.
export const ROOM_PROBE_FACE_SIZE = 128;

/** Browser AVIF decode; the half-float LUT is applied to the raw code bytes, before any filtering. */
export async function loadRoomPanorama(doc, box, name, signal) {
  const map = box.maps[name];
  const [width, height] = box.coords.size;
  const stem = map.file.slice(0, -'.avif'.length);
  const url = new URL(`./room/box/${stem}.avif`, import.meta.url);
  const response = await fetch(url, {signal});
  if (!response.ok) throw new Error(`Room panorama ${name}: HTTP ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob(), {colorSpaceConversion: 'none'});
  let pixels;
  try {
    signal?.throwIfAborted();
    if (bitmap.width !== width || bitmap.height !== height) throw new Error(`Room panorama ${name}: unexpected dimensions`);
    const canvas = doc.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.drawImage(bitmap, 0, 0);
    pixels = ctx.getImageData(0, 0, width, height).data;
  } finally { bitmap.close(); }

  const lut = map.scale.map((scale, c) => {
    const split = map.split[c], knee = map.knee[c];
    const toe = Math.log1p(knee / scale), shoulder = Math.log(map.max[c] / knee);
    return Uint16Array.from({length: 256}, (_, i) => {
      const t = i / 255;
      const linear = t <= split ? scale * Math.expm1(t / split * toe) : knee * Math.exp((t - split) / (1 - split) * shoulder);
      return THREE.DataUtils.toHalfFloat(linear);
    });
  });
  const data = new Uint16Array(pixels.length), one = THREE.DataUtils.toHalfFloat(1);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lut[0][pixels[i]];
    data[i + 1] = lut[1][pixels[i + 1]];
    data[i + 2] = lut[2][pixels[i + 2]];
    data[i + 3] = one;
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.flipY = true;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  return texture;
}

/** The panorama of one light's hour: the day's room, or the Moon's by night (the candle's is one for all). */
export const roomSetName = (season, light, slot) => `${season}.${light === 'day' ? 'day' : 'moon'}.${slot}`;
/**
 * What the manifest has for that hour, or null: a panorama and its calibration, which also names the sun picture if the Sun or the Moon reaches the box.
 * @param {any} box box.json @param {string} season @param {'day' | 'night'} light @param {string} slot
 */
export function roomSet(box, season, light, slot) {
  const name = roomSetName(season, light, slot), measured = box.calibration?.[season]?.[light]?.[slot];
  return box.maps?.[name] && measured ? {name, season, light, slot, measured} : null;
}

/**
 * How much of the Sun or the Moon each point of the paper's level sees (bake-box-room.py), row 0 at the rect's z0, with its mipmaps for a blurred mirror,
 * and the half planes of the paper it reaches (mesh-geometry.js sunPlanes).
 * @param {Document} doc @param {{file: string, rect: number[]}} sun @param {number[]} toward @param {AbortSignal} [signal]
 */
export async function loadSunMap(doc, sun, toward, signal) {
  const stem = sun.file.slice(0, -'.sun.png'.length);
  const url = new URL(`./room/box/${stem}.sun.png`, import.meta.url);
  const response = await fetch(url, {signal});
  if (!response.ok) throw new Error(`Sun picture ${sun.file}: HTTP ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob(), {colorSpaceConversion: 'none'});
  const {width, height} = bitmap;
  let pixels;
  try {
    signal?.throwIfAborted();
    const canvas = doc.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.drawImage(bitmap, 0, 0);
    pixels = ctx.getImageData(0, 0, width, height).data;
  } finally { bitmap.close(); }
  const data = Uint8Array.from({length: width * height}, (_, i) => pixels[i * 4]);
  const texture = new THREE.DataTexture(data, width, height, THREE.RedFormat, THREE.UnsignedByteType);
  texture.unpackAlignment = 1;
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return {texture, planes: sunPlanes(data, width, height, sun.rect, toward)};
}

/**
 * The room by night: the moon's and what the candle gives, as far as it burns, added up in one map when that changes (while the candle catches), so
 * that every lookup in the box's shaders is of one room and not of two.
 */
function createNight(renderer) {
  const moon = {value: null}, wax = {value: null}, burn = {value: -1};
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: {moon, wax, burn}, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D moon, wax; uniform float burn; varying vec2 at; void main() { gl_FragColor = texture2D(moon, at) + burn * texture2D(wax, at); }',
  }));
  sheet.frustumCulled = false;
  const camera = new THREE.Camera(); let sum;
  return {
    /** @param {THREE.WebGLRenderTarget} from @param {THREE.WebGLRenderTarget} candle @param {number} amount */
    texture(from, candle, amount) {
      if (!sum) { sum = from.clone(); sum.scissorTest = false; sum.viewport.set(0, 0, sum.width, sum.height); }
      if (moon.value !== from.texture || burn.value !== amount) {
        moon.value = from.texture; wax.value = candle.texture; burn.value = amount;
        const before = renderer.getRenderTarget();
        renderer.setRenderTarget(sum); renderer.render(sheet, camera); renderer.setRenderTarget(before);
      }
      return sum.texture;
    },
    dispose() { sum?.dispose(); sheet.geometry.dispose(); sheet.material.dispose(); },
  };
}

/** Irradiance on a face turned straight up, from three's nine coefficients (shGetIrradianceAt at y = 1). */
const upward = (sh, to) => to.fromArray(sh[0]).multiplyScalar(.886227).addScaledVector(scratch.fromArray(sh[1]), 2 * .511664).addScaledVector(scratch.fromArray(sh[6]), -.247708).addScaledVector(scratch.fromArray(sh[8]), -.429043);
const scratch = new THREE.Vector3(), moonUp = new THREE.Vector3(), waxUp = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
/** What the paper right by the box keeps of the light from out of doors, on the side the shadows fall (the traced box: .35 to .4 by day, .44 by night). */
const IN_SHADE = .4;

/**
 * Holds the room of the hour in hand by each light, and one shared candle map. The next hour's takes the place of the one on show only when all of it has
 * come (panorama, sun picture, calibration); until then the one on show stays. With none that came, the box keeps the plainer room (ADR 0028).
 */
export function createRoomProbe(renderer, doc, onReady) {
  const pmrem = new THREE.PMREMGenerator(renderer), lit = createNight(renderer);
  const sh = new THREE.SphericalHarmonics3().coefficients;
  const candleSH = new THREE.SphericalHarmonics3().coefficients;
  const dark = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
  dark.unpackAlignment = 1; dark.needsUpdate = true;
  const uniforms = {
    uProbeMap: {value: null}, uProbeExposure: {value: 0}, uProbePaper: {value: new THREE.Vector3(1, 1, 1)},
    uProbeSH: {value: sh}, uProbeDirect: {value: new THREE.Vector3()},
    uProbeWhite: {value: new THREE.Vector3()}, uProbeCurve: {value: new THREE.Vector4()},
    uProbeMin: {value: new THREE.Vector3()}, uProbeMax: {value: new THREE.Vector3()}, uProbeOrigin: {value: new THREE.Vector3()},
    uSun: {value: new THREE.Vector3()}, uSunAt: {value: new THREE.Vector3(0, 1, 0)}, uSunPaper: {value: new THREE.Vector3()},
    uSunMap: {value: dark}, uSunRect: {value: new THREE.Vector4(0, 0, 1, 1)},
    uPaperLight: {value: new THREE.Vector3(.5, .5, .5)}, uPaperSky: {value: new THREE.Vector3(1, 1, 1)}, uPaperRest: {value: new THREE.Vector3(1, 1, 1)},
    uDeskLight: {value: new THREE.Vector3(.05, .05, .05)}, uDeskMatt: {value: new THREE.Vector3(.3, .3, .3)}, uSunDesk: {value: new THREE.Vector3()},
    uFromWindow: {value: new THREE.Vector3(.5, .5, .5)}, uFromRound: {value: new THREE.Vector3(.2, .2, .2)}, uPaperFall: {value: [0, 0, 0, 0, 0]},
  };
  /** By each light: the set on show, and the one on its way (kept when it failed, so it is not asked for again every frame). @type {Record<'day' | 'night', {shown: any, coming: any}>} */
  const held = {day: {shown: null, coming: null}, night: {shown: null, coming: null}};
  let box, wanted, candleMap, planes = null;
  const candle = new AbortController();
  let coming = 0; // how much has been asked for and has neither come nor failed
  const done = () => { coming--; onReady?.(); };
  const drop = set => { set?.target.dispose(); set?.sun?.texture.dispose(); };
  async function loadPanorama(name, signal) {
    const texture = await loadRoomPanorama(doc, box, name, signal);
    try {
      signal.throwIfAborted();
      const target = pmrem.fromEquirectangular(texture);
      if (renderer.getContext().isContextLost()) { target.dispose(); throw new Error('The context is lost'); }
      return target;
    } finally { texture.dispose(); }
  }
  /** Its program is compiled now, not in the first frame by night. */
  const warm = () => { if (held.night.shown && candleMap) lit.texture(held.night.shown.target, candleMap, 0); };
  async function loadCandle() {
    coming++;
    try { candleMap = await loadPanorama('candle', candle.signal); warm(); }
    catch (error) { if (!candle.signal.aborted) console.warn('Room panorama candle unavailable:', error); }
    finally { done(); }
  }
  async function loadSet(light, request, season, slot) {
    coming++;
    const {signal} = request.controller;
    try {
      const set = roomSet(box, season, light, slot);
      if (!set) throw new Error('not in box.json');
      const {sun} = set.measured;
      const [target, map] = await Promise.allSettled([loadPanorama(set.name, signal), sun ? loadSunMap(doc, sun, skyOf(season, slot).toward, signal) : null]);
      if (target.status !== 'fulfilled' || map.status !== 'fulfilled' || signal.aborted) {
        if (target.status === 'fulfilled') target.value.dispose();
        if (map.status === 'fulfilled') map.value?.texture.dispose();
        throw /** @type {PromiseRejectedResult} */ (target.status === 'rejected' ? target : map).reason;
      }
      drop(held[light].shown);
      held[light] = {shown: {...set, target: target.value, sun: map.value}, coming: null};
      warm();
    } catch (error) {
      if (!signal.aborted) console.warn(`Room of ${request.name} unavailable:`, error);
    } finally { done(); }
  }
  /** Asks for whatever is wanted and neither on show nor on its way. */
  function seek() {
    for (const light of /** @type {const} */ (['day', 'night'])) {
      const {season, sky} = wanted, slot = sky[light], name = roomSetName(season, light, slot), h = held[light];
      if ((h.coming?.name ?? h.shown?.name) === name) continue;
      h.coming?.controller.abort();
      h.coming = h.shown?.name === name ? null : {name, controller: new AbortController()};
      if (h.coming) void loadSet(light, h.coming, season, slot);
    }
  }
  async function loadManifest() {
    coming++;
    try {
      const url = new URL('./room/box/box.json', import.meta.url);
      const response = await fetch(url, {signal: candle.signal});
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const manifest = await response.json();
      if (candle.signal.aborted) return;
      if (manifest.coords.size[0] !== 4 * ROOM_PROBE_FACE_SIZE) {
        throw new Error('The panorama layout has changed');
      }
      box = manifest;
      uniforms.uProbeMin.value.fromArray(box.box.min);
      uniforms.uProbeMax.value.fromArray(box.box.max);
      uniforms.uProbeOrigin.value.fromArray(box.origin);
      for (let i = 0; i < candleSH.length; i++) candleSH[i].fromArray(box.maps.candle.sh[i]);
      void loadCandle();
      seek();
    } catch (error) {
      if (!candle.signal.aborted) console.warn('Room panorama manifest unavailable:', error);
    } finally { done(); }
  }

  return {
    uniforms,
    settled: () => coming === 0,
    /** The set on show by this light, or null. */
    shown: night => held[night ? 'night' : 'day'].shown,
    /** The half planes of the paper the Sun or Moon of the last update reaches (mesh-geometry.js); null: none comes to the box. */
    sunPlanes: () => planes,
    /** @param {string | null} season @param {import('./room-sky.js').Sky} sky */
    select(season, sky) {
      const first = !wanted;
      wanted = {season: season ?? 'winter', sky}; // the same stand-in as room-picture.js
      if (first) void loadManifest();
      else if (box) seek();
    },
    update(night, burn, keyUp, keyAt, candleColor) {
      const set = held[night ? 'night' : 'day'].shown;
      uniforms.uSunPaper.value.set(0, 0, 0); uniforms.uSun.value.set(0, 0, 0);
      uniforms.uSunMap.value = dark; planes = null;
      if (!set || (night && !candleMap)) {
        uniforms.uProbeExposure.value = 0;
        uniforms.uProbeMap.value = null;
        return false;
      }
      const {exposure, sheet, desk, matt, white, curve, shojiUp, sun, window, round, fall} = set.measured, amount = night ? burn : 0;
      uniforms.uProbeMap.value = night ? lit.texture(set.target, candleMap, amount) : set.target.texture;
      uniforms.uProbeExposure.value = exposure;
      for (let i = 0; i < sh.length; i++) {
        sh[i].fromArray(box.maps[set.name].sh[i]).addScaledVector(candleSH[i], amount);
      }
      const {x, y, z} = keyAt;
      // The directional approximation of the high shoji must reproduce its measured upward irradiance at the lid.
      const direct = night ? candleColor : shojiUp.map(value => value / keyUp);
      uniforms.uProbeDirect.value.fromArray(direct).multiplyScalar(exposure * (night ? burn * BAKED_FLAME_INTENSITY / (x * x + y * y + z * z) : 1));
      uniforms.uProbeWhite.value.fromArray(white); uniforms.uProbeCurve.value.fromArray(curve);
      uniforms.uPaperLight.value.fromArray(sheet); uniforms.uDeskLight.value.fromArray(desk); uniforms.uDeskMatt.value.fromArray(matt);
      uniforms.uFromWindow.value.fromArray(window); uniforms.uFromRound.value.fromArray(round);
      uniforms.uPaperFall.value = fall ?? [0, 0, 0, 0, 0]; // by night the candle's own fall is worked out where its shade is (ground-shadow.js)
      // What the paper has from out of doors, by night the moon's share of what falls on it under the box's middle (`sheet` is lit by both, the candle full).
      const sky = uniforms.uPaperSky.value.set(1, 1, 1);
      if (night) {
        upward(box.maps[set.name].sh, moonUp); upward(box.maps.candle.sh, waxUp).addScaledVector(uniforms.uProbeDirect.value, y / Math.hypot(x, y, z) / (exposure * Math.max(burn, 1e-3)));
        sky.copy(moonUp).divide(waxUp.add(moonUp));
      }
      // How much of `sheet` there is just now: all of it by day, by night what the candle does not give and as much of the rest as it burns.
      uniforms.uPaperRest.value.copy(sky).lerp(ONE, amount);
      // The paper beside the box, as its walls mirror it: the shoji's light does not reach it, nor most of the window's, nor the candle's while it burns.
      uniforms.uProbePaper.value.setScalar(IN_SHADE).multiply(night ? waxUp.copy(sky).lerp(ONE, 1 - burn) : sky);
      if (sun) {
        const [x0, z0, x1, z1] = sun.rect;
        uniforms.uSun.value.fromArray(sun.light).multiplyScalar(exposure); uniforms.uSunAt.value.fromArray(skyOf(set.season, set.slot).toward);
        uniforms.uSunPaper.value.fromArray(sun.over); uniforms.uSunDesk.value.fromArray(sun.desk);
        uniforms.uSunMap.value = set.sun.texture; uniforms.uSunRect.value.set(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0));
        planes = set.sun.planes;
      }
      return true;
    },
    dispose() {
      candle.abort();
      lit.dispose();
      for (const light of Object.values(held)) { light.coming?.controller.abort(); drop(light.shown); }
      candleMap?.dispose();
      dark.dispose();
      pmrem.dispose();
    },
  };
}
