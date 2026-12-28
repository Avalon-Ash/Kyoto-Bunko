import * as THREE from 'three';
import {ROOM} from './room.js';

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

/** The way to the season's sun, in plate space (bake-room.py takes it the same way from ROOM.sun). */
const sunAt = season => {
  const {toward: [x, z], high} = ROOM.sun, up = high[season] * Math.PI / 180, flat = Math.cos(up) / Math.hypot(x, z);
  return [x * flat, Math.sin(up), z * flat];
};

/** Irradiance on a face turned straight up, from three's nine coefficients (shGetIrradianceAt at y = 1). */
const upward = (sh, to) => to.fromArray(sh[0]).multiplyScalar(.886227).addScaledVector(scratch.fromArray(sh[1]), 2 * .511664).addScaledVector(scratch.fromArray(sh[6]), -.247708).addScaledVector(scratch.fromArray(sh[8]), -.429043);
const scratch = new THREE.Vector3(), moonUp = new THREE.Vector3(), waxUp = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
/** What the paper right by the box keeps of the light from out of doors, on the side the shadows fall (the traced box: .35 to .4 by day, .44 by night). */
const IN_SHADE = .4;

/** Owns two maps for the active season and one shared candle map. An incomplete lighting set uses the legacy room. */
export function createRoomProbe(renderer, doc, onReady) {
  const pmrem = new THREE.PMREMGenerator(renderer), lit = createNight(renderer);
  const sh = new THREE.SphericalHarmonics3().coefficients;
  const candleSH = new THREE.SphericalHarmonics3().coefficients;
  const uniforms = {
    uProbeMap: {value: null}, uProbeExposure: {value: 0}, uProbePaper: {value: new THREE.Vector3(1, 1, 1)},
    uProbeSH: {value: sh}, uProbeDirect: {value: new THREE.Vector3()},
    uProbeWhite: {value: new THREE.Vector3()}, uProbeCurve: {value: new THREE.Vector4()},
    uProbeMin: {value: new THREE.Vector3()}, uProbeMax: {value: new THREE.Vector3()}, uProbeOrigin: {value: new THREE.Vector3()},
    uSun: {value: new THREE.Vector3()}, uSunAt: {value: new THREE.Vector3(0, 1, 0)}, uSunEdge: {value: new THREE.Vector4(1, 0, 0, 1)}, uSunPaper: {value: new THREE.Vector3()}, uPaperLight: {value: new THREE.Vector3(.5, .5, .5)}, uPaperSky: {value: new THREE.Vector3(1, 1, 1)},
  };
  let active, box;
  const candle = new AbortController();
  const maps = new Map();
  let coming = 0; // how much has been asked for and has neither come nor failed
  const done = () => { coming--; onReady?.(); };
  async function load(name, signal) {
    coming++;
    try {
      const texture = await loadRoomPanorama(doc, box, name, signal);
      try {
        if (signal.aborted) return;
        const target = pmrem.fromEquirectangular(texture);
        if (renderer.getContext().isContextLost()) { target.dispose(); return; }
        maps.set(name, target);
        const moon = maps.get(`${active.name}.moon`), wax = maps.get('candle');
        if (moon && wax) lit.texture(moon, wax, 0); // its program is compiled now, not in the first frame by night
      } finally { texture.dispose(); }
    } catch (error) {
      if (!signal.aborted) console.warn(`Room panorama ${name} unavailable:`, error);
    } finally { done(); }
  }
  function releaseSeason() {
    if (!active) return;
    active.controller.abort();
    uniforms.uProbeMap.value = null;
    uniforms.uProbeExposure.value = 0;
    for (const name of active.maps) { maps.get(name)?.dispose(); maps.delete(name); }
  }
  function loadSeasonMaps() {
    for (const key of active.maps) void load(key, active.controller.signal);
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
      void load('candle', candle.signal);
      loadSeasonMaps();
    } catch (error) {
      if (!candle.signal.aborted) console.warn('Room panorama manifest unavailable:', error);
    } finally { done(); }
  }

  return {
    uniforms,
    settled: () => coming === 0,
    select(season) {
      const name = season ?? 'winter'; // the same stand-in as room-picture.js
      if (active?.name === name) return;
      const first = !active;
      releaseSeason();
      active = {name, controller: new AbortController(), maps: [`${name}.day`, `${name}.moon`]};
      if (first) void loadManifest();
      else if (box) loadSeasonMaps();
    },
    update(night, burn, keyUp, keyAt, candleColor) {
      const name = active.maps[Number(night)], base = maps.get(name), wax = maps.get('candle');
      uniforms.uSunPaper.value.set(0, 0, 0); uniforms.uSun.value.set(0, 0, 0);
      if (!base || (night && !wax)) {
        uniforms.uProbeExposure.value = 0;
        uniforms.uProbeMap.value = null;
        return false;
      }
      const measured = box.calibration[active.name], {exposure, sheet, white, curve} = measured[night ? 'night' : 'day'], amount = night ? burn : 0;
      uniforms.uProbeMap.value = night ? lit.texture(base, wax, amount) : base.texture;
      uniforms.uProbeExposure.value = exposure;
      for (let i = 0; i < sh.length; i++) {
        sh[i].fromArray(box.maps[name].sh[i]).addScaledVector(candleSH[i], amount);
      }
      const {x, y, z} = keyAt;
      // The directional approximation of the high shoji must reproduce its measured upward irradiance at the lid.
      const direct = night ? candleColor : measured.shojiUp.map(value => value / keyUp);
      uniforms.uProbeDirect.value.fromArray(direct).multiplyScalar(exposure * (night ? burn * BAKED_FLAME_INTENSITY / (x * x + y * y + z * z) : 1));
      uniforms.uProbeWhite.value.fromArray(white); uniforms.uProbeCurve.value.fromArray(curve);
      uniforms.uPaperLight.value.fromArray(sheet);
      // What the paper has from out of doors, by night the moon's share of what falls on it under the box's middle (`sheet` is lit by both, the candle full).
      const sky = uniforms.uPaperSky.value.set(1, 1, 1);
      if (night) {
        upward(box.maps[name].sh, moonUp); upward(box.maps.candle.sh, waxUp).addScaledVector(uniforms.uProbeDirect.value, y / Math.hypot(x, y, z) / (exposure * Math.max(burn, 1e-3)));
        sky.copy(moonUp).divide(waxUp.add(moonUp));
      }
      // The paper beside the box, as its walls mirror it: the shoji's light does not reach it, nor most of the window's, nor the candle's while it burns.
      uniforms.uProbePaper.value.setScalar(IN_SHADE).multiply(night ? waxUp.copy(sky).lerp(ONE, 1 - burn) : sky);
      if (!night && measured.sun) {
        uniforms.uSun.value.fromArray(measured.sun.light).multiplyScalar(exposure); uniforms.uSunAt.value.fromArray(sunAt(active.name));
        uniforms.uSunEdge.value.fromArray(measured.sun.edge); uniforms.uSunPaper.value.fromArray(measured.sun.over);
      }
      return true;
    },
    dispose() {
      releaseSeason();
      candle.abort();
      lit.dispose();
      for (const target of maps.values()) target.dispose();
      maps.clear();
      pmrem.dispose();
    },
  };
}
