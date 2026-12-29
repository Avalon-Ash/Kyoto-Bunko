// The visitor's hand candle on the room behind the box, as a layer of the scene (docs/adr/0054; its shader and where the lamp hangs: room-hand.js).
// Its pictures are asked for and its program compiled when the lamp is first lit by night; by day nothing of it is kept.
import * as THREE from 'three';
import {viewBox} from '../view.js';
import {readPng} from './png.js';
import {ROOM_REF} from './static-layout.js';
import {ROOM_HAND_FADE_SEC, ROOM_HAND_VERT_GLSL, buildRoomHandFragment, deskColorFor} from './room-hand.js';

/** Numbers as well, but such as can be mixed: bare.relief, which has the size the other two are taken down to. */
const RELIEF = {minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter};
const PICTURE = {...RELIEF, colorSpace: THREE.SRGBColorSpace};

/** @param {string} address @param {AbortSignal} signal */
async function fetched(address, signal) {
  const response = await fetch(address, {signal});
  if (!response.ok) throw new Error(`${address}: HTTP ${response.status}`);
  return response;
}
/** The number of the plane each pixel shows. Neighbours in number are nothing alike, so it is never scaled, mixed or read as a picture (png.js). @param {string} source @param {AbortSignal} signal */
async function planeTexture(source, signal) {
  const {width, height, data} = await readPng(await (await fetched(source, signal)).arrayBuffer());
  const texture = new THREE.DataTexture(data, width, height, THREE.RedFormat); // three's own defaults for one: nearest, no mipmaps, rows as they come
  texture.userData.source = source; texture.needsUpdate = true;
  return texture;
}
/**
 * @param {string | HTMLImageElement} source an address, or a picture that is here already
 * @param {Partial<THREE.Texture>} look @param {AbortSignal} signal @param {ImageBitmapOptions} [size]
 */
export async function roomTexture(source, look, signal, size) {
  const from = typeof source === 'string' ? await (await fetched(source, signal)).blob() : source;
  const image = await createImageBitmap(from, {colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...size});
  const texture = Object.assign(new THREE.Texture(image), {generateMipmaps: false, flipY: false, ...look});
  texture.userData.source = source; texture.needsUpdate = true;
  texture.addEventListener('dispose', () => image.close());
  return texture;
}

/**
 * @typedef {{shape: 'wide' | 'tall', picture: HTMLImageElement}} NightRoom The picture of the room by night that is up (backdrop.js room()): one object for as long as it is.
 * @param {{renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, paper: Record<string, THREE.IUniform>, curve: THREE.IUniform<THREE.Vector4>, onReady: () => void}} options
 * paper: the uniforms of ground-shadow.js, whose lamp, words and desk these are; curve: how the season's picture was developed (room-probe.js).
 */
export function createRoomHand({renderer, scene, camera, paper, curve, onReady}) {
  const none = new THREE.Texture();
  const uniforms = {
    uPlane: {value: none}, uAlbedo: {value: none}, uUnder: {value: none}, uRelief: {value: none},
    uHand: paper.uHand, uSheet: paper.uSheet, uRead: paper.uRead, uProbeCurve: curve,
    uViewBox: {value: new THREE.Vector4()}, uRoomRef: {value: new THREE.Vector3()}, uFade: {value: 0},
  };
  /** @type {NightRoom | null} */
  let asked = null, up = null; // the room last asked for; the one the textures are of
  let mesh = null, compiled = null, stop = new AbortController(), fade = 0;

  function build(bare) {
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({vertexShader: ROOM_HAND_VERT_GLSL, fragmentShader: buildRoomHandFragment(bare), uniforms, transparent: true, depthWrite: false, premultipliedAlpha: true}));
    mesh.renderOrder = -1; mesh.frustumCulled = false; mesh.visible = false; // over the box's shadow, under the box
    scene.add(mesh);
    compiled = renderer.compileAsync(mesh, camera, scene);
  }
  /** @param {NightRoom} room */
  async function load(room) {
    stop.abort(); stop = new AbortController(); asked = room;
    const {signal} = stop, made = [], ref = ROOM_REF[room.shape], half = {resizeWidth: Math.round(ref.w * ref.texel / 2), resizeHeight: Math.round(ref.h * ref.texel / 2), resizeQuality: /** @type {const} */ ('high')};
    try {
      // Asked for here and not above: node's tests read three-renderer.js, and import.meta.glob is Vite's.
      const {bare, plane, albedo, relief} = await (await import('./room-picture.js')).roomBare(room.shape);
      signal.throwIfAborted();
      if (!mesh) build(bare);
      const take = async (slot, source, make) => { if (uniforms[slot].value.userData.source !== source) made.push([slot, await make(source, signal)]); };
      const picture = (look, size) => source => roomTexture(source, look, signal, size);
      await Promise.all([compiled, take('uPlane', plane, planeTexture), take('uRelief', relief, picture(RELIEF)), take('uAlbedo', albedo, picture(PICTURE, half)), take('uUnder', room.picture, picture(PICTURE, half))]);
      signal.throwIfAborted();
      for (const [slot, texture] of made.splice(0)) { uniforms[slot].value.dispose(); uniforms[slot].value = texture; renderer.initTexture(texture); }
      uniforms.uRoomRef.value.set(ref.w, ref.h, ref.y);
      up = room; onReady();
    } catch (error) {
      for (const [, texture] of made) texture.dispose();
      if (signal.aborted) return;
      up = null; console.warn('The hand\'s lamp stays off the room:', error);
    }
  }
  function release() {
    stop.abort(); asked = up = compiled = null;
    if (!mesh) return;
    scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); mesh = null;
    for (const slot of [uniforms.uPlane, uniforms.uAlbedo, uniforms.uUnder, uniforms.uRelief]) { slot.value.dispose(); slot.value = none; }
  }
  return {
    /**
     * Before a frame. bright: how much of the lamp is lit; room: null in a picture taken without the page (study.js), which is no reason to let go of anything.
     * @param {{night: boolean, room: NightRoom | null, bright: number, still: boolean, dt: number, aspect: number, zoom: number, panX: number, panY: number}} frame
     */
    update({night, room, bright, still, dt, aspect, zoom, panX, panY}) {
      if (!night) release();
      if (mesh) mesh.visible = false;
      if (!night || !room) return;
      if (bright > 0 && room !== asked) void load(room);
      const here = Boolean(up && up.shape === room.shape && curve.value.y > 0); // how the picture was developed comes with the room the box mirrors
      fade = !here ? 0 : still || bright <= 0 ? 1 : Math.min(1, fade + dt / ROOM_HAND_FADE_SEC); // fades in only where the lamp was already over it
      if (mesh) mesh.visible = here && bright > 0;
      uniforms.uFade.value = fade;
      paper.uDeskColor.value.fromArray(deskColorFor(fade));
      const {left, bottom, halfW, halfH} = viewBox(aspect, zoom, panX, panY);
      uniforms.uViewBox.value.set(left, bottom, 2 * halfW, 2 * halfH);
    },
    /** It is fading in, and needs the next frame. */
    animating: () => Boolean(mesh?.visible && fade < 1),
    dispose: release,
  };
}
