// Negative-fill reference: gokayfem/glsl-studies, metals/lib/03_metallic_flake_clearcoat_car_paint.glsl (MIT, © 2026 Gökay Aydoğan).
// The room's lighting seam for three.js materials. The sphere from ADR 0028 stays available while the traced room loads.
import * as THREE from 'three';
import {ROOM} from './room.js';
import {BOX_INSIDE, BOX_WALLS, PAPER_Y} from './box.js';
import {BOX_INNER_SENDS, LID_SENDS, ROOM_GLSL, SUN_GLSL, DEVELOP_GLSL, roomLightGlsl, glslFloat} from './three-pack.js';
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
		if ( UNROLLED_LOOP_INDEX == 0 && ${KEY_UNIFORM}.w > 0. ) {
			vec3 toKey = ( viewMatrix * vec4( ${KEY_UNIFORM}.xyz, 1. ) ).xyz - geometryPosition;
			directLight.color *= dot( ${KEY_UNIFORM}.xyz, ${KEY_UNIFORM}.xyz ) / dot( toKey, toKey ); directLight.direction = normalize( toKey );
		}${traced ? `
		if ( UNROLLED_LOOP_INDEX == 1 && uSunPaper.g > 0. ) directLight.color *= kyotoSunBeam( kyotoWorldPosition() );
#ifdef KYOTO_RELIEF_SHADE
		if ( ( UNROLLED_LOOP_INDEX == 1 || ${KEY_UNIFORM}.w > 0. ) && directLight.color.g > 0. ) directLight.color *= kyotoReliefShade( directLight.direction, UNROLLED_LOOP_INDEX == 0 ); // not the shoji's: it is as wide as the wall and throws no such edge
#endif
		directLight.visible = UNROLLED_LOOP_INDEX == 0 || directLight.color.g > 0.;` : ''}`);
  if (traced) {
    const start = near.indexOf(KEY_LIGHT);
    near = near.slice(0, start) + roomShaderReplace(near.slice(start), DIRECTIONAL,
      `kyotoDirectSpecularWeight = UNROLLED_LOOP_INDEX == 0 && uProbeExposure > 0.0 && ${KEY_UNIFORM}.w == 0.0 ? 0.0 : 1.0; // the shoji is in the room's picture, the sun is not
		if ( directLight.visible ) ${DIRECTIONAL}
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
 * directional light, whose shadow map stays parallel) shines from where the candle is by night: `keyAt` as three-pack.js uKeyAt. Under the traced room
 * a second directional light is the sun, as far as it comes in (SUN_GLSL). Sun, moon and candle throw a raised piece's own small shadows (RELIEF_SHADE_GLSL).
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
uniform sampler2D uProbeMap;
uniform vec3 uProbeMin, uProbeMax, uProbeOrigin, uProbeDirect;
uniform float uProbeExposure; uniform vec3 uProbePaper; // the share of its light the paper keeps in the box's shadow
uniform vec3 uProbeWhite; // see kyotoShown
uniform vec3 uSun; // on a face turned to it, exposed
uniform vec3 uPaperLight; // what the sheet sends on out of the sun, as the picture is exposed and for its white
uniform vec3 uPaperRest; // how much of that there is just now (by night, as far as the candle burns)
${SUN_GLSL}${DEVELOP_GLSL}
uniform vec3 uProbeSH[9];
uniform vec3 ${TINT_UNIFORM}; uniform float ${GAIN_UNIFORM}; uniform vec4 ${KEY_UNIFORM};
float kyotoDirectSpecularWeight = 1.0;
vec3 kyotoProbeDiffuse(vec3 worldNormal);
vec3 kyotoProbeRadiance(vec3 worldPos, vec3 ray, float roughness);
vec3 kyotoProbeLevel(vec3 worldPos, vec3 ray, float level);
vec3 kyotoShown(vec3 c);
vec3 kyotoOnPaper(vec3 light, vec3 from, vec3 ray, float roughness);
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

// The room's picture was taken with no box on the paper. Where a ray lands on it, the light comes through the box or past it (soft: how far through, in
// plate units, before it is all gone; a window's shadow has a wide edge, a flame's a narrow one).
float kyotoThroughBox(vec3 at, vec3 k) {
  const vec2 HALF = vec2(${glslFloat(BOX_WALLS.lid.halfW)}, ${glslFloat(BOX_WALLS.lid.halfH)});
  vec2 side = mix(vec2(-1.0), vec2(1.0), greaterThan(k.xz, vec2(0.0))), flat_ = side * max(abs(k.xz), vec2(1e-4));
  vec2 enters = (-side * HALF - at.xz) / flat_, leaves = (side * HALF - at.xz) / flat_;
  return min(min(leaves.x, leaves.y), ${glslFloat(BOX_WALLS.lid.top - PAPER_Y)} / k.y) - max(max(enters.x, enters.y), 0.0);
}
/** light: what the panorama, taken with no box there, shows that way, exposed. */
vec3 kyotoOnPaper(vec3 light, vec3 from, vec3 ray, float roughness) {
  if (ray.y > -.01 || from.y > ${glslFloat(BOX_WALLS.lid.top - 1)}) return light; // what is on the lid sees the lid, not the paper
  vec3 at = from - ray * ((from.y - ${glslFloat(PAPER_Y)}) / ray.y);
  // How much of GGX's lobe lies past a straight edge on the paper is known: its slopes along one way are spread as alpha^2 / 2 (alpha^2 + m^2)^1.5, and the ray turns by twice the slope.
  float spread = max(1.0, 2.0 * roughness * roughness * distance(from, at) / -ray.y), soft = max(spread, ${KEY_UNIFORM}.w > 0.0 ? 4.0 : 30.0); // by day the shoji's own size blurs it as well
  float deep = kyotoThroughBox(at, normalize(${KEY_UNIFORM}.xyz - at * ${KEY_UNIFORM}.w));
  vec3 left = mix(vec3(1.0), uProbePaper, .5 + .5 * deep / sqrt(soft * soft + deep * deep));
  if (uSunPaper.g <= 0.0) return light * left;
  // So near, the lobe takes in another stretch of the paper than it does from where the panorama was taken, and the sun is on some of it: worked out from what the
  // sheet sends on.
  // The sun's picture is read at the level whose texel is as wide as the lobe's spread.
  float deepSun = -kyotoThroughBox(at, uSunAt), lod = max(log2(spread * uSunRect.z * float(textureSize(uSunMap, 0).x)), 0.0);
  float past = kyotoSunOnPaper(at.xz, lod) * (.5 + .5 * deepSun / sqrt(spread * spread + deepSun * deepSun));
  return uPaperLight / uProbeWhite * (left * uPaperRest + uSunPaper * past);
}

#if defined(KYOTO_IN_BOX) || defined(KYOTO_BAKED_RELIEF)
// What a white level face right here sends on, with nothing in its light.
vec3 kyotoWhiteLevel() {
  vec3 toKey = ${KEY_UNIFORM}.xyz - kyotoWorldPosition() * ${KEY_UNIFORM}.w;
  float fall = ${KEY_UNIFORM}.w > 0.0 ? dot(${KEY_UNIFORM}.xyz, ${KEY_UNIFORM}.xyz) / dot(toKey, toKey) : 1.0;
  return (max(shGetIrradianceAt(vec3(0.0, 1.0, 0.0), uProbeSH), vec3(0.0)) * uProbeExposure + uProbeDirect * fall * max(normalize(toKey).y, 0.0)) / PI;
}
#endif
#ifdef KYOTO_IN_BOX
// What the box's floor sends on. The floor is taken as evenly lit, and as reaching all the way round below the mouth.
vec3 kyotoBoxFloor() { return vec3(${BOX_INNER_SENDS.map(v => glslFloat(v)).join(', ')}) * kyotoWhiteLevel(); }
// How much of a lobe leaves by the mouth: the ray has to climb to it before it meets the wall on its way.
float kyotoOutOfBox(vec3 ray, float roughness) {
  const vec2 HALF = vec2(${glslFloat(BOX_INSIDE.halfW)}, ${glslFloat(BOX_INSIDE.halfH)});
  vec2 side = mix(vec2(-1.0), vec2(1.0), greaterThan(ray.xz, vec2(0.0))), wall = (side * HALF - vKyotoInBox.xz) / (side * max(abs(ray.xz), vec2(1e-4)));
  float climb = (${glslFloat(BOX_INSIDE.top)} - vKyotoInBox.y) / max(min(wall.x, wall.y), 1e-2), spread = max(2.0 * roughness * roughness, .02);
  return smoothstep(-spread, spread, ray.y - climb);
}
#endif
#ifdef KYOTO_BAKED_RELIEF
// Below a still piece lies the lid. How little of its light the lid sends on is in the piece's own share (kyotoBakedPiece), so here it is white. But that
// share is the metal's, which gathers from all round: the thin coat over it mirrors little else than the lid, and has the lid's darkness besides.
vec3 kyotoLidSends = vec3(1.0);
vec3 kyotoWhiteLid() { vec3 lid = kyotoWhiteLevel(); if (uSunPaper.g > 0.0) lid += uSun * max(uSunAt.y, 0.0) * kyotoSunBeam(kyotoWorldPosition()) / PI; return lid; }
#endif

#define KYOTO_LACQUER (material.clearcoat > .5) // of clear lacquer; the others are metal or paper under a thin coat
vec3 kyotoProbeDiffuse(vec3 worldNormal) {
  vec3 light = max(shGetIrradianceAt(worldNormal, uProbeSH), vec3(0.0)) * uProbeExposure;
  #ifdef KYOTO_BAKED_RELIEF
    if (uLightGain > 0.0) light = max(light + (PI * kyotoWhiteLid() - max(shGetIrradianceAt(vec3(0.0, -1.0, 0.0), uProbeSH), vec3(0.0)) * uProbeExposure) * (.5 - .5 * worldNormal.y) * vReliefStill, vec3(0.0));
  #endif
  #ifdef KYOTO_IN_BOX
    // A face turned down has all its light from the paper: that much of it is the floor's instead, as far as this one looks down.
    if (vKyotoInBox.w > .5) light = max(light + (PI * kyotoBoxFloor() - max(shGetIrradianceAt(vec3(0.0, -1.0, 0.0), uProbeSH), vec3(0.0)) * uProbeExposure) * (.5 - .5 * worldNormal.y), vec3(0.0));
  #endif
  return light;
}

vec3 kyotoProbeRadiance(vec3 worldPos, vec3 ray, float roughness) {
  #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
    vec3 dir = kyotoProbeDirection(worldPos, ray);
    vec3 light = textureCubeUV(uProbeMap, dir, roughness).rgb * uProbeExposure;
    #ifdef KYOTO_BAKED_RELIEF
      // How much of the lobe points below the level; as the piece rises it comes to see the paper beside the box instead.
      float spread = max(2.0 * roughness * roughness, .02);
      if (uLightGain > 0.0) light = mix(light, kyotoWhiteLid() * kyotoLidSends, (.5 - .5 * ray.y / sqrt(ray.y * ray.y + spread * spread)) * vReliefStill);
    #else
      #ifdef KYOTO_IN_BOX
        if (vKyotoInBox.w > .5) return mix(kyotoBoxFloor(), light, kyotoOutOfBox(ray, roughness));
      #endif
      light = kyotoOnPaper(light, worldPos, ray, roughness);
    #endif
    return light;
  #else
    return vec3(0.0);
  #endif
}

// One level of the blurred room, for a lobe that is always as wide: half the reads of kyotoProbeRadiance, which mixes two (PMREMGenerator, roughnessToMip).
vec3 kyotoProbeLevel(vec3 worldPos, vec3 ray, float level) {
  #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
    return bilinearCubeUV(uProbeMap, kyotoProbeDirection(worldPos, ray), level) * uProbeExposure;
  #else
    return vec3(0.0);
  #endif
}

// The box stands in the room's picture, so it is developed as that picture is, for the same white.
vec3 kyotoShown(vec3 c) { return kyotoDeveloped(max(c * uProbeWhite, vec3(0.0))); }
`;

/**
 * Keeps three's BRDFs and roughness filtering. The old PMREM also declares the identically sized CubeUV layout.
 * ownFinish: the program ends in mFinish instead of three's tone curve, and is developed there (patchNashijiRoom).
 * inBox: some of its faces are inside the box (box.js part over 1) and see that instead of the paper, which the panorama was taken over.
 */
export function patchTracedRoom(shader, {probe, tint, gain, keyAt, brush = false, shareReflections = false, bakedRelief = false, ownFinish = false, inBox = false}) {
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
  const defines = (bakedRelief ? '#define KYOTO_BAKED_RELIEF\n' : '') + (inBox ? '#define KYOTO_IN_BOX\nvarying vec4 vKyotoInBox; // where in the box at rest; whether it is in it\n' : '');
  if (inBox) shader.vertexShader = replace(replace(shader.vertexShader, '#include <common>', 'varying vec4 vKyotoInBox;\n$&'),
    '#include <project_vertex>', '$&\nvKyotoInBox = vec4(position, step(1.5, aPart));');
  shader.fragmentShader = replace(shader.fragmentShader, '#include <common>', defines + PROBE_DECLARATIONS + sharedLobes + '$&');
  let maps = THREE.ShaderChunk.lights_fragment_maps;
  const sample = 'getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )';
  if (brush) maps = replace(maps, sample, 'getIBLRadiance( geometryViewDir, kyotoBrushNormal(geometryNormal, geometryViewDir), material.roughness )');
  const coatSample = 'clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );';
  if (bakedRelief) maps = replace(maps, coatSample, `if (!KYOTO_LACQUER) kyotoLidSends = vec3(${LID_SENDS.map(v => glslFloat(v)).join(', ')});\n\t\t$&\n\t\tkyotoLidSends = vec3(1.0);`);
  if (shareReflections) {
    maps = replace(maps, 'radiance += iblRadiance;', '$&\n\tkyotoProbeBase = kyotoProbePolish = iblRadiance;');
    maps = replace(maps, coatSample, '$&\n\t\tkyotoProbePolish = clearcoatRadiance;');
  }
  shader.fragmentShader = replace(shader.fragmentShader, IBL_CHUNK, maps);
  if (!ownFinish) shader.fragmentShader = replace(shader.fragmentShader, '#include <tonemapping_fragment>',
    replace(THREE.ShaderChunk.tonemapping_fragment, 'gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );', 'gl_FragColor.rgb = uProbeExposure > 0.0 ? kyotoShown(gl_FragColor.rgb) : toneMapping(gl_FragColor.rgb);'));
  Object.assign(shader.uniforms, probe, {[TINT_UNIFORM]: tint, [GAIN_UNIFORM]: gain});
  patchLocalLights(shader, keyAt, true);
}

/** The inside and the tray use the lid's nashiji grain routines, with the room terms replaced; the lid and the walls build on this. */
export function patchNashijiRoom(pars) {
  const replace = roomShaderReplace;
  let source = replace(pars, 'vec3 mLightOf(float k,float p){', `
vec3 kyotoBoxKey, kyotoBoxSky;
vec3 kyotoThrown() { return mThrown * (kyotoBoxSky + kyotoBoxKey * mDk * mSh / PI); } // off what stands near, lit by the same light as this place
// What is left of the room's reflection here. By day the lamp is the shoji, in the room's picture: it counts by its own share of the light. By night the candle is not.
float kyotoSeen() {
  vec3 key = uKeyAt.w > 0.0 ? vec3(0.0) : kyotoBoxKey * mDk / PI;
  return dot(kyotoBoxSky * mOcc + key * mSh, vec3(1.0)) / max(dot(kyotoBoxSky + key, vec3(1.0)), 1e-5);
}
vec3 kyotoBoxSpecKey(){
  if (uProbeExposure <= 0.0) return mKeyC;
  return uKeyAt.w > 0.0 ? kyotoBoxKey / (PI * M_KEY) : vec3(0.0);
}
$&
  if (uProbeExposure > 0.0) {
    vec3 local = (kyotoBoxKey * mDk * k / PI + mPool()*mAtt*mDp*p*mPoolC) * mSh;
    return kyotoBoxSky * mOcc + kyotoThrown() + local;
  }
`);
  source = replace(source, 'vec3 mRoom(float rough){', `$&
  if (uProbeExposure > 0.0) {
    // The polished film and all underlying grains share three's two PMREM samples.
    return (rough == 0.0 ? kyotoProbePolish : kyotoProbeBase) * kyotoSeen() + kyotoThrown();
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
  source = replace(source, 'c=mCoated(c)*1.25;', 'c=mCoated(c);if(uProbeExposure>0.)return sRGBTransferOETF(vec4(kyotoShown(c),a));c*=1.25;');
  const glint = '*mKeyC+M_POOL';
  if (!source.includes(glint)) throw new Error(`room-env: missing nashiji glint ${glint}`);
  return source.replaceAll(glint, '*kyotoBoxSpecKey()+M_POOL');
}

/** Gives a program of the lid the traced room to read (kyotoProbeRadiance, kyotoProbeDiffuse), without three's own lighting, which the lid does not use. */
export function patchLidRoom(shader) {
  shader.fragmentShader = roomShaderReplace(shader.fragmentShader, '#include <common>', `${PROBE_DECLARATIONS}vec3 kyotoProbeBase = vec3(0.0), kyotoProbePolish = vec3(0.0);\n$&`);
  shader.fragmentShader = roomShaderReplace(shader.fragmentShader, '#include <envmap_physical_pars_fragment>', `${PROBE_GLSL}$&`);
}

/**
 * The lid's routines under the traced room, on top of what the walls take from it (patchNashijiRoom). Every chip mirrors the room by its own tilt, in
 * the lobe it has (M_CHIP_LOBE); its glint is the lobe it had, in the traced light. The lacquer over it all mirrors the room as clear lacquer does.
 * All of it is behind uProbeExposure: without the panoramas the lid is as it was.
 */
export function patchLidPars(pars) {
  const replace = roomShaderReplace;
  let source = patchNashijiRoom(pars).replace(`uniform vec3 ${TINT_UNIFORM};`, ''); // the lid's text has it, and PROBE_DECLARATIONS declares it for both
  source = replace(source, 'vec3 mLight(){return mLightOf(1.,1.);}', `
float kyotoGold = 1.0; // the candle in level gold, over what a white matt surface would send on: 1 by day, when the light is in the mirror
float kyotoGoldLevel(); float kyotoSunLevel(); // below, once the lobe of a chip is declared
vec3 mLight(){return mLightOf(kyotoGold,1.)+kyotoSun*mDs*kyotoSunGold/PI;}
// The levels of kyotoProbeLevel, each the nearest to what it stands for: cut gold and clear lacquer (roughness .11), a chip (.53: M_CHIP_LOBE is .58), ground powder (.67).
const float LID_POLISH = 6., LID_CHIP = 1., LID_BASE = 0.;
const float LID_FILM = 220.; // the candle's image in clear lacquer: a lobe about as wide as the flame is seen from the lid
float kyotoFloor = 1.0; // see patchLidFloors
vec3 kyotoFace; // the light a level flat chip sends on, as a share of its own colour
vec3 kyotoMirror(vec3 n, float level) { return kyotoProbeLevel(mWP, reflect(-uView, n), level); }
// By night the candle is not in the picture: a chip takes it by how it is turned (k: kyotoFlame), and the hand's lamp the same way (p); so it does the sun (s).
vec3 kyotoChipLight(vec3 room, float k, float p, float s) {
  return room * kyotoSeen() + kyotoThrown() + kyotoSun * mDs * s / PI + ((uKeyAt.w > 0.0 ? kyotoBoxKey * mDk * k / PI : vec3(0.0)) + mPool() * mAtt * mDp * p * mPoolC) * mSh;
}
// Light off the face of the lacquer itself: Fresnel for a dielectric of 1.5, of the room and, by night, of the flame.
vec3 kyotoFilm() {
  float c = clamp(dot(mN, uView), 0.05, 1.0), g = sqrt(1.25 + c * c);
  float f = .5 * pow2((g - c) / (g + c)) * (1.0 + pow2((c * (g + c) - 1.0) / (c * (g - c) + 1.0)));
  vec3 flame = uKeyAt.w > 0.0 ? kyotoBoxKey * mDk * mSh * (LID_FILM + 8.0) / (8.0 * PI) * pow(max(dot(mN, mHk), 0.0), LID_FILM) : vec3(0.0);
  if (kyotoSun.g > 0.0) flame += kyotoSun * mDs * (LID_FILM + 8.0) / (8.0 * PI) * pow(max(dot(mN, mHs), 0.0), LID_FILM);
  return f * (kyotoProbePolish * kyotoSeen() + kyotoThrown() + flame);
}`);
  source = replace(source, 'kyotoBoxKey * mDk * mSh / PI); }', 'kyotoBoxKey * mDk * mSh / PI + kyotoSun * mDs / PI); }');
  source = replace(source, 'if (uProbeExposure > 0.0) { mBand = 0.0; mSheen = 0.0; }', `if (uProbeExposure > 0.0) {
    mBand = 0.0; mSheen = 0.0;
    kyotoGold = uKeyAt.w > 0.0 ? kyotoGoldLevel() : 1.0;
    kyotoLamp = kyotoBoxKey;
    if (kyotoSunShade > 0.0) {
      kyotoSun = uSun * kyotoSunShade; mDs = max(dot(n, uSunAt), 0.0); mHs = normalize(uSunAt + uView);
      kyotoSunGold = kyotoSunLevel();
      // What glints does so by the stronger of the two; the shoji's shade, which every glint is multiplied by, is not the sun's.
      kyotoSunFirst = kyotoSun.g * mDs > kyotoBoxKey.g * mDk * mSh;
      if (kyotoSunFirst) { mSh = max(mSh, .001); mHk = mHs; kyotoLamp = kyotoSun / mSh; }
    }
    kyotoFloor = luminance(mLight()) / luminance(M_AMB * ROOM_AMB_DAY + M_KEY * uKey.y * ROOM_KEY_DAY);
  }`);
  // The two mirrors, once a pixel: spelled out at each use they would be sampled again in every branch.
  source = replace(source, 'kyotoBoxSky = kyotoProbeDiffuse(n) / PI;', '$&\n    kyotoProbePolish = kyotoMirror(n, LID_POLISH);');
  source = replace(source, 'mSetLight(n,worldPos);', `$&
  if (uProbeExposure > 0.0) { kyotoProbeBase = kyotoMirror(n, LID_BASE); kyotoFace = kyotoChipLight(kyotoProbeBase, kyotoGold, 1.0, kyotoSunGold); }
`);
  source = replace(source, 'rough == 0.0 ? kyotoProbePolish', 'rough < .5 ? kyotoProbePolish');
  // Gold is no paper: turned away from the flame it goes dark. Three's microfacet lobe, in Blinn's form for M_CHIP_LOBE, over the matt surface's N·L / PI.
  source = replace(source, 'float mFaceMean(vec3 h)', `
float kyotoFlame(float facing, float lobe, float gain, float lit) { // facing: the half vector's cosine; lit: the light's own with the ground; lobe, gain: M_CHIP_LOBE_MEAN's for all chips at once, or one chip's own
  const float alpha2 = 2. / (M_CHIP_LOBE + 2.);
  float shade = 2.0 / (lit + sqrt(alpha2 + (1.0 - alpha2) * lit * lit)); // Smith's shadowing, its N·L left to the caller's
  return shade * (M_CHIP_LOBE + 2.) / (8. * max(dot(mN, uView), .05)) * gain * pow(max(facing, 0.0), lobe);
}
float kyotoGoldLevel() { return kyotoFlame(dot(mN, mHk), M_CHIP_LOBE_MEAN, M_CHIP_LOBE_GAIN, mDk); }
float kyotoSunLevel() { return kyotoFlame(dot(mN, mHs), M_CHIP_LOBE_MEAN, M_CHIP_LOBE_GAIN, mDs); }
$&`);
  source = replace(source, 'k.light=mLightOf(mFace(nf,mHk,mFaceK),mFace(nf,mHp,mFaceP));', `if (uProbeExposure > 0.0) k.light = kyotoChipLight(kyotoMirror(nf, LID_CHIP), kyotoFlame(dot(nf, mHk), M_CHIP_LOBE, 1.0, mDk), mFace(nf,mHp,mFaceP), kyotoSun.g > 0.0 ? kyotoFlame(dot(nf, mHs), M_CHIP_LOBE, 1.0, mDs) : 0.0);
  else $&`);
  source = replace(source, 'vec3 L=mLight(),hueMul', 'vec3 L=uProbeExposure > 0.0 ? kyotoFace : mLight(),hueMul');
  // The lacquer's own shine: the room's and the flame's comes from kyotoFilm, over everything that has a film; here only the hand's lamp is left.
  source = replace(source, 'vec3 mCoat(){return (', `vec3 mCoat(){
  if (uProbeExposure > 0.0) { float lamp = max(dot(mN,mHp),0.); return vec3(1.,.95,.86)*mPool()*mAtt*mPoolC*mSh*(pow(lamp,220.)*.42+pow(lamp,36.)*.10)*mix(1.,M_AGE_GLOSS,uAge); }
  return (`);
  source = replace(source, 'c=mCoated(c);', `$&
#ifdef KYOTO_COAT_ON
  if (uProbeExposure > 0.0) c += kyotoFilm() * clamp(mKS+mKT+mKE, 0.0, 1.0);
#endif
`);
  source = replace(source, 'kyotoBoxKey*mDk*.45*mSh/PI', '(kyotoBoxKey*mDk*mSh+kyotoSun*mDs)*.45/PI');
  source = replace(source, 'vec3 kyotoBoxKey, kyotoBoxSky;', '$&\n// The sun, where it comes in (kyotoSunShade of it): what falls here on a face turned to it, how far this one is, its half vector, and its light in level gold, as kyotoGold is the candle\'s.\nfloat kyotoSunShade = 0.0, mDs = 0.0, kyotoSunGold = 0.0; vec3 kyotoSun = vec3(0.0), mHs = vec3(0.0, 1.0, 0.0);\nvec3 kyotoLamp; bool kyotoSunFirst = false; // the light mHk is of, and whether that is the sun');
  source = replace(source, 'return uKeyAt.w > 0.0 ? kyotoBoxKey', 'return uKeyAt.w > 0.0 || kyotoSunFirst ? kyotoLamp');
  // A flake's glint is the shoji's by day too: the room's picture is seen in the broad lobe only.
  source = source.replaceAll('*kyotoBoxSpecKey()+M_POOL', '*(uProbeExposure > 0.0 ? kyotoLamp / (PI * M_KEY) : mKeyC)+M_POOL');
  return patchLidFloors(source);
}

/** The sun on the lid, before its light is set: as far as it comes in, less what stands in it (three-renderer.js, its second shadow map). */
export const LID_SUN_GLSL = `
if (uSunPaper.g > 0.0) {
  kyotoSunShade = kyotoSunBeam(lidW);
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1
  if (receiveShadow && kyotoSunShade > 0.0) kyotoSunShade *= getShadow(directionalShadowMap[1], directionalLightShadows[1].shadowMapSize, directionalLightShadows[1].shadowIntensity,
    directionalLightShadows[1].shadowBias, directionalLightShadows[1].shadowRadius, directionalShadowMatrix[1] * vec4(lidW + lidN * directionalLightShadows[1].shadowNormalBias, 1.0));
#endif
}
`;
/**
 * The mesh's shadow starts late where a piece ends steep, and the sun would shine in at its foot. It comes in by the window, which is what the share of the
 * room a place still sees (open.r, the light picture) mostly counts: traced, under .3 of it there is no sun, and from .5 on there may be.
 */
export const LID_FOOT_GLSL = 'kyotoSunShade *= smoothstep(.25, .55, open.r);';

/**
 * The walls take what the lid does (patchLidPars). Seen from above they mirror the paper the box stands on, its own shadow with it, and are lit by what
 * lies in that mirror, not from their front.
 */
export function patchWallPars(pars) {
  let source = roomShaderReplace(patchLidPars(pars), 'return kyotoProbeLevel(mWP, reflect(-uView, n), level);', 'vec3 r = reflect(-uView, n); return kyotoOnPaper(kyotoProbeLevel(mWP, r, level), mWP, r, level < LID_POLISH ? .6 : .11);');
  source = roomShaderReplace(source, 'kyotoBoxSky = kyotoProbeDiffuse(n) / PI;', 'kyotoBoxSky = kyotoMirror(n, LID_BASE);');
  return roomShaderReplace(source, 'kyotoProbeBase = kyotoMirror(n, LID_BASE);', 'kyotoProbeBase = kyotoBoxSky;');
}
/** The wall's own part: the lip hides some of the room above it and none of the paper below, and what the closed box's bake throws on it is in the mirror now. */
export const patchWallRoom = source => patchLidFloors(roomShaderReplace(roomShaderReplace(source,
  'mWake=0.;mOcc=open.x;mSh=open.y;', '$&if(uProbeExposure>0.)mOcc=min(1.,.5+open.x);'),
  'mSetKey(vKyotoSideW);mSetLightAt(', 'if(uProbeExposure>0.)mThrown=vec3(0.);$&'));

/**
 * The lid's materials are written (floor + share × light), the floor being what they gave under the one light they were mixed in: the open lid by day.
 * Under another light the floor goes as that light does, or gold would glow in an unlit room.
 */
export const patchLidFloors = source => source.replace(/(?<=[(=])(\d?\.\d+)\+(\d?\.\d+\*(?:k\.light|L\b|mLight\(\)))/g, '$1*kyotoFloor+$2');
