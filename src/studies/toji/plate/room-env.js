// Negative-fill reference: gokayfem/glsl-studies, metals/lib/03_metallic_flake_clearcoat_car_paint.glsl (MIT, © 2026 Gökay Aydoğan).
// The environment map the pieces mirror (scene.environment), and the seam that tints it by day and night. The only place an
// environment is built (docs/adr/0028). It is the room of room.js: the same GLSL function the lid calls per pixel
// (three-pack.js roomLightGlsl), drawn on a sphere around the box and prefiltered by three's PMREMGenerator.
import * as THREE from 'three';
import {ROOM} from './room.js';
import {ROOM_GLSL, roomLightGlsl} from './three-pack.js';
import {normalize} from '../geometry.js';

/**
 * gain: scene.environmentIntensity by day and by night (the brightness of the room in the pieces; colour is roomTint's job).
 * sigma: the blur PMREMGenerator.fromScene gives the scene, in radians. The room's smallest feature must stay over 4 × sigma
 *   (the window's soft edge spans acos(window.edge.sharp) ≈ 42°; a lattice in the window would need this re-set).
 * window: peak window radiance before the flag. The key light is the same window: this is only its image in polished metal, so it stays low. roomEnvScale also scales the sky to preserve its ratio to the window.
 * fill: sky relative to the lid's sky-to-window ratio (1 = the lid's); the flag attenuates both sources in its direction.
 * flag: offset and radius in angular window radii (from ROOM.window.edge.sharp). Offset runs from the window towards
 *   the zenith and beyond. Depth is the fraction of incident room radiance intercepted at the centre, before PMREM.
 * radius: of the sphere the room is drawn on (inside PMREM's near and far; the value itself shows nowhere).
 */
export const ROOM_ENV = {
  gain: {day: 1.1, night: .65}, sigma: .04, window: 1.5, fill: .95, radius: 10,
  flag: {offset: 2.1, radius: 1.35, depth: .5},
};

/** What multiplies the lid's own figures to give the map's radiance: the window's middle comes out at ROOM_ENV.window. */
export const roomEnvScale = () => ROOM_ENV.window / ROOM.window.gain.sharp;

const ROOM_ENV_VERT_GLSL = `
varying vec3 vRoomDir;
void main(){vRoomDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
/** The room by day, along every direction from the box: the lid's sky and window (roughness 0: PMREM does the blurring). */
const ENV_ROOM = roomLightGlsl({r: 'r', rough: '0.', key: 'uKey', keyC: 'ROOM_KEY_DAY', ambC: 'ROOM_AMB_DAY'});
export const ROOM_ENV_FRAG_GLSL = `
${ROOM_GLSL}
uniform vec3 uKey; uniform float uScale, uFill;
uniform vec3 uFlagDir; uniform vec2 uFlagEdge; uniform float uFlagDepth;
varying vec3 vRoomDir;
void main(){
  vec3 r=normalize(vRoomDir);
  ${ENV_ROOM.terms}
  gl_FragColor=vec4(uScale*(uFill*${ENV_ROOM.sky}+${ENV_ROOM.window}),1.);
  float flagMask=smoothstep(uFlagEdge.x,uFlagEdge.y,dot(r,uFlagDir));
  gl_FragColor.rgb-=gl_FragColor.rgb*(uFlagDepth*flagMask);
}`;

/** Builds the environment map; the caller owns the returned render target (its .texture goes to scene.environment). */
export function buildRoomEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer), room = new THREE.Scene();
  const geometry = new THREE.SphereGeometry(ROOM_ENV.radius, 48, 24);
  const key = new THREE.Vector3(...normalize(ROOM.keyDir));
  const windowRadius = Math.acos(ROOM.window.edge.sharp);
  const tiltAxis = new THREE.Vector3(-key.z, 0, key.x).normalize(); // key crossed with room up
  const flagDir = key.clone().applyAxisAngle(tiltAxis, ROOM_ENV.flag.offset * windowRadius);
  const flagRadius = ROOM_ENV.flag.radius * windowRadius;
  // A penumbra one bake blur wide inside the rim; the material roughness filters it further.
  const edge = new THREE.Vector2(Math.cos(flagRadius), Math.cos(flagRadius - ROOM_ENV.sigma));
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, vertexShader: ROOM_ENV_VERT_GLSL, fragmentShader: ROOM_ENV_FRAG_GLSL,
    uniforms: {
      uKey: {value: key}, uScale: {value: roomEnvScale()}, uFill: {value: ROOM_ENV.fill},
      uFlagDir: {value: flagDir}, uFlagEdge: {value: edge}, uFlagDepth: {value: ROOM_ENV.flag.depth},
    },
  });
  room.add(new THREE.Mesh(geometry, material));
  try { return pmrem.fromScene(room, ROOM_ENV.sigma); } finally { pmrem.dispose(); geometry.dispose(); material.dispose(); }
}

const hue = c => c.map(v => v / Math.max(...c));
/**
 * The colour the environment's light is multiplied by, [r, g, b]. The one map is baked in the day's colours; by night it
 * takes the hue the window's light takes on the lid (key.night over key.day, brightness taken out: that is ROOM_ENV.gain's).
 * The sky's night hue differs a little from the window's; the map has one tint, the window's (docs/adr/0028).
 */
export const roomTint = night => night ? hue(ROOM.key.night).map((v, i) => v / hue(ROOM.key.day)[i]) : [1, 1, 1];

const TINT_UNIFORM = 'uRoomTint', GAIN_UNIFORM = 'uRoomGain', KEY_UNIFORM = 'uKeyFrom';
const IBL_CHUNK = '#include <lights_fragment_maps>';
const KEY_CHUNK = '#include <lights_fragment_begin>', KEY_LIGHT = 'getDirectionalLightInfo( directionalLight, directLight );';
const LIGHTS_CHUNK = '#include <lights_pars_begin>', POINT_FALLOFF = 'max( pow( lightDistance, decayExponent ), 0.01 )';
/**
 * Multiplies what a MeshStandard/Physical material takes from the environment map by uRoomTint, right after three.js samples
 * it and before anything else is added: the ambient light and the lights are other lamps and are not tinted.
 * Depends on three's chunk and variable names (lights_fragment_maps: radiance, clearcoatRadiance, iblIrradiance; r186);
 * throws when the chunk is not there, so an upgrade of three fails loudly instead of losing the tint.
 * The visitor's lamp (the one point light) takes the fall-off of ROOM.lamp in place of three's point source. The key light (the one
 * directional light, whose shadow map stays parallel) shines from where the candle is by night: `keyAt` as three-pack.js uKeyAt.
 */
export function patchRoomTint(shader, uniform, gain, keyAt) {
  if (!shader.fragmentShader.includes(IBL_CHUNK)) throw new Error('room-env: three.js fragment shader has no lights_fragment_maps chunk to tint');
  const lights = THREE.ShaderChunk.lights_pars_begin;
  if (!shader.fragmentShader.includes(LIGHTS_CHUNK) || !lights.includes(POINT_FALLOFF)) throw new Error('room-env: three.js lights_pars_begin has no point light fall-off to soften');
  const near = THREE.ShaderChunk.lights_fragment_begin;
  if (!shader.fragmentShader.includes(KEY_CHUNK) || !near.includes(KEY_LIGHT)) throw new Error('room-env: three.js lights_fragment_begin has no directional light to bring near');
  shader.uniforms[TINT_UNIFORM] = uniform; shader.uniforms[GAIN_UNIFORM] = gain; shader.uniforms[KEY_UNIFORM] = keyAt;
  shader.fragmentShader = shader.fragmentShader
    .replace(LIGHTS_CHUNK, lights.replace(POINT_FALLOFF, `( 1.0 + pow( lightDistance, decayExponent ) / ${ROOM.lamp.spread.toFixed(1)} )`))
    .replace(KEY_CHUNK, near.replace(KEY_LIGHT, `${KEY_LIGHT}
		if ( ${KEY_UNIFORM}.w > 0. ) {
			vec3 toKey = ( viewMatrix * vec4( ${KEY_UNIFORM}.xyz, 1. ) ).xyz - geometryPosition;
			directLight.color *= dot( ${KEY_UNIFORM}.xyz, ${KEY_UNIFORM}.xyz ) / dot( toKey, toKey ); directLight.direction = normalize( toKey );
		}`))
    .replace('#include <common>', `#include <common>\nuniform vec3 ${TINT_UNIFORM}; uniform float ${GAIN_UNIFORM}; uniform vec4 ${KEY_UNIFORM};`)
    .replace(IBL_CHUNK, `${IBL_CHUNK}
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  radiance *= ${TINT_UNIFORM} * ${GAIN_UNIFORM}; clearcoatRadiance *= ${TINT_UNIFORM} * ${GAIN_UNIFORM};
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectDiffuse )
  iblIrradiance *= ${TINT_UNIFORM} * ${GAIN_UNIFORM};
#endif`);
}
