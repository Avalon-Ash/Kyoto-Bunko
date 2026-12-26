import * as THREE from 'three';

// Measured inputs from the same bake as box.json (site a4ed2eb7ebe8fdb8). Paper is the luminance of the
// 13×13 patch in the linear wide day and fully lit night passes (bake-room.py sheet_middle). Shoji is
// its emitted radiance integrated against max(0, direction.y) through bake-box-room.py's visibility mask.
export const ROOM_PROBE_SITE = 'a4ed2eb7ebe8fdb8';
const MEASURED = {
  spring: {paper: [0.08307915, 0.02213919], shojiUp: [0.17037285, 0.15041458, 0.11017350]},
  summer: {paper: [0.06786128, 0.02212543], shojiUp: [0.09808710, 0.09666289, 0.07119045]},
  autumn: {paper: [0.09204168, 0.02212485], shojiUp: [0.29711214, 0.21163542, 0.11470325]},
  winter: {paper: [0.08000081, 0.02196360], shojiUp: [0.17370041, 0.14362857, 0.10260237]},
};
// paper_target(): theme.css's paper colour mixed with the mean of the fibre tile, in sRGB bytes.
const PAPER_SRGB = [[236.653841, 231.503974, 217.777841], [63.678187, 79.696740, 127.758187]];
const PAPER_TARGET = PAPER_SRGB.map(rgb => {
  const linear = new THREE.Color().setRGB(...rgb.map(v => v / 255), THREE.SRGBColorSpace);
  return linear.r * .2126 + linear.g * .7152 + linear.b * .0722;
});

/** Inverse of three r186 NeutralToneMapping for a grey patch (exposure factored out). */
function exposedGrey(target) {
  const toe = .08, offset = .04, compression = .8 - offset, shoulder = 1 - compression;
  if (target < toe - offset) return Math.sqrt(target / 6.25);
  if (target < compression) return target + offset;
  return shoulder ** 2 / (1 - target) - shoulder + compression + offset;
}

/** Match the paper target as exposure_for() does, using the renderer's display curve. Both night terms share one exposure. */
export const paperExposure = (season, night) => {
  const time = Number(night);
  return exposedGrey(PAPER_TARGET[time]) / MEASURED[season].paper[time];
};

// The directional approximation of the high shoji must reproduce its measured upward irradiance at the lid.
export const shojiIrradiance = (season, keyUp) => MEASURED[season].shojiUp.map(value => value / keyUp);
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

/** Owns two maps for the active season and one shared candle map. An incomplete lighting set uses the legacy room. */
export function createRoomProbe(renderer, doc, onReady) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const sh = new THREE.SphericalHarmonics3().coefficients;
  const candleSH = new THREE.SphericalHarmonics3().coefficients;
  const uniforms = {
    uProbeMap: {value: null}, uProbeCandle: {value: null}, uProbeBurn: {value: 0}, uProbeExposure: {value: 0},
    uProbeSH: {value: sh}, uProbeDirect: {value: new THREE.Vector3()},
    uProbeMin: {value: new THREE.Vector3()}, uProbeMax: {value: new THREE.Vector3()}, uProbeOrigin: {value: new THREE.Vector3()},
  };
  let active, box;
  const candle = new AbortController();
  const maps = new Map();
  async function load(name, signal) {
    try {
      const texture = await loadRoomPanorama(doc, box, name, signal);
      try {
        if (signal.aborted) return;
        const target = pmrem.fromEquirectangular(texture);
        if (renderer.getContext().isContextLost()) { target.dispose(); return; }
        maps.set(name, target);
      } finally { texture.dispose(); }
      onReady?.();
    } catch (error) {
      if (!signal.aborted) console.warn(`Room panorama ${name} unavailable:`, error);
    }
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
    try {
      const url = new URL('./room/box/box.json', import.meta.url);
      const response = await fetch(url, {signal: candle.signal});
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const manifest = await response.json();
      if (candle.signal.aborted) return;
      if (manifest.site !== ROOM_PROBE_SITE || manifest.coords.size[0] !== 4 * ROOM_PROBE_FACE_SIZE) {
        throw new Error('The panorama layout or paper calibration has changed');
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
    }
  }

  return {
    uniforms,
    select(season) {
      const name = Object.hasOwn(MEASURED, season) ? season : 'winter'; // the same stand-in as room-picture.js
      if (active?.name === name) return;
      const first = !active;
      releaseSeason();
      active = {name, controller: new AbortController(), maps: [`${name}.day`, `${name}.moon`]};
      if (first) void loadManifest();
      else if (box) loadSeasonMaps();
    },
    update(night, burn, keyUp, keyAt, candleColor) {
      const name = active.maps[Number(night)], base = maps.get(name), wax = maps.get('candle');
      if (!base || (night && !wax)) {
        uniforms.uProbeExposure.value = 0;
        uniforms.uProbeMap.value = uniforms.uProbeCandle.value = null;
        return false;
      }
      const exposure = paperExposure(active.name, night), amount = night ? burn : 0;
      uniforms.uProbeMap.value = base.texture;
      uniforms.uProbeCandle.value = wax?.texture ?? null;
      uniforms.uProbeBurn.value = amount;
      uniforms.uProbeExposure.value = exposure;
      for (let i = 0; i < sh.length; i++) {
        sh[i].fromArray(box.maps[name].sh[i]).addScaledVector(candleSH[i], amount);
      }
      const {x, y, z} = keyAt;
      const direct = night ? candleColor : shojiIrradiance(active.name, keyUp);
      uniforms.uProbeDirect.value.fromArray(direct).multiplyScalar(exposure * (night ? burn * BAKED_FLAME_INTENSITY / (x * x + y * y + z * z) : 1));
      return true;
    },
    dispose() {
      releaseSeason();
      candle.abort();
      uniforms.uProbeCandle.value = null;
      for (const target of maps.values()) target.dispose();
      maps.clear();
      pmrem.dispose();
    },
  };
}
