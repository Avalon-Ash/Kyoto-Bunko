// Negative-fill reference: gokayfem/glsl-studies, metals/lib/03_metallic_flake_clearcoat_car_paint.glsl (MIT, © 2026 Gökay Aydoğan).
// The room's lighting seam for three.js materials. The sphere from ADR 0028 stays available while the traced room loads.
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
export function buildRoomEnvironment(renderer, size) {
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
  try { return pmrem.fromScene(room, ROOM_ENV.sigma, undefined, undefined, {size}); } finally { pmrem.dispose(); geometry.dispose(); material.dispose(); }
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
const DIRECTIONAL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';

/** Fails at compile time if the installed version of three no longer provides the intended seam. */
export function roomShaderReplace(source, anchor, replacement) {
  if (!source.includes(anchor)) throw new Error(`room-env: missing shader anchor ${anchor}`);
  return source.replace(anchor, replacement);
}

function patchLocalLights(shader, keyAt, traced) {
  const lights = roomShaderReplace(THREE.ShaderChunk.lights_pars_begin, POINT_FALLOFF,
    `( 1.0 + pow( lightDistance, decayExponent ) / ${ROOM.lamp.spread.toFixed(1)} )`);
  let near = roomShaderReplace(THREE.ShaderChunk.lights_fragment_begin, KEY_LIGHT, `${KEY_LIGHT}
		if ( ${KEY_UNIFORM}.w > 0. ) {
			vec3 toKey = ( viewMatrix * vec4( ${KEY_UNIFORM}.xyz, 1. ) ).xyz - geometryPosition;
			directLight.color *= dot( ${KEY_UNIFORM}.xyz, ${KEY_UNIFORM}.xyz ) / dot( toKey, toKey ); directLight.direction = normalize( toKey );
		}`);
  if (traced) {
    const start = near.indexOf(KEY_LIGHT);
    near = near.slice(0, start) + roomShaderReplace(near.slice(start), DIRECTIONAL,
      `kyotoDirectSpecularWeight = uProbeExposure > 0.0 && ${KEY_UNIFORM}.w == 0.0 ? 0.0 : 1.0;
		${DIRECTIONAL}
		kyotoDirectSpecularWeight = 1.0;`);
  }
  shader.uniforms[KEY_UNIFORM] = keyAt;
  shader.fragmentShader = roomShaderReplace(roomShaderReplace(shader.fragmentShader, LIGHTS_CHUNK, lights), KEY_CHUNK, near);
}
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
  patchLocalLights(shader, keyAt, false);
  shader.uniforms[TINT_UNIFORM] = uniform; shader.uniforms[GAIN_UNIFORM] = gain;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nuniform vec3 ${TINT_UNIFORM}; uniform float ${GAIN_UNIFORM}; uniform vec4 ${KEY_UNIFORM};`)
    .replace(IBL_CHUNK, `${IBL_CHUNK}
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  radiance *= ${TINT_UNIFORM} * ${GAIN_UNIFORM}; clearcoatRadiance *= ${TINT_UNIFORM} * ${GAIN_UNIFORM};
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectDiffuse )
  iblIrradiance *= ${TINT_UNIFORM} * ${GAIN_UNIFORM};
#endif`);
}

const PROBE_DECLARATIONS = `
uniform sampler2D uProbeMap, uProbeCandle;
uniform vec3 uProbeMin, uProbeMax, uProbeOrigin, uProbeDirect;
uniform float uProbeExposure, uProbeBurn;
uniform vec3 uProbeSH[9];
uniform vec3 ${TINT_UNIFORM}; uniform float ${GAIN_UNIFORM}; uniform vec4 ${KEY_UNIFORM};
float kyotoDirectSpecularWeight = 1.0;
vec3 kyotoProbeDiffuse(vec3 worldNormal);
vec3 kyotoProbeRadiance(vec3 worldPos, vec3 ray, float roughness);
`;

const PROBE_GLSL = `
vec3 shGetIrradianceAt(in vec3 normal, in vec3 shCoefficients[9]);

vec3 kyotoWorldPosition() {
  // Invert the rigid view transform of the interpolated, posed vertex, including tilt and relief motion.
  return ((vec4(-vViewPosition, 1.0) - viewMatrix[3]) * viewMatrix).xyz;
}

vec3 kyotoProbeDirection(vec3 worldPos, vec3 ray) {
  // r186 getParallaxCorrectNormal: the nearest outgoing wall, with an independent capture point.
  vec3 from = clamp(worldPos, uProbeMin, uProbeMax);
  bvec3 forward = greaterThan(ray, vec3(0.0));
  vec3 face = mix(uProbeMin, uProbeMax, forward);
  vec3 denominator = mix(vec3(-1.0), vec3(1.0), forward) * max(abs(ray), vec3(1e-6));
  vec3 distance = mix((face - from) / denominator, vec3(1e20), lessThan(abs(ray), vec3(1e-6)));
  return from + ray * min(min(distance.x, distance.y), distance.z) - uProbeOrigin;
}

vec3 kyotoProbeDiffuse(vec3 worldNormal) {
  return max(shGetIrradianceAt(worldNormal, uProbeSH), vec3(0.0)) * uProbeExposure;
}

vec3 kyotoProbeRadiance(vec3 worldPos, vec3 ray, float roughness) {
  #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
    vec3 dir = kyotoProbeDirection(worldPos, ray);
    vec3 light = textureCubeUV(uProbeMap, dir, roughness).rgb;
    if (uProbeBurn > 0.0) light += uProbeBurn * textureCubeUV(uProbeCandle, dir, roughness).rgb;
    #ifdef KYOTO_BAKED_RELIEF
      // The old still-piece bake already traces the paper below the box. As the piece rises, its baked share goes away.
      bool hitsDesk = dir.y <= uProbeMin.y - uProbeOrigin.y + 1e-3;
      if (uLightGain > 0.0 && hitsDesk) light *= 1.0 - vReliefStill;
    #endif
    return light * uProbeExposure;
  #else
    return vec3(0.0);
  #endif
}
`;

/** Keeps three's BRDFs and roughness filtering. The old PMREM also declares the identically sized CubeUV layout. */
export function patchTracedRoom(shader, {probe, tint, gain, keyAt, brush = false, shareReflections = false, bakedRelief = false}) {
  const replace = roomShaderReplace;
  const envChunk = '#include <envmap_physical_pars_fragment>';
  const physicalChunk = '#include <lights_physical_pars_fragment>';
  let env = THREE.ShaderChunk.envmap_physical_pars_fragment;
  env = replace(env, 'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );',
    'if (uProbeExposure > 0.0) return kyotoProbeDiffuse( worldNormal );\n\t\t\t$&');
  env = replace(env, 'return PI * envMapColor.rgb * envMapIntensity;', `return PI * envMapColor.rgb * envMapIntensity * ${TINT_UNIFORM} * ${GAIN_UNIFORM};`);
  env = replace(env, 'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', `
    vec3 incidentRadiance = vec3(0.0);
    if (uProbeExposure > 0.0) {
      incidentRadiance = kyotoProbeRadiance(kyotoWorldPosition(), reflectVec, roughness);
    } else {
      incidentRadiance = textureCubeUV(envMap, envMapRotation * reflectVec, roughness).rgb * envMapIntensity * ${TINT_UNIFORM} * ${GAIN_UNIFORM};
    }`);
  env = replace(env, 'return envMapColor.rgb * envMapIntensity;', 'return incidentRadiance;');
  let physical = THREE.ShaderChunk.lights_physical_pars_fragment;
  for (const lobe of ['clearcoatSpecularDirect += ccIrradiance', 'sheenSpecularDirect += irradiance', 'reflectedLight.directSpecular += irradiance']) {
    physical = replace(physical, lobe, '$& * kyotoDirectSpecularWeight');
  }
  shader.fragmentShader = replace(shader.fragmentShader, envChunk, PROBE_GLSL + env);
  shader.fragmentShader = replace(shader.fragmentShader, physicalChunk, physical);
  const sharedLobes = shareReflections ? 'vec3 kyotoProbeBase = vec3(0.0), kyotoProbePolish = vec3(0.0);\n' : '';
  const bakeDefine = bakedRelief ? '#define KYOTO_BAKED_RELIEF\n' : '';
  shader.fragmentShader = replace(shader.fragmentShader, '#include <common>', bakeDefine + PROBE_DECLARATIONS + sharedLobes + '$&');
  let maps = THREE.ShaderChunk.lights_fragment_maps;
  const sample = 'getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )';
  if (brush) maps = replace(maps, sample, 'getIBLRadiance( geometryViewDir, kyotoBrushNormal(geometryNormal, geometryViewDir), material.roughness )');
  if (shareReflections) {
    maps = replace(maps, 'radiance += iblRadiance;', '$&\n\tkyotoProbeBase = kyotoProbePolish = iblRadiance;');
    maps = replace(maps, 'clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );',
      '$&\n\t\tkyotoProbePolish = clearcoatRadiance;');
  }
  shader.fragmentShader = replace(shader.fragmentShader, IBL_CHUNK, maps);
  Object.assign(shader.uniforms, probe, {[TINT_UNIFORM]: tint, [GAIN_UNIFORM]: gain});
  patchLocalLights(shader, keyAt, true);
}

/** The wall and tray use the lid's nashiji grain routines, with the room terms replaced only in these programs. */
export function patchNashijiRoom(pars) {
  const replace = roomShaderReplace;
  let source = replace(pars, 'vec3 mLightOf(float k,float p){', `
vec3 kyotoBoxKey, kyotoBoxSky;
float kyotoWallBaked = 0.0;
vec3 kyotoBoxSpecKey(){
  if (uProbeExposure <= 0.0) return mKeyC;
  return uKeyAt.w > 0.0 ? kyotoBoxKey / (PI * M_KEY) : vec3(0.0);
}
$&
  if (uProbeExposure > 0.0) {
    vec3 bake = mThrown * (M_AMB*mAmbC + M_KEY*mKey.y*mKeyC);
    vec3 local = (kyotoBoxKey * mDk * k / PI + mPool()*mAtt*mDp*p*mPoolC) * mSh;
    return kyotoBoxSky * mOcc * (1.0 - kyotoWallBaked) + bake + local;
  }
`);
  source = replace(source, 'vec3 mRoom(float rough){', `$&
  if (uProbeExposure > 0.0) {
    // The polished film and all underlying grains share three's two PMREM samples.
    return (rough == 0.0 ? kyotoProbePolish : kyotoProbeBase) * mix(1.0, mOcc, .7);
  }
`);
  source = replace(source, 'mN=n;mWP=worldPos;', `$&
  if (uProbeExposure > 0.0) {
    vec3 toKey = uKeyAt.xyz - worldPos;
    kyotoBoxKey = uProbeDirect * (uKeyAt.w > 0.0 ? dot(uKeyAt.xyz,uKeyAt.xyz)/dot(toKey,toKey) : 1.0);
    kyotoBoxSky = kyotoProbeDiffuse(n) / PI;
  }
`);
  source = replace(source, 'mSheen=exp(-s*s*M_SHEEN_WIDTH)*mix(.6,1.,mSh)*dim;', '$&\n  if (uProbeExposure > 0.0) { mBand = 0.0; mSheen = 0.0; }');
  source = replace(source, '*mKeyC+mPool()*mAtt*pow', '*kyotoBoxSpecKey()+mPool()*mAtt*pow');
  const veil = 'mAmbC*.55*mOcc+mKeyC*mDk*.45*mSh';
  source = replace(source, veil, `uProbeExposure > 0.0 ? kyotoBoxSky*.55*mOcc + kyotoBoxKey*mDk*.45*mSh/PI : ${veil}`);
  const glint = '*mKeyC+M_POOL';
  if (!source.includes(glint)) throw new Error(`room-env: missing nashiji glint ${glint}`);
  return source.replaceAll(glint, '*kyotoBoxSpecKey()+M_POOL');
}
