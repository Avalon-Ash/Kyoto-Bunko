// The makie plate drawn with three.js (docs/archive/2026-12-21-MAKIE_THREE_PLAN.md): {setWard, prefetch, draw, poke, active, dispose}.
// The only drawing pipeline since 2026-11-16; where it cannot run, ../renderer.js shows the still picture (static-plate.js).
//
// What it draws: the box and the lid, whose ground (layer 0) is a makie shader over baked relief maps, and everything standing on or
// lying over it as relief pieces (reliefs.js, docs/adr/0035), moved by createLife → DataTexture → onBeforeCompile, with one shadow map.
import * as THREE from 'three';
import {PLATE, MAT, rand} from './vocab.js';
import {PLATES, LAYERS, hasPlate, preparePlate, createLife, partAt} from './parts.js';
import {paintLayer, identMaps, bakeDensityField, bakeContactField, bakeSoftField} from './bake.js';
import {cancelBuild, finishBuildInTasks, stepBuild, TASK_SLICE_MS} from './ward-build.js';
import {composeInSteps, COMPOSE_STEP} from './compose.js';
import {blankStats} from './fillers.js';
import {buildBox, BOX_VERTEX, BOX_WALLS, FITTINGS, PAPER_Y, ROLLS_SHOWN} from './box.js';
import {GROUND_SHADOW_VERT_GLSL, GROUND_SHADOW_FRAG_GLSL, PAPER_REACH, READ_BOXES, daylightShade} from './ground-shadow.js';
import {handLampPosition} from './room-hand.js';
import {createRoomHand} from './room-hand-layer.js';
import {PART_VERTEX, stretchWithin} from './mesh-geometry.js';
import {createCord, cordTube, CORD_MAT} from './cord.js';
import {stepSpring} from './spring.js';
import {groundPoint, normalize, trailIntensity} from '../geometry.js';
import {handOnScreen} from '../view.js';
import {MESH_COAT, lookOf} from './mat.js';
import {FEEL} from '../feel.js';
import {LID} from './lid.js';
import {REST_SHADE, restShade, stood, afloat, afloatShade, afloatUp, risesAsOne, sceneUp} from './rest-shade.js';
import {
  BRUSH_REFLECTION_GLSL, MATERIALS, agedSpec, CONTACT, BOX_MATERIALS, GROUND_LID, STATE_WIDTH, STATE_HEIGHT, packLifeState,
  sliceBox, PART_KIRIKANE_GLSL, BOX_MOTION_GLSL, BOX_GROUND_GLSL, BOX_GROUND_DEPTH_GLSL,
  RELIEF_MOTION_GLSL, RELIEF_ATLAS_GLSL, WATER_LINE_GLSL, RELIEF_SHADE_GLSL, RELIEF_STACK_GLSL, STACK, SILVER_WEAR_GLSL, BAKED_LIGHT_GLSL, DENSITY, COAT, COAT_GLSL,
  MAKIE_GROUND_PARS_GLSL, MAKIE_GROUND_FRAG_GLSL, MAKIE_BORDER_FRAG_GLSL,
  BOX_SIDE_VERT_GLSL, BOX_SIDE_PARS_GLSL, BOX_SIDE_FRAG_GLSL, BOX_INNER_FRAG_GLSL, BOX_PAPER_FRAG_GLSL, LEAF_GOLD, ageFromYears,
} from './three-pack.js';
import {reliefsByMaterial, reliefAtlasUrl, reliefLightUrl} from './reliefs.js';
import {currentSeason, currentSky} from './season.js';
import {ageFromSearch} from './age.js';
import {EYE, TARGET, NEAR, FAR} from './camera.js';
import {ROOM, roomTime, candleWaver, BAKED_LIGHT} from './room.js';
import flame from './room/flame.json' with {type: 'json'};
import {SHADOW_REF} from './static-layout.js';
import {ROOM_ENV, buildRoomEnvironment, roomTint, patchTracedRoom, patchNashijiRoom, patchLidRoom, patchLidPars, patchLidFloors, LID_SUN_GLSL, LID_FOOT_GLSL, patchWallPars, patchWallRoom, roomShaderReplace} from './room-env.js';
import {createRoomProbe, ROOM_PROBE_FACE_SIZE} from './room-probe.js';

/** ?coat=0..1: the shared tinted-lacquer coat (three-pack COAT, docs/plans/2026-11-16-coat.md). 0 compiles none of it; the default is COAT_DEFAULT. */
const COAT_DEFAULT = 1; // the recommended strength once the user has chosen (docs/agent-runs/2026-11-16-coat.md)
const COAT_RAW = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('coat') : null;
const COAT_PARAM = COAT_RAW === null ? COAT_DEFAULT : Number(COAT_RAW);
const COAT_ON = Number.isFinite(COAT_PARAM) && COAT_PARAM > 0 ? Math.min(1, COAT_PARAM) : 0;
const COAT_DEFINE = COAT_ON > 0 ? '#define KYOTO_COAT_ON\n' : '';
/** Scales what lies under the coat (the base's four light terms) by the film's transmittance T. */
const coatApply = (lift, cls) => `\n{\n  vec3 kyotoCoatNW = inverseTransformDirection(normal, viewMatrix);\n  vec3 kyotoCoatTT = kyotoCoatPart(kyotoCoatNW, ${lift}, ${cls});\n  reflectedLight.directDiffuse *= kyotoCoatTT; reflectedLight.indirectDiffuse *= kyotoCoatTT;\n  reflectedLight.directSpecular *= kyotoCoatTT; reflectedLight.indirectSpecular *= kyotoCoatTT;\n}`;
/** Cut foil laid on a built-up piece is the plate's own kirikane and kirigin (mat.js). */
const foilGlsl = (name, mat) => { const {r, g, b} = new THREE.Color(lookOf(mat).mesh.color); return `const vec3 ${name}=vec3(${[r, g, b].map(v => v.toFixed(4)).join(',')});\n`; };
/** Gold ground and polished: the metal's own reflectance at normal incidence (linear), a little under pure gold for its silver. */
const GOLD_BARE_GLSL = 'const vec3 K_GOLD_BARE=vec3(.96,.70,.31);\n';
const FOIL_GLSL = GOLD_BARE_GLSL + foilGlsl('K_FOIL_GOLD', MAT.kirikane) + foilGlsl('K_FOIL_SILVER', MAT.kirigin);
/**
 * What the room sends a relief piece, less what stands in the way and more what that throws back: the piece's baked share (`kyotoBakedPiece`),
 * worked out towards the fixed camera in the piece's own material, so one figure serves its matt light, its mirror and its clear coat alike.
 * A piece that is not lying still, or has no picture yet, goes by how deep a hollow it is in.
 */
const reliefOcclusion = stack => `
{
  vec3 kyotoShare = vec3(${stack ? `1. - ${STACK.shut.toFixed(3)} * kyotoLay.y` : '1.'});
  if (uLightGain > 0.) kyotoShare = mix(kyotoShare, kyotoBakedPiece(vReliefUv), vReliefStill);
  reflectedLight.indirectDiffuse *= kyotoShare; reflectedLight.indirectSpecular *= kyotoShare;
  #if defined( USE_CLEARCOAT )
    clearcoatSpecularIndirect *= kyotoShare;
  #endif
}`;
/** The lacquer on a built-up piece (kyotoStack): what fixes the powder of takamaki-e, a pale coat; over a shishiai slope, the ground's own amber. */
const STACK_COAT = `
{
  vec3 kyotoCoatNW = inverseTransformDirection(normalize(vNormal), viewMatrix);
  vec3 kyotoCoatTT = kyotoCoatT(mix(K_COAT_AT, K_COAT_AS, uStack.w), kyotoLay.z, clamp(dot(kyotoCoatNW,uCoatV),0.,1.), clamp(dot(kyotoCoatNW,uCoatL),0.,1.));
  reflectedLight.directDiffuse *= kyotoCoatTT; reflectedLight.indirectDiffuse *= kyotoCoatTT;
  reflectedLight.directSpecular *= kyotoCoatTT; reflectedLight.indirectSpecular *= kyotoCoatTT;
}`;
/** Material kinds emitted by the renderer's dev mask hook. */
export const MATERIAL_KIND = Object.freeze({relief: 'relief', box: 'box', cord: 'cord'});

const VIEW = normalize(EYE.map((v, i) => v - TARGET[i])), KEY = normalize(ROOM.keyDir);
const KEY_DISTANCE = 700; // of the window's shadow camera from the middle of the lid; the candle's stands in the flame (flameCamera)
/**
 * The sun's shadow camera takes in the box where the lid is now, shut or open. plate units. headroom: the tallest a piece stands over the lid, W_MINAMI's pagoda;
 * sway: how far the vertex shader may move a piece from where it rests (standing, leaning); margin: from the camera to the nearest of the box, as NEAR
 */
const SUN_SHADOW = Object.freeze({headroom: 280, sway: 60, margin: 50});
/** The key light's shadow. soft: PCF radius in texels, wide for a window, narrow for a flame, whose edge is sharp. bias: how far along its normal a point is held off the map, in plate units; a candle this low needs it small, or the shade under a low relief is lost. */
const SHADOW_EDGE = Object.freeze({window: {soft: 6, bias: 1.2}, flame: {soft: 2, bias: .3}});
/** Held off the shadow map toward the light, as a share of the camera's depth: under a plate unit over the window's even depth; of the flame's, which thins with distance, .8 unit in the middle of the lid and 2 at its far corner. */
const SHADOW_DEPTH_BIAS = Object.freeze({window: -.0006, flame: -.00015});
/**
 * The shadow camera of the candle: it stands in the flame, so shadows spread from it, and looks at the middle of the lid (three.js turns it there).
 * It takes in the lid and all over it up to the flame; what stands higher throws its shade up, past the lid. room: how much more, for the flame's wavering, a share of the view.
 */
export function flameCamera({halfW, halfH}, room = .06) {
  const camera = new THREE.PerspectiveCamera(), [, high] = ROOM.candle.at, seen = new THREE.Box3(), corner = new THREE.Vector3();
  camera.position.set(...ROOM.candle.at); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
  for (const x of [-halfW, halfW]) for (const y of [0, high]) for (const z of [-halfH, halfH]) {
    corner.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    seen.expandByPoint(corner.set(corner.x / -corner.z, corner.y / -corner.z, -corner.z));
  }
  const {min, max} = seen, half = (1 + room) * Math.max(-min.x, -min.y, max.x, max.y), across = max.x - min.x, down = max.y - min.y;
  Object.assign(camera, {fov: THREE.MathUtils.radToDeg(2 * Math.atan(half)), aspect: 1, near: min.z * .6, far: max.z * 1.2});
  camera.setViewOffset(2 * half, 2 * half, half + min.x - room * across, half - max.y - room * down, across * (1 + 2 * room), down * (1 + 2 * room));
  return camera;
}
const SHADOW_STRENGTH = .8; // Shadow intensity [0..1] so cast shadows are not pitch-black

/** Procedural gold-powder normal map: random small tilted flakes on a flat tangent-space field. No external image. */
export function bakeFlakeNormal(doc, size = 256) {
  const canvas = doc.createElement('canvas'); canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d'), r = rand(7);
  ctx.fillStyle = 'rgb(128,128,255)'; ctx.fillRect(0, 0, size, size);
  // Nashiji powder is fine and dense (Hatsune trousseau close-ups): many small flat flakes, gentle tilt.
  for (let i = 0; i < 5200; i++) {
    const x = r() * size, y = r() * size, rad = .9 + r() * 1.6, a = r() * 6.283, sides = 4 + Math.floor(r() * 2);
    ctx.fillStyle = `rgb(${Math.round(128 + (r() - .5) * 80)},${Math.round(128 + (r() - .5) * 80)},240)`;
    ctx.beginPath();
    for (let k = 0; k < sides; k++) { const t = a + k / sides * 6.283, s = rad * (.7 + r() * .5); ctx[k ? 'lineTo' : 'moveTo'](x + Math.cos(t) * s, y + Math.sin(t) * s); }
    ctx.closePath(); ctx.fill();
    // Wrap the flakes that cross an edge so the map tiles.
    for (const [ox, oy] of [[size, 0], [-size, 0], [0, size], [0, -size]]) if (x < rad * 2 || y < rad * 2 || x > size - rad * 2 || y > size - rad * 2) {
      ctx.save(); ctx.translate(ox, oy); ctx.beginPath();
      for (let k = 0; k < sides; k++) { const t = a + k / sides * 6.283; ctx[k ? 'lineTo' : 'moveTo'](x + Math.cos(t) * rad, y + Math.sin(t) * rad); }
      ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(1 / 16, 1 / 16);
  return texture;
}

/**
 * @param {WebGL2RenderingContext} gl the canvas's WebGL2 context
 * @param {HTMLCanvasElement} canvas
 * @param {() => void} onReady called once the first plate's shaders have compiled and it can be drawn (loading() turns false)
 * @param {(error: unknown) => void} onFailure switches the owning renderer to the still picture
 */
export function createThreeRenderer(gl, canvas, onReady, onFailure) {
  const steps = createThreeRendererInSteps(gl, canvas, onReady, onFailure);
  for (;;) { const step = steps.next(); if (step.done) return step.value; }
}

/**
 * The same renderer, set up in steps: it yields after each heavy part (the environment map, the baked textures, the box) so the
 * page can drive it with ward-build.js and stay responsive while three.js starts (L3d P2, docs/plans/2026-11-26-boot.md).
 * Closing it early (return()) frees what it had built.
 * @param {WebGL2RenderingContext} gl
 * @param {HTMLCanvasElement} canvas
 * @param {() => void} onReady
 * @param {(error: unknown) => void} onFailure
 */
export function* createThreeRendererInSteps(gl, canvas, onReady, onFailure) {
  const doc = canvas.ownerDocument;
  const renderer = new THREE.WebGLRenderer({canvas, context: gl, antialias: true, alpha: true});
  let disposed = false, failed = false, compiled = false, compiling = false;
  /** @param {unknown} error */
  function reportFailure(error) {
    if (disposed || failed) return;
    failed = true;
    // Wait for three.js to finish using the program and for drawNeighbour to restore the active ward before disposal.
    queueMicrotask(() => { if (!disposed) onFailure(error); });
  }
  renderer.debug.checkShaderErrors = true;
  renderer.debug.onShaderError = (context, program, vertex, fragment) => {
    if (context.isContextLost()) return; // study.js handles the context-loss event and restoration
    const logs = [context.getProgramInfoLog(program), context.getShaderInfoLog(vertex), context.getShaderInfoLog(fragment)];
    reportFailure(new Error(['Plate shader program failed to link', ...logs.filter(Boolean)].join('\n')));
  };
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const disposables = [];
  const own = object => { disposables.push(object); return object; };

  const scene = new THREE.Scene();
  let built = false;
  // Not re-indented: the whole setup below runs inside this try, whose finally frees a setup that was closed or threw.
  try {
  try {
    const env = own(buildRoomEnvironment(renderer, ROOM_PROBE_FACE_SIZE));
    scene.environment = env.texture;
  } catch (error) { if (!failed) console.warn('Environment map unavailable:', error); }
  const roomProbe = own(createRoomProbe(renderer, doc, () => { if (!disposed && !failed && compiled) onReady?.(); }));
  yield 'renderer-environment';

  // The camera is the page's: view and projection come in as one matrix and are split into three's two.
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, NEAR, FAR);
  camera.position.set(...EYE); camera.up.set(0, 1, 0); camera.lookAt(...TARGET); camera.updateMatrixWorld(true);
  const pageMatrix = new THREE.Matrix4();

  const ambient = new THREE.AmbientLight('#ffffff', .5);
  const key = new THREE.DirectionalLight('#ffffff', 3);
  key.position.set(...KEY).multiplyScalar(KEY_DISTANCE);
  const shadowSize = canvas.clientWidth < 700 ? 1024 : 2048;
  Object.assign(key.shadow.camera, {left: -480, right: 480, top: 420, bottom: -420, near: 50, far: 1500});
  key.castShadow = true; key.shadow.mapSize.set(shadowSize, shadowSize);
  const keyCamera = {window: key.shadow.camera, flame: flameCamera(LID.picture)};
  key.shadow.intensity = SHADOW_STRENGTH;
  key.shadow.camera.updateProjectionMatrix();
  const lamp = new THREE.PointLight(ROOM.lamp.color, 0, 0, 2);
  // The sun, where the season's comes in to the box. The rest of the year it stays in the scene, dark and with its shadows not drawn: the programs are made for two.
  const sun = new THREE.DirectionalLight('#ffffff', 0);
  sun.castShadow = true; sun.shadow.mapSize.set(shadowSize, shadowSize); sun.shadow.bias = -.0006; sun.shadow.radius = 1;
  const sunRight = new THREE.Vector3(), sunUp = new THREE.Vector3(), corner = new THREE.Vector3(); // the first two as three.js's own lookAt turns the camera
  /**
   * Points the sun's shadow camera from the way `toward` at the box as the lid stands at `opening` (0 shut to 1), and has it take in no more than the box and
   * the lid cover from there: over the whole sphere round an open box, a texel is up to twice as wide and shows as steps where the sun gets in under the lid.
   */
  const fitSun = (toward, opening) => {
    const {halfW, halfH, top} = BOX_WALLS.lid, rise = top + LID.open.lift * opening, high = rise + SUN_SHADOW.headroom, slid = LID.open.slide * opening;
    const reach = Math.hypot(halfW, halfH + slid / 2, (high - PAPER_Y) / 2) + SUN_SHADOW.sway, away = reach + SUN_SHADOW.margin;
    sun.target.position.set(0, (high + PAPER_Y) / 2, -slid / 2);
    sun.position.copy(toward).multiplyScalar(away).add(sun.target.position);
    sunRight.set(toward.z, 0, -toward.x).normalize(); sunUp.crossVectors(toward, sunRight);
    let left = Infinity, right = -Infinity, bottom = Infinity, over = -Infinity;
    for (const x of [-halfW, halfW]) for (const z of [-halfH, halfH]) for (const [y, back] of [[PAPER_Y, 0], [top, 0], [rise, slid], [high, slid]]) {
      corner.set(x, y, z - back).sub(sun.target.position); const across = corner.dot(sunRight), along = corner.dot(sunUp);
      left = Math.min(left, across); right = Math.max(right, across); bottom = Math.min(bottom, along); over = Math.max(over, along);
    }
    const {sway, margin} = SUN_SHADOW, camera = sun.shadow.camera;
    Object.assign(camera, {left: left - sway, right: right + sway, bottom: bottom - sway, top: over + sway, near: margin, far: away + reach});
    camera.updateProjectionMatrix();
    sun.shadow.normalBias = Math.max(camera.right - camera.left, camera.top - camera.bottom) / 2 / shadowSize; // half a texel of the map
  };
  sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true;
  scene.add(ambient, key, key.target, sun, sun.target, lamp);

  // Per-part motion, written every frame: row 0 = (sway, stand, rise, glow), row 1 = (dx, dz, lift, group).
  const stateData = new Float32Array(STATE_WIDTH * STATE_HEIGHT * 4);
  const stateTexture = own(new THREE.DataTexture(stateData, STATE_WIDTH, STATE_HEIGHT, THREE.RGBAFormat, THREE.FloatType));
  stateTexture.minFilter = stateTexture.magFilter = THREE.NearestFilter; stateTexture.needsUpdate = true;
  const stoodData = new Uint8Array(REST_SHADE.width * REST_SHADE.height), stoodTexture = own(new THREE.DataTexture(stoodData, REST_SHADE.width, REST_SHADE.height, THREE.RedFormat, THREE.UnsignedByteType));
  stoodTexture.minFilter = stoodTexture.magFilter = THREE.LinearFilter; stoodTexture.unpackAlignment = 1; stoodTexture.needsUpdate = true;
  const dummyRgba = own(new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType)); dummyRgba.needsUpdate = true;
  const dummyRg = own(new THREE.DataTexture(new Uint8Array([0, 0]), 1, 1, THREE.RGFormat, THREE.UnsignedByteType)); dummyRg.unpackAlignment = 1; dummyRg.needsUpdate = true;
  const dummySoft = own(new THREE.DataTexture(new Uint16Array([0]), 1, 1, THREE.RedFormat, THREE.HalfFloatType)); dummySoft.unpackAlignment = 1; dummySoft.needsUpdate = true;
  // Dev only: ?dens=off leaves the ground's powder at its flat density (and skips the bake), ?dens=view paints the field, ?dens=mask paints plain ground magenta (for measuring), ?dens=contact paints the contact field.
  const densMode = import.meta.env.DEV ? new URLSearchParams(location.search).get('dens') : null;
  // Dev only: ?clock=<ms> pins every clock the picture depends on (the shader's uTime, the creatures' time; the pointer's trails are
  // left out), so that two pictures of the same code are the same pixels (scripts/plate-diff.mjs). The app's own animation clock is not
  // touched: cabinets still switch and the lid still opens.
  const clockParam = import.meta.env.DEV ? new URLSearchParams(location.search).get('clock') : null;
  const fixedClock = clockParam !== null && clockParam !== '' && !Number.isNaN(Number(clockParam)) ? Number(clockParam) : null;
  // Dev only: ?cold gives the ground shader a used uniform with a new name on every load, so the browser's shader cache misses and the
  // first visit's compile can be measured (docs/plans/2026-11-18-material-table.md §8.12). Without it the shader text is unchanged.
  const coldProbe = import.meta.env.DEV && new URLSearchParams(location.search).has('cold') ? `uCold${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` : '';
  // Dev only: ?ground has the lid and the box's walls paint their reflectance (what they send the camera over what a white thing would, square root), and the
  // pieces what they are made of; window.__kyotoGround hands over the lid from straight above, the two near walls laid flat, and the pieces laid out
  // as their atlas is, for the path tracer (scripts/bake-light.py).
  const groundProbe = import.meta.env.DEV && new URLSearchParams(location.search).has('ground'), laidFlat = {value: 0};
  const LAID = {walls: 1, piece: 2, finish: 3}; // piece: colour, square root; finish: metalness, roughness, whether under clear lacquer
  if (!groundProbe) roomProbe.select(currentSeason(), currentSky());
  // Dev only: ?matSwap=21:19,2:3 draws material 21 as 19 and 2 as 3 on the lid, so that ground-shader paths no ward uses can be exercised.
  const matSwap = new Map(/** @type {[number, number][]} */ (import.meta.env.DEV ? (new URLSearchParams(location.search).get('matSwap') ?? '').split(',').filter(Boolean).map(pair => pair.split(':').map(Number)) : []));
  // How old the box looks when no frame says (0 is as new; every ageing effect is scaled by it): ?years=N or ?age=0..1, else the
  // default (age.js, the same reading the page's age slider starts from).
  const ageValue = ageFromSearch(typeof location !== 'undefined' ? location.search : '');
  const neutralDens = own(new THREE.DataTexture(new Uint8Array([128]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType)); neutralDens.unpackAlignment = 1; neutralDens.needsUpdate = true;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const trails = Array.from({length: FEEL.trailMaxPoints}, () => new THREE.Vector3());
  const shared = {
    uState: {value: stateTexture}, uTilt: {value: new THREE.Matrix3()}, uOpening: {value: 0}, uRolls: {value: ROLLS_SHOWN.all},
    uSoft0: {value: dummySoft}, uIdent0: {value: dummyRg}, uFine0: {value: dummyRgba}, uDens: {value: neutralDens}, uContact: {value: dummyRgba}, uStood: {value: stoodTexture}, uAfloat: {value: dummyRgba}, uAfloatAt: {value: new THREE.Vector4()}, uAfloatUp: {value: -1}, uDensMean: {value: .5}, uDensView: {value: densMode === 'view' ? 1 : densMode === 'mask' ? 2 : densMode === 'contact' ? 3 : densMode === 'kiri' ? 4 : densMode === 'coat' ? 6 : 0},
    uRelief: {value: dummyRgba}, uLight: {value: dummyRgba}, uLightMap: {value: new THREE.Vector4()}, uLightGain: {value: 0}, uLightUp: {value: 0},
    uView: {value: new THREE.Vector3(...VIEW)}, uKey: {value: new THREE.Vector3(...KEY)}, uLamp: {value: new THREE.Vector3(0, ROOM.lamp.height, 0)},
    uKeyAt: {value: new THREE.Vector4(...KEY, 0)}, uKeyC: {value: new THREE.Vector3()}, uRoomLit: {value: 1},
    uTime: {value: 0}, uNight: {value: 1}, uPresence: {value: 0}, uPx: {value: 1}, uTrails: {value: trails},
    uAge: {value: ageValue}, uRoomTint: {value: new THREE.Vector3(...roomTint(true))},
    ...roomProbe.uniforms,
    uCoatK: {value: 0}, uCoatUp: {value: new THREE.Vector3(0, 1, 0)}, uCoatV: {value: new THREE.Vector3(...VIEW)}, uCoatL: {value: new THREE.Vector3(...KEY)},
  };
  shared.uCoatK.value = COAT_ON * shared.uAge.value;
  if (import.meta.env.DEV) window.__kyotoPlateUniforms = shared; // scripts/plate-shot.mjs flips uDensView to mask the lid
  // Dev only: the three.js renderer, to read the programs' shader sources (timing a shader's compile outside the browser's caches:
  // docs/plans/2026-11-18-material-table.md 8.12).
  if (import.meta.env.DEV) window.__kyotoRenderer = renderer;
  // Dev only: paints the materials a measurement names magenta and gives them back (scripts/plate-shot.mjs PLATE_MASK,
  // scripts/plate-room-stats.mjs). want = {names: [material names] or null for any, kinds: [relief|box|cord]}; null restores.
  if (import.meta.env.DEV) {
    const masked = new Map();
    window.__kyotoPlateMask = want => {
      for (const [m, was] of masked) { m.color.copy(was.color); m.emissive.copy(was.emissive); m.emissiveIntensity = was.intensity; }
      masked.clear();
      if (!want) return 0;
      scene.traverse(object => {
        const m = object.material, tag = m?.userData?.kyoto;
        if (!tag || masked.has(m) || !want.kinds.includes(tag.kind) || (want.names && !want.names.includes(tag.name))) return;
        masked.set(m, {color: m.color.clone(), emissive: m.emissive.clone(), intensity: m.emissiveIntensity});
        m.color.set(0x000000); m.emissive.set(0xff00ff); m.emissiveIntensity = 1 / tag.glowBase;
      });
      return masked.size;
    };
  }
  const flake = own(bakeFlakeNormal(doc));
  yield 'flake-normal';
  const NORMAL_FIX = THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');
  const GLOW_BASE = {plain: 1, glow: .3}; // how much of its emissive a material shows at rest (a glowing one keeps most for the hand)
  const bindRoom = (shader, material, options) => patchTracedRoom(shader, {
    probe: roomProbe.uniforms, tint: shared.uRoomTint, gain: roomGainOf(material), keyAt: shared.uKeyAt, ...options,
  });
  const bindGlow = (shader, spec, material, options) => {
    Object.assign(shader.uniforms, shared);
    if (spec.brushBend) {
      shader.uniforms.uBrushBend = {value: spec.brushBend};
      shader.vertexShader = 'varying vec3 vKyotoBrushAxis;\n' + shader.vertexShader;
      shader.fragmentShader = BRUSH_REFLECTION_GLSL + '\n' + shader.fragmentShader;
    }
    shader.uniforms.uGlowBase = {value: spec.glow ? GLOW_BASE.glow : GLOW_BASE.plain};
    shader.uniforms.uGlowGain = {value: spec.glow ? 1.8 : 0};
    bindRoom(shader, material, {brush: Boolean(spec.brushBend), shareReflections: spec.nashijiSide || spec.nashijiInner, ownFinish: spec.nashijiSide, ...options});
  };
  /** Marks a material with what it is, for the dev mask (window.__kyotoPlateMask): the table's name and the kind of thing it paints. */
  const tag = (material, spec, kind) => { material.userData.kyoto = {name: spec.name, kind, glowBase: spec.glow ? GLOW_BASE.glow : GLOW_BASE.plain}; };
  /** A piece of the box, lit by its own normals whichever way its faces wind. Its look is its material's own columns (mat.js meshLook). */
  const patchBoxMaterial = (material, spec) => {
    tag(material, spec, MATERIAL_KIND.box);
    const isCoat = COAT_ON > 0 && spec.coat !== 'none', coatClass = MESH_COAT[spec.coat];
    material.customProgramCacheKey = () => `kyoto-kyotoBox-${spec.glow ? 1 : 0}${isCoat ? '-coat-v1' : ''}`;
    material.onBeforeCompile = shader => {
      bindGlow(shader, spec, material, spec.nashijiSide ? {} : {inBox: true});
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${BOX_MOTION_GLSL}\nattribute float aShut; varying float vShut;`)
        .replace('#include <beginnormal_vertex>', 'vec3 kyotoP; vec3 objectNormal; kyotoBox(position, normal, kyotoP, objectNormal);')
        .replace('#include <begin_vertex>', `vec3 transformed = kyotoP; vShut = uRolls==${ROLLS_SHOWN.alone}?0.:aShut;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying float vGlow, vShut; uniform float uGlowBase, uGlowGain;${isCoat ? `\n${COAT_GLSL}` : ''}`)
        .replace('#include <normal_fragment_begin>', NORMAL_FIX)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= uGlowBase + vGlow * uGlowGain;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>',
        `#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= 1. - vShut; reflectedLight.indirectSpecular *= 1. - vShut;${isCoat ? coatApply(coatClass === MESH_COAT.sunk ? '8.' : '16.', coatClass) : ''}`);
    };
    return material;
  };
  /** A relief piece: its form is the atlas's; wood (spec.wood) darkens where it turns from the light, the rest keeps its colour. */
  const patchReliefMaterial = (material, spec, powder = false) => {
    const wood = spec.wood === 'silver', stack = powder ? null : spec.stack;
    tag(material, spec, MATERIAL_KIND.relief);
    material.customProgramCacheKey = () => `kyoto-relief-${powder ? 'powder' : wood ? 'wood' : 'plain'}${stack ? '-stack' : ''}${spec.flows ? '-flows' : ''}${spec.brushBend ? '-brushed' : ''}${COAT_ON > 0 ? '-coat-v1' : ''}`;
    material.onBeforeCompile = shader => {
      bindGlow(shader, spec, material, {bakedRelief: !powder});
      if (stack) Object.assign(shader.uniforms, {uStack: {value: new THREE.Vector4(stack.grain, stack.cover, stack.fill, stack.film)}, uStackFinish: {value: new THREE.Vector2(stack.bare, stack.polish)}});
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${RELIEF_MOTION_GLSL}\nvarying vec3 vTreeTanX, vTreeTanZ; varying vec2 vRest;`)
        .replace('#include <beginnormal_vertex>', 'vec3 kyotoP, objectNormal, kyotoTx, kyotoTz; kyotoRelief(position, normal, uv, kyotoP, objectNormal, kyotoTx, kyotoTz);')
        .replace('#include <begin_vertex>', 'vec3 transformed = kyotoP; vRest = position.xz; vTreeTanX = normalize(normalMatrix * kyotoTx); vTreeTanZ = normalize(normalMatrix * kyotoTz);')
        // position.y: plate units a piece is drawn in front of what it lies over; the view has no perspective, so only its depth changes.
        .replace('#include <project_vertex>', `#include <project_vertex>\ngl_Position.z -= position.y * ${(2 / (FAR - NEAR)).toFixed(9)};`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying float vGlow, vLift;\nvarying vec3 vTreeTanX, vTreeTanZ; varying vec2 vRest;\n${RELIEF_ATLAS_GLSL}\n${COAT_ON > 0 ? COAT_GLSL : ''}\nuniform float uGlowBase, uGlowGain, uNight, uPx, uAge;\nuniform vec3 uView; uniform vec4 uKeyAt;\n${PART_KIRIKANE_GLSL}${spec.flows ? WATER_LINE_GLSL : ''}${powder ? '' : BAKED_LIGHT_GLSL + RELIEF_SHADE_GLSL}${stack ? FOIL_GLSL + RELIEF_STACK_GLSL + (wood ? SILVER_WEAR_GLSL : '') : ''}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.a *= ${powder ? spec.flows ? 'kyotoReliefLine() * kyotoCurrent(vRest)' : 'kyotoReliefPowder(vRest)' : 'kyotoReliefCover()'};
vec3 kyotoForm = texture2D(uRelief, vReliefUv).rgb;
vec2 kyotoSlope = kyotoForm.xy * 2. - 1.;
float kyotoGroove = max(1. - 2. * kyotoForm.b, 0.), kyotoLine = max(2. * kyotoForm.b - 1., 0.);
vec3 kyotoFormN = normalize(normalize(vNormal) * sqrt(max(0., 1. - dot(kyotoSlope, kyotoSlope))) + kyotoSlope.x * vTreeTanX + kyotoSlope.y * vTreeTanZ);
vec3 kyotoMacroN = kyotoFormN;${powder ? '' : '\nkyotoShadeSetup(vRest, vNormal);'}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
${wood ? `float kyotoTrunkLit = smoothstep(K_TRUNK_LIT_LO, K_TRUNK_LIT_HI, dot(inverseTransformDirection(kyotoFormN, viewMatrix), normalize(uKeyAt.xyz)));
diffuseColor.rgb = kyotoAgedSilver(mix(K_TRUNK_SILVER_SHADE, K_TRUNK_SILVER_LIT, kyotoTrunkLit), mix(1., .7, kyotoTrunkLit));` : ''}
${stack ? `vec3 kyotoLay = kyotoStack(kyotoGroove);
float kyotoSeen = smoothstep(.9, 1.9, uStack.x / max(uPx, .05));
float kyotoCover = kyotoStackCover(kyotoLay, vRest);
vec4 kyotoGrain = kyotoGrains(vRest, kyotoCover);
float kyotoDull = max(kyotoLay.y, uStack.w * (1. - kyotoLay.x)); // where the charcoal does not reach
vec2 kyotoLines = kyotoStackLines(kyotoLine, kyotoGroove);
float kyotoDrawn = kyotoLines.x, kyotoBare = kyotoLines.y;
float kyotoGold = mix(mix(mix(uStack.z, 1., kyotoCover), mix(uStack.z, 1., kyotoGrain.z), kyotoSeen) * (1. - kyotoBare), 1., kyotoDrawn);
vec2 kyotoFoilTilt; vec4 kyotoCut = kyotoFoil(vRest, kyotoFoilTilt);
vec3 kyotoFoilN = normalize(mix(kyotoFormN, normalize(vNormal), .5) + kyotoFoilTilt.x * vTreeTanX + kyotoFoilTilt.y * vTreeTanZ);
kyotoFormN = normalize(kyotoFormN + (kyotoGrain.x * vTreeTanX + kyotoGrain.y * vTreeTanZ) * ${STACK.dome.toFixed(3)} * kyotoGrain.z * kyotoSeen * (.25 + .75 * kyotoDull) * (1. - kyotoDrawn));
${wood ? `vec2 kyotoWear = kyotoSilverWear(kyotoLay, vRest);
diffuseColor.rgb *= mix(vec3(1.), K_SILVER_FILM, kyotoWear.x);
kyotoFormN = normalize(kyotoFormN + (vTreeTanX * K_CLOTH[0].y + vTreeTanZ * K_CLOTH[1].y) * kyotoWear.y * K_SILVER_CUT);
` : 'diffuseColor.rgb = mix(diffuseColor.rgb, K_GOLD_BARE * .82, (1. - kyotoDull) * (1. - uStack.w));\n'}vec3 kyotoMetal = diffuseColor.rgb * mix(1., .86 + .28 * kyotoGrain.w, kyotoSeen * (1. - kyotoDrawn));
kyotoMetal = mix(kyotoMetal, ${wood ? 'vec3(.92, .92, .90)' : 'K_GOLD_BARE'}, kyotoDrawn);
diffuseColor.rgb = mix(K_BODY, kyotoMetal, kyotoGold);
kyotoGold *= 1. - .85 * kyotoCut.y;
diffuseColor.rgb = mix(diffuseColor.rgb, K_BODY, .85 * kyotoCut.y);
diffuseColor.rgb = mix(diffuseColor.rgb, mix(K_FOIL_GOLD, K_FOIL_SILVER, kyotoCut.z) * (.88 + .24 * kyotoCut.w), kyotoCut.x);
kyotoFormN = normalize(mix(kyotoFormN, kyotoFoilN, kyotoCut.x));
kyotoLay.z *= (1. - kyotoDrawn) * (1. - kyotoCut.x);` : 'diffuseColor.rgb *= 1. - kyotoGroove * .42;'}${powder ? '\ndiffuseColor.rgb = kyotoPowderPale(diffuseColor.rgb);' : ''}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
${stack ? `roughnessFactor = mix(mix(mix(${STACK.burnish.toFixed(3)}, ${STACK.dull.toFixed(3)}, kyotoDull), .24, kyotoDrawn), .12, 1. - kyotoGold);` : 'roughnessFactor = mix(roughnessFactor, .85, kyotoGroove * .5);'}${wood ? `${stack ? `\nroughnessFactor = mix(roughnessFactor, mix(K_SILVER_ROUGH.x, K_SILVER_ROUGH.y, kyotoWear.x), uAge * kyotoGold);` : ''}\nroughnessFactor = mix(roughnessFactor, K_OXID_ROUGH, 1. - kyotoTrunkLit);` : ''}`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>${stack ? '\nmetalnessFactor = mix(mix(metalnessFactor, 1., uStackFinish.y * max(1. - kyotoDull, kyotoDrawn)) * kyotoGold, 1., kyotoCut.x);\nroughnessFactor = mix(roughnessFactor, .24, kyotoCut.x);' : ''}`)
        .replace('#include <normal_fragment_begin>', NORMAL_FIX)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = kyotoFormN;')
        // Clear lacquer follows the sculpted form, not the flat plane under it (vNormal). Under the traced room only: the drawn one was mixed with the plane.
        .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nif (uProbeExposure > 0.) clearcoatNormal = kyotoMacroN;\n#endif')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= uGlowBase + vGlow * uGlowGain;');
      const aoMod = `${COAT_ON > 0 ? (stack ? STACK_COAT : coatApply('vLift', 1)) : ''}${powder ? '' : reliefOcclusion(Boolean(stack))}`;
      if (aoMod) shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>${aoMod}`);
      if (groundProbe) {
        shader.uniforms.uLaidFlat = laidFlat;
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform int uLaidFlat;')
          .replace('#include <project_vertex>', `$&\nif(uLaidFlat>=${LAID.piece})gl_Position=${powder ? 'vec4(2.)' : 'vec4(vReliefUv.x*2.-1.,1.-vReliefUv.y*6.,0.,1.)'};`);
        // The lacquer over a piece takes its share of the light that leaves it: read off a white light.
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform int uLaidFlat;')
          .replace('#include <aomap_fragment>', 'if(uLaidFlat>0)reflectedLight.directDiffuse=vec3(1.);\n$&')
          .replace('#include <dithering_fragment>', `$&
if(uLaidFlat>0){
  float kyotoGlossy=0.;
  #ifdef USE_CLEARCOAT
    kyotoGlossy=KYOTO_LACQUER?material.clearcoatRoughness:0.;
  #endif
  gl_FragColor=vec4(uLaidFlat==${LAID.piece}?sqrt(clamp(diffuseColor.rgb*reflectedLight.directDiffuse,0.,1.)):vec3(metalnessFactor,roughnessFactor,kyotoGlossy),1.);
}`);
      }
    };
    return material;
  };
  const patchDepth = (key, glsl, beginVertex, fragHook) => {
    const material = new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, ...(fragHook ? {alphaTest: .5} : {})});
    material.customProgramCacheKey = () => `kyoto-depth-${key}`;
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${glsl}`)
        .replace('#include <begin_vertex>', beginVertex);
      if (fragHook) fragHook(shader);
    };
    return own(material);
  };
  const boxDepth = patchDepth('kyotoBox', BOX_MOTION_GLSL, 'vec3 kyotoP; vec3 kyotoN; kyotoBox(position, normal, kyotoP, kyotoN); vec3 transformed = kyotoP;');
  const groundDepth = patchDepth('kyotoGround', BOX_GROUND_DEPTH_GLSL, 'vec3 kyotoP; vec3 kyotoN; kyotoGround(position, normal, kyotoP, kyotoN); vec3 transformed = kyotoP;');
  const reliefDepth = patchDepth(
    'kyotoRelief',
    `#define KYOTO_CASTS\n${RELIEF_MOTION_GLSL}`,
    'vec3 kyotoP, kyotoN, kyotoTx, kyotoTz; kyotoRelief(position, normal, uv, kyotoP, kyotoN, kyotoTx, kyotoTz); vec3 transformed = kyotoP;',
    shader => {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${RELIEF_ATLAS_GLSL}`)
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a = kyotoReliefCover();');
    },
  );

  /**
   * The values of a surface that age moves (agedSpec, mat.js `aged`): set when the material is made and again when the lid's age
   * changes (setAge below). The coat is one lacquer on everything: no surface sits below COAT.shine of clearcoat, and a
   * glossy-but-not-mirror one takes the shared roughness.
   */
  /** How much of the room a material mirrors (the roomGain column of mat.js; 1 when it has none): its own uniform, which ages with it. */
  const roomGainOf = m => m.userData.roomGain ??= {value: 1};
  /** Shinnuri: black lacquer is one resin through and through (IOR ≈ 1.5), so only its face mirrors, and that is the clearcoat; the base under it has no
   *  face of its own. Under the traced room only: the drawn one was mixed with both. */
  const polished = new Set();
  const setPolished = traced => { for (const m of polished) m.specularIntensity = traced ? 1 - m.clearcoat : 1; };
  const setLook = (m, spec, coated) => {
    m.color.set(spec.color); m.metalness = spec.metalness * (1 - spec.scatter); m.roughness = spec.roughness;
    m.clearcoat = coated ? Math.max(spec.clearcoat, CLEARCOAT_FLOOR) : spec.clearcoat; m.clearcoatRoughness = spec.clearcoatRoughness;
    if (COAT_ON > 0 && spec.shine && !spec.glow) {
      m.clearcoat = Math.max(m.clearcoat, COAT.shine * COAT_ON);
      if (spec.clearcoat <= .6) m.clearcoatRoughness = THREE.MathUtils.lerp(spec.clearcoatRoughness, COAT.shineRough, COAT_ON);
    }
    if (spec.shinnuri) polished.add(m);
    roomGainOf(m).value = spec.roomGain ?? 1;
  };
  /**
   * Clearcoat never quite reaches 0 on a surface that has some at any age: three.js compiles another program when clearcoat crosses 0,
   * and dragging the age slider would stall on it (chain-2 final review). A material with none at every age keeps exactly 0.
   */
  const CLEARCOAT_FLOOR = 1e-3;
  const coatedOf = spec => spec.clearcoat > 0 || (spec.aged?.clearcoat ?? 0) > 0;
  /** Materials whose look ages ({material, spec} with spec.aged), re-set by setAge when a frame carries another age (chain-2 V7). */
  const ageing = [];
  let shownAge = shared.uAge.value;
  /** @param {number} age */
  const setAge = age => {
    if (age === shownAge) return;
    shownAge = age;
    for (const {material, spec} of ageing) setLook(material, agedSpec(spec, age), coatedOf(spec));
  };
  /** A physical material for `spec` at the lid's current age; it keeps ageing with the lid when the spec has `aged` values. */
  const physical = (spec, extra = {}) => {
    const m = new THREE.MeshPhysicalMaterial({side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, ...extra});
    if (spec.brushBend) m.defines.KYOTO_BRUSH = 1;
    setLook(m, agedSpec(spec, shared.uAge.value), coatedOf(spec));
    if (spec.aged) ageing.push({material: m, spec});
    if (spec.emissive) { m.emissive.set(spec.emissive); m.emissiveIntensity = 1; }
    if (spec.iridescence) { m.iridescence = spec.iridescence; m.iridescenceIOR = spec.iridescenceIOR; m.iridescenceThicknessRange = [...spec.iridescenceThicknessRange]; }
    if (spec.flake) { m.normalMap = flake; m.normalScale.set(spec.flake, spec.flake); }
    return own(m);
  };
  /** The depth material three.js would take by itself for a mesh that has none, named so that its program can be compiled ahead (compileDepth). */
  const plainDepth = own(new THREE.MeshDepthMaterial({side: THREE.DoubleSide}));
  const mesh = (geometry, material, depth, shadow = true) => {
    const m = new THREE.Mesh(geometry, material);
    m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.customDepthMaterial = depth ?? plainDepth;
    return m;
  };
  /**
   * On the shut lid only what stands in the sun throws a shadow where the sun is seen, so of a mesh of many pieces no more than that is drawn into the sun's
   * map (their vertices are what a shadow map costs). The open lid has slid further in, and draws them all.
   */
  const castInSun = (pieces, data) => {
    let planes = null, stretch = [0, 0];
    pieces.onBeforeShadow = (_renderer, _object, _camera, shadowCamera, geometry) => {
      const now = roomProbe.sunPlanes();
      if (shadowCamera !== sun.shadow.camera || shared.uOpening.value > 0 || !now) return;
      if (planes !== now) { planes = now; stretch = stretchWithin(data, now, SUN_SHADOW.sway); }
      geometry.setDrawRange(stretch[0], stretch[1]);
    };
    pieces.onAfterShadow = (_renderer, _object, _camera, _shadowCamera, geometry) => geometry.setDrawRange(0, Infinity);
  };
  const buffers = (position, normal, uv, part, shut) => {
    const g = own(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (part) g.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
    if (shut) g.setAttribute('aShut', new THREE.BufferAttribute(shut, 1));
    return g;
  };

  // The box: lid top (ground relief, water, sand, steps, border), then everything from the lid's edge down to the tray and packets.
  const box = buildBox(), boxGroup = new THREE.Group(); scene.add(boxGroup);
  yield 'box-geometry';
  // The box's shadow on the page's paper, drawn before anything else that is see-through; the box itself hides the part under it.
  const shade = daylightShade(), shadeTexture = own(new THREE.DataTexture(Uint16Array.from(shade.data, THREE.DataUtils.toHalfFloat), shade.width, shade.height, THREE.RGBAFormat, THREE.HalfFloatType));
  shadeTexture.magFilter = shadeTexture.minFilter = THREE.LinearFilter; shadeTexture.needsUpdate = true;
  const paperShadow = new THREE.Mesh(own(new THREE.PlaneGeometry(2 * PAPER_REACH[0], 2 * PAPER_REACH[1]).rotateX(-Math.PI / 2).translate(0, PAPER_Y, 0)), own(new THREE.ShaderMaterial({
    vertexShader: GROUND_SHADOW_VERT_GLSL, fragmentShader: GROUND_SHADOW_FRAG_GLSL, transparent: true, depthWrite: false, premultipliedAlpha: true,
    uniforms: {uOpening: shared.uOpening, uShadeFrom: shared.uKeyAt, uSunAt: shared.uSunAt, uSunCast: {get value() { return sun.shadow.map?.depthTexture ?? null; }}, uSunCastAt: {value: sun.shadow.matrix}, uSunMap: shared.uSunMap, uSunRect: shared.uSunRect, uSunPaper: shared.uSunPaper, uPaperLight: shared.uPaperLight, uPaperFall: shared.uPaperFall, uDeskLight: shared.uDeskLight, uDeskMatt: shared.uDeskMatt, uSunDesk: shared.uSunDesk, uFromWindow: shared.uFromWindow, uFromLow: shared.uFromLow, uFromRound: shared.uFromRound, uProbeCurve: shared.uProbeCurve, uShadeSky: shared.uPaperSky, uShadeKey: {value: new THREE.Vector3()}, uDaylightShade: {value: shadeTexture}, uHand: {value: new THREE.Vector4()}, uSheet: {value: new THREE.Vector4()}, uFibre: {value: dummyRgba}, uMark: {value: dummyRgba}, uSheetColor: {value: new THREE.Color()}, uDeskColor: {value: new THREE.Vector3()}, uRead: {value: Array.from({length: READ_BOXES}, () => new THREE.Vector4())}},
  })));
  paperShadow.renderOrder = -2; // under what the hand's lamp adds to the room (room-hand-layer.js)
  paperShadow.frustumCulled = false; scene.add(paperShadow);
  // The lid's top in two programs over the same vertices: the painted field, and the border round it (MAKIE_BORDER_FRAG_GLSL).
  const lidPars = patchLidPars(MAKIE_GROUND_PARS_GLSL);
  const lidMaterial = (key, frag) => {
    const groundMaterial = physical(GROUND_LID);
    groundMaterial.customProgramCacheKey = () => key;
    groundMaterial.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${BOX_GROUND_GLSL}`)
        .replace('#include <beginnormal_vertex>', 'vec3 kyotoP; vec3 objectNormal; kyotoGround(position, normal, kyotoP, objectNormal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = kyotoP;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${COAT_DEFINE}${lidPars}`)
        .replace('#include <opaque_fragment>', `${patchLidFloors(frag)}\n#include <opaque_fragment>`)
        .replace('#include <tonemapping_fragment>', '')
        .replace('#include <colorspace_fragment>', '');
      patchLidRoom(shader);
      if (groundProbe) shader.fragmentShader = shader.fragmentShader.replace('outgoingLight=mFinish(c,1.).rgb;', 'outgoingLight=sqrt(clamp(mCoated(c)/max(mLight(),vec3(1e-4)),0.,1.));');
      if (coldProbe) {
        shader.uniforms[coldProbe] = {value: 0};
        shader.fragmentShader = shader.fragmentShader.replace('void main() {', `uniform float ${coldProbe};
void main() {`)
          .replace('outgoingLight=mFinish(c,1.).rgb;', `outgoingLight=mFinish(c,1.).rgb+vec3(${coldProbe}*0.);`);
      }
      if (import.meta.env.DEV && new URLSearchParams(location.search).get('plate') === 'shaderfail') {
        shader.fragmentShader += '\n#error KYOTO_TEST_SHADER_FAILURE\n';
      }
    };
    return groundMaterial;
  };
  const [lidTop] = [...sliceBox(box.data, 0, box.lidTop).values()];
  /** The triangles of the lid's top with a corner on the wanted side of the painted field's edge; those that cross it are in both parts. */
  const lidPart = onBorder => {
    const keep = [], {halfW, halfH} = LID.picture, past = v => Math.abs(lidTop.position[v * 3]) > halfW || Math.abs(lidTop.position[v * 3 + 2]) > halfH;
    for (let v = 0; v < lidTop.position.length / 3; v += 3) if ([v, v + 1, v + 2].some(i => past(i) === onBorder)) keep.push(v, v + 1, v + 2);
    const take = (from, size) => { const out = new Float32Array(keep.length * size); keep.forEach((v, i) => out.set(from.subarray(v * size, (v + 1) * size), i * size)); return out; };
    return buffers(take(lidTop.position, 3), take(lidTop.normal, 3), take(lidTop.uv, 2), take(lidTop.part, 1));
  };
  // A shadow is the whole of the light gone there: what fills it is counted by itself (mThrown).
  const lidField = roomShaderReplace(roomShaderReplace(MAKIE_GROUND_FRAG_GLSL,
    'vec3 L=mLightOf(1.,1.);', 'vec3 L=mLightOf(1.,1.)+kyotoSun*mDs/PI;'), // coral is matt
    'mSh=mix(1.,sh,.86);', `mSh=uProbeExposure>0.?sh:mix(1.,sh,.86);${LID_SUN_GLSL}${LID_FOOT_GLSL}`);
  const lidBorder = roomShaderReplace(MAKIE_BORDER_FRAG_GLSL, 'mWake=0.;mSh=1.;', `$&${LID_SUN_GLSL}`);
  boxGroup.add(mesh(lidPart(false), lidMaterial('kyoto-ground', lidField), groundDepth), mesh(lidPart(true), lidMaterial('kyoto-ground-border', lidBorder), groundDepth));
  const boxNashijiPars = patchNashijiRoom(BOX_SIDE_PARS_GLSL);
  const boxSidePars = patchWallPars(BOX_SIDE_PARS_GLSL), boxSideRoom = patchWallRoom(BOX_SIDE_FRAG_GLSL);
  const boxInnerRoom = roomShaderReplace(roomShaderReplace(BOX_INNER_FRAG_GLSL,
    'outgoingLight*mix(.55,.3,uKeyAt.w)', 'uProbeExposure>0. ? outgoingLight : $&'),
    'nj*(.5+2.3*lit)', 'uProbeExposure>0. ? nj : $&');
  let boxVertices = box.lidTop;
  for (const [id, slice] of sliceBox(box.data, box.lidTop, box.total)) {
    if (!BOX_MATERIALS[id]) throw new Error(`three renderer: no material for box id ${id}`);
    const spec = BOX_MATERIALS[id];
    // The fixed red ties travel with their rolls. The hanging cords are drawn separately below.
    const boxMaterial = patchBoxMaterial(physical(spec), spec);
    if (spec.nashijiSide) {
      // The walls share the lid's nashiji shader (three-pack BOX_SIDE_*), on top of the box hinge patch.
      const hinge = boxMaterial.onBeforeCompile;
      boxMaterial.customProgramCacheKey = () => 'kyoto-box-side';
      boxMaterial.onBeforeCompile = shader => {
        hinge(shader);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\n${BOX_SIDE_VERT_GLSL}`)
          .replace('vec3 transformed = kyotoP;', 'vec3 transformed = kyotoP; vKyotoSide = uv; vKyotoSideW = kyotoP; vKyotoSideN = objectNormal;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${COAT_DEFINE}${boxSidePars}`)
          .replace('#include <opaque_fragment>', `${boxSideRoom}\n#include <opaque_fragment>`)
          .replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', ''); // mFinish has done both, as on the lid
        if (groundProbe) {
          const {run, top, foot} = BAKED_LIGHT.box;
          shader.uniforms.uLaidFlat = laidFlat;
          shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform int uLaidFlat;')
            .replace('#include <project_vertex>', `#include <project_vertex>\nif(uLaidFlat==${LAID.walls})gl_Position=vec4((uv.x-${run[0].toFixed(1)})/${(run[1] - run[0]).toFixed(1)}*2.-1.,(uv.y-(${foot.toFixed(1)}))/${(top - foot).toFixed(1)}*2.-1.,-.99,1.);`);
          shader.fragmentShader = shader.fragmentShader.replace(/outgoingLight=mFinish\((c.*),1\.\)\.rgb;/, 'outgoingLight=sqrt(clamp(mCoated($1)/max(mLight(),vec3(1e-4)),0.,1.));');
        }
      };
    } else if (spec.nashijiInner || spec.paper) {
      // The inside and the tray are plain nashiji, the papers are flecked with gold or show their leaves, both over three.js's own lighting (three-pack BOX_INNER_FRAG_GLSL, BOX_PAPER_FRAG_GLSL).
      const innerFrag = spec.paper ? BOX_PAPER_FRAG_GLSL : boxInnerRoom;
      const innerPars = spec.paper ? `${BOX_SIDE_PARS_GLSL}\nuniform vec2 uPaper; uniform vec3 uGoldOver;` : boxNashijiPars;
      const hinge = boxMaterial.onBeforeCompile;
      boxMaterial.customProgramCacheKey = () => `kyoto-box-inner-${spec.paper ? 'paper' : spec.name}`; // the papers are one program
      boxMaterial.onBeforeCompile = shader => {
        hinge(shader);
        if (spec.paper) Object.assign(shader.uniforms, {uPaper: {value: new THREE.Vector2(spec.paper.gold, spec.paper.edges ? 1 : 0)}, uGoldOver: {value: new THREE.Vector3(...new THREE.Color(spec.color).toArray().map((paper, i) => LEAF_GOLD[i] / paper))}});
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\n${BOX_SIDE_VERT_GLSL}`)
          .replace('vec3 transformed = kyotoP;', 'vec3 transformed = kyotoP; vKyotoSide = uv; vKyotoSideW = kyotoP; vKyotoSideN = objectNormal;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${COAT_DEFINE}${innerPars}`)
          .replace('#include <opaque_fragment>', `${innerFrag}\n#include <opaque_fragment>`);
      };
    }
    boxGroup.add(mesh(buffers(slice.position, slice.normal, slice.uv, slice.part, slice.shut), boxMaterial, boxDepth));
    boxVertices += slice.position.length / 3;
  }

  yield 'box-meshes';
  // The cords: a few hundred vertices rewritten every frame, already tilted on the CPU (as before).
  const cords = FITTINGS.map(f => ({...f, cord: createCord(f)}));
  for (const c of cords) c.cord.settle();
  const cordMaterial = physical(BOX_MATERIALS[CORD_MAT]);
  // The cords mirror the same room as the other three.js materials.
  tag(cordMaterial, BOX_MATERIALS[CORD_MAT], MATERIAL_KIND.cord);
  cordMaterial.customProgramCacheKey = () => 'kyoto-cord';
  cordMaterial.onBeforeCompile = shader => bindRoom(shader, cordMaterial);
  let cordMesh = null, cordCount = 0;
  const setCords = strands => {
    const {position, normal, stride} = BOX_VERTEX;
    const n = strands.length / stride;
    if (!cordMesh || cordCount !== n) {
      if (cordMesh) { scene.remove(cordMesh); cordMesh.geometry.dispose(); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      cordMesh = mesh(g, cordMaterial, null); scene.add(cordMesh); cordCount = n;
    }
    const pos = cordMesh.geometry.attributes.position, nor = cordMesh.geometry.attributes.normal;
    for (let i = 0; i < n; i++) {
      const at = i * stride;
      for (let k = 0; k < 3; k++) {
        pos.array[i * 3 + k] = strands[at + position + k];
        nor.array[i * 3 + k] = strands[at + normal + k];
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  };
  // In the scene before anything is compiled: made in the first frame, their program would be compiled in it.
  setCords(cords.flatMap(c => cordTube(c.cord.points, c.out)));

  const materialCache = (patch, extra = {}) => {
    const cache = new Map();
    return mat => {
      if (!cache.has(mat)) {
        const spec = MATERIALS[mat];
        if (!spec) throw new Error(`three renderer: no material for MAT ${mat}`);
        cache.set(mat, patch(physical(spec, extra), spec));
      }
      return cache.get(mat);
    };
  };
  const reliefMaterial = materialCache((m, spec) => patchReliefMaterial(m, spec), {alphaTest: .45, alphaToCoverage: true});
  const powderMaterial = materialCache((m, spec) => patchReliefMaterial(m, spec, true), {transparent: true, depthWrite: false});

  const MAX_CACHED = 3; // Maximum number of ward plate entries kept in cache (active + two neighbours)
  let plate = null, life = null, lastTime = 0, wardGroup = null, current = null;
  // The first plate is not drawn until every program the scene needs has compiled (renderer.compileAsync, which waits on
  // KHR_parallel_shader_compile instead of stalling the page: the ground shader alone takes 10-15 s on a cold D3D cache,
  // docs/plans/2026-11-18-material-table.md §8.12). Until then loading() is true and the page shows the still picture.
  const WARM_POLL_MS = 16; // how often warmDraw looks whether the GPU is through: about a frame
  /**
   * Sends off the shadow pass's programs for what `object` holds. compileAsync leaves them out, and a program first met in a frame is waited
   * for there, behind all that frame has the GPU do. They draw into the shadow map, so they are asked for with a render target set (three.js
   * writes a target's colours as they are, the canvas's encoded: another program).
   */
  function compileDepth(object) {
    const casters = new THREE.Group(), target = new THREE.WebGLRenderTarget(1, 1);
    object.traverse(o => { if (o.isMesh && o.castShadow) casters.add(new THREE.Mesh(o.geometry, o.customDepthMaterial)); });
    renderer.setRenderTarget(target);
    renderer.compile(casters, camera, scene);
    renderer.setRenderTarget(null); target.dispose();
  }
  async function compilePrograms(object, targetScene) {
    if (failed || disposed) return false;
    try {
      compileDepth(object);
      await renderer.compileAsync(object, camera, targetScene);
      if (failed || disposed || gl.isContextLost()) return false;
      // compileAsync waits for completion, not link success. First use runs three.js's checkShaderErrors hook.
      // Programs from another compile can still be in flight. Check those when ready or on their first draw.
      for (const program of renderer.info.programs) {
        if (program.isReady()) program.getUniforms();
        if (failed) return false;
      }
      return true;
    } catch (error) {
      // A lost context also rejects the compile; study.js handles loss and restoration, so that is not a shader failure (ADR 0022).
      if (!gl.isContextLost()) reportFailure(error);
      return false;
    }
  }
  /**
   * Draws the scene once, wipes it in the same task (so the still picture stays) and resolves when the GPU is through with it. The driver turns
   * a program into its own code at the first draw that uses it, about a second for these; until then whatever asks the GPU anything stops the page.
   */
  async function warmDraw() {
    try { renderer.render(scene, camera); } catch (error) { reportFailure(error); return; }
    renderer.clear(); renderer.resetState();
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    do await new Promise(resolve => setTimeout(resolve, WARM_POLL_MS));
    while (!disposed && !gl.isContextLost() && gl.getSyncParameter(done, gl.SYNC_STATUS) !== gl.SIGNALED);
    gl.deleteSync(done);
  }
  /** Resolves once the plate on show has its relief atlas; a failure there shows the still picture (ADR 0022). */
  async function reliefsReady(entry) {
    try { await entry.reliefReady; return true; }
    catch (error) { if (entry !== current) return true; reportFailure(error); return false; } // another ward is on show by now
  }
  function compileScene() {
    if (compiled || compiling) return;
    compiling = true;
    const group = wardGroup;
    void Promise.all([compilePrograms(scene, null), reliefsReady(current)]).then(async ([programs, reliefs]) => {
      const ok = programs && reliefs;
      if (ok && !disposed && !failed && !foreground) await warmDraw();
      compiling = false;
      // An unfinished replacement will compile its own scene when it activates.
      if (!ok || disposed || failed || foreground) return;
      // A cabinet changed while it compiled: its parts may need programs of their own (the ground and box ones are ready by now).
      if (wardGroup && wardGroup !== group) { compileScene(); return; }
      compiled = true;
      onReady?.();
    });
  }
  const PREFETCH_DELAY_MS = 900; // let the switch animation settle before the neighbours start building
  let lastNeighbours = [], idleHandle = null, prefetchTimer = null;
  // The lid's program takes longer than all the rest together and needs nothing of the ward: it compiles while the ward is built.
  // Whoever waits for it is compileScene, which asks for the same programs again and reports a failure.
  renderer.compile(scene, camera);
  let foreground = null;
  const cache = new Map();
  const presence = {x: 0, v: 0}, drift = {offset: 0, velocity: 0}, size = {w: 0, h: 0};
  const hasIdleCallback = typeof requestIdleCallback === 'function';
  const idle = cb => hasIdleCallback ? requestIdleCallback(cb) : setTimeout(cb, 32);
  const cancelIdle = handle => {
    if (handle === null) return;
    if (hasIdleCallback) cancelIdleCallback(handle);
    else clearTimeout(handle);
  };

  function disposeResources(group, textures) {
    if (group) group.traverse(o => { o.geometry?.dispose(); o.dispose?.(); });
    for (const tex of textures) tex.dispose();
  }

  /** The slot on show. After newSeason the cache may not hold it any more: it stays on show until the next plate takes over, which frees it. */
  let shown = null;
  function freeShown() {
    if (shown && cache.get(shown.entry.ward) !== shown) disposeResources(shown.entry.group, shown.entry.textures);
    shown = null;
  }

  /** season.js holds another season: a build under way would mix the two, so the cache keeps nothing but plates of the season in hand. */
  function newSeason() {
    pausePrefetch();
    cancelForeground();
    for (const [w, slot] of cache) {
      if (slot === shown) cache.delete(w);
      else dropSlot(w, slot);
    }
    if (shown?.season === currentSeason()) cache.set(shown.entry.ward, shown); // back to the season on show
  }

  /**
   * Builds and compiles `ward` in tasks, its pictures loaded, while the plate on show stays; setWard(ward) then puts it up at once.
   * Resolves early when another cabinet or season took over meanwhile. Rejects when it cannot be built or its atlas does not come.
   */
  async function prepare(ward) {
    pausePrefetch();
    const slot = slotFor(ward);
    try {
      await finishBuildInTasks(slot, measureBuild(ward));
      if (!slot.entry || disposed || failed) return;
      warmEntry(slot);
      await Promise.all([slot.warmed, slot.entry.reliefReady]);
    } catch (error) {
      if (cache.get(ward) === slot && slot !== shown) dropSlot(ward, slot);
      throw error;
    }
  }

  function dropSlot(ward, slot) {
    cache.delete(ward);
    if (slot.entry) disposeResources(slot.entry.group, slot.entry.textures);
    else cancelBuild(slot);
  }

  function evict(keep) {
    for (const [w, slot] of cache) {
      if (keep.has(w)) continue;
      dropSlot(w, slot);
    }
    for (const [w, slot] of cache) {
      if (cache.size <= MAX_CACHED) break;
      if (w === plate?.ward) continue;
      dropSlot(w, slot);
    }
  }

  /** Incrementally builds a ward's textures, meshes, and stats, yielding after each heavy step and within the heavy ones once a
   * slice is due (ward-build.js): the same steps whether it is the first plate, a prefetch or a switch (ADR 0027). */
  /** A ward's relief atlas (reliefs.js): the texture is blank, and its pieces unseen, until the picture has come. null without one. */
  function loadReliefPicture(url) {
    if (!url) return null;
    const texture = new THREE.Texture();
    texture.flipY = false; texture.anisotropy = maxAniso;
    const ready = fetch(url).then(response => { if (!response.ok) throw new Error(`Relief atlas ${url}: ${response.status}`); return response.blob(); })
      .then(blob => createImageBitmap(blob, {colorSpaceConversion: 'none', premultiplyAlpha: 'none'}))
      .then(image => { texture.image = image; texture.needsUpdate = true; });
    ready.catch(() => {}); // whoever waits for the ward handles it (compileScene, warmEntry, activate)
    return {texture, ready};
  }

  function* buildWard(ward) {
    const group = new THREE.Group();
    const textures = [];
    const scratch = doc.createElement('canvas');
    let committed = false;
    try {
      const composition = yield* composeInSteps(PLATES[ward]);
      yield COMPOSE_STEP;
      const {parts, errors} = preparePlate(composition);
      if (errors.length) throw Error(`Plate ${ward}: ${errors.join('; ')}`);
      const w = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), canvas.clientWidth < 700 ? 1152 : 1536), h = Math.round(w * PLATE.halfH / PLATE.halfW);
      yield 'prepare-plate';

      scratch.width = w; scratch.height = h;
      const ctx = scratch.getContext('2d', {willReadFrequently: true});
      yield* paintLayer(ctx, w, h, parts, 0);
      yield 'paint-ground';
      let fine0Img = new Uint8Array(ctx.getImageData(0, 0, w, h).data.buffer); // a view of the readback's own bytes, not a copy of them
      const fine0Tex = new THREE.DataTexture(fine0Img, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
      fine0Tex.minFilter = THREE.LinearMipmapLinearFilter; fine0Tex.magFilter = THREE.LinearFilter;
      fine0Tex.generateMipmaps = true; fine0Tex.anisotropy = maxAniso; fine0Tex.unpackAlignment = 1; fine0Tex.needsUpdate = true;
      textures.push(fine0Tex);
      yield 'fine-texture';

      const soft = bakeSoftField(fine0Img, w, h);
      fine0Img = null;
      const softHalf = new Uint16Array(soft.data.length);
      for (let i = 0; i < soft.data.length; i++) softHalf[i] = THREE.DataUtils.toHalfFloat(soft.data[i]);
      const soft0Tex = new THREE.DataTexture(softHalf, soft.sw, soft.sh, THREE.RedFormat, THREE.HalfFloatType);
      soft0Tex.minFilter = soft0Tex.magFilter = THREE.LinearFilter; soft0Tex.unpackAlignment = 1; soft0Tex.needsUpdate = true;
      textures.push(soft0Tex);
      yield 'soft-field';

      const mw = Math.round(w / 2), mh = Math.round(h / 2);
      const {maps, packed} = yield* identMaps(doc, parts, mw, mh, LAYERS, MAT.ground);
      // The ident map is (part, material) byte pairs: the swap rewrites the material byte only.
      if (matSwap.size) for (let i = 1; i < packed[0].length; i += 2) { const to = matSwap.get(packed[0][i]); if (to !== undefined) packed[0][i] = to; }
      const ident0Tex = new THREE.DataTexture(packed[0], mw, mh, THREE.RGFormat, THREE.UnsignedByteType);
      ident0Tex.minFilter = ident0Tex.magFilter = THREE.NearestFilter; ident0Tex.unpackAlignment = 1; ident0Tex.needsUpdate = true;
      textures.push(ident0Tex);
      yield 'ident-texture';

      let densTex = neutralDens, densMean = .5;
      if (densMode !== 'off') {
        const dw = DENSITY.width, dh = Math.round(dw * PLATE.halfH / PLATE.halfW);
        const field = bakeDensityField(doc, parts, dw, dh, DENSITY.falloff);
        for (let i = 0; i < field.length; i++) densMean += field[i];
        densMean = (densMean - .5) / field.length / 255 - DENSITY.refShift;
        densTex = new THREE.DataTexture(field, dw, dh, THREE.RedFormat, THREE.UnsignedByteType);
        densTex.minFilter = densTex.magFilter = THREE.LinearFilter; densTex.unpackAlignment = 1; densTex.needsUpdate = true;
        textures.push(densTex);
        yield 'density-field';
      }
      // Where things stand on the lid: age gathers dirt there. Not baked for a box as new.
      let contactTex = dummyRgba;
      if (shared.uAge.value > 0) {
        const cw = CONTACT.width, ch = Math.round(cw * PLATE.halfH / PLATE.halfW);
        contactTex = new THREE.DataTexture(bakeContactField(doc, parts, cw, ch, CONTACT.falloff), cw, ch, THREE.RedFormat, THREE.UnsignedByteType);
        contactTex.minFilter = contactTex.magFilter = THREE.LinearFilter; contactTex.unpackAlignment = 1; contactTex.needsUpdate = true;
        textures.push(contactTex);
      }
      yield 'contact-field';
      const shade = restShade(parts, maps, mw, mh), boat = afloat(parts), under = boat && afloatShade(doc, boat);
      let afloatTex = dummyRgba;
      if (under) {
        afloatTex = new THREE.DataTexture(under.data, under.rect[2], under.rect[3], THREE.RGBAFormat, THREE.UnsignedByteType);
        afloatTex.minFilter = afloatTex.magFilter = THREE.LinearFilter; afloatTex.needsUpdate = true;
        textures.push(afloatTex);
      }
      yield 'rest-shade';

      // Bare nashiji, for reference only (fillers.js): share farther than 12 units from any part / largest empty radius.
      // A readout for the measuring scripts, not something the plate needs: it is worked out after the ward is up (blankText below).
      const blankText = () => {
        const occupied = new Uint8Array(mw * mh);
        for (const map of maps) for (let i = 0; i < map.length; i++) if (map[i]) occupied[i] = 1;
        const blank = blankStats(occupied, mw, mh, PLATE.halfW * 2 / mw);
        return `${(blank.ratio * 100).toFixed(1)}%/${blank.radius.toFixed(0)}`;
      };

      const addInterleaved = (byMat, getMaterial, depth, casts = true) => {
        for (const [mat, data] of byMat) {
          const {stride, position, normal, uv, owner, style} = PART_VERTEX;
          const g = new THREE.BufferGeometry(), buffer = new THREE.InterleavedBuffer(data, stride);
          g.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, normal - position, position));
          g.setAttribute('normal', new THREE.InterleavedBufferAttribute(buffer, uv - normal, normal));
          g.setAttribute('uv', new THREE.InterleavedBufferAttribute(buffer, owner - uv, uv));
          g.setAttribute('aOwner', new THREE.InterleavedBufferAttribute(buffer, style - owner, owner));
          g.setAttribute('aStyle', new THREE.InterleavedBufferAttribute(buffer, stride - style, style));
          const pieces = mesh(g, getMaterial(mat), depth, casts);
          if (casts) castInSun(pieces, data);
          group.add(pieces);
        }
      };
      addInterleaved(reliefsByMaterial(parts), reliefMaterial, reliefDepth);
      // Sprinkled powder is ground flush with the lacquer: it takes the others' shadows and casts none.
      addInterleaved(reliefsByMaterial(parts, true), powderMaterial, null, false);
      const relief = loadReliefPicture(reliefAtlasUrl(ward)), light = loadReliefPicture(reliefLightUrl(ward));
      for (const picture of [relief, light]) if (picture) textures.push(picture.texture);
      yield 'relief-meshes';

      const uniforms = {uFine0: fine0Tex, uSoft0: soft0Tex, uIdent0: ident0Tex, uDens: densTex, uContact: contactTex, uAfloat: afloatTex, uRelief: relief?.texture, uLight: light?.texture};
      scratch.width = scratch.height = 1;
      yield 'finish-ward';

      committed = true;
      return {
        ward,
        group,
        textures,
        uniforms,
        reliefReady: relief && Promise.all([relief.ready, light?.ready]),
        densMean,
        stats: {boxVertices, parts: parts.length, blank: blankText},
        plate: {parts, maps, mw, mh, ward, soft, ident: packed[0], shade, scene: risesAsOne(parts), boat: under && {index: boat.index, rect: under.rect}},
      };
    } finally {
      if (!committed) {
        scratch.width = scratch.height = 1;
        disposeResources(group, textures);
      }
    }
  }

  function slotFor(ward) {
    let slot = cache.get(ward);
    if (!slot) {
      slot = {gen: buildWard(ward), entry: null, warmed: null, buildMs: 0, season: currentSeason()};
      cache.set(ward, slot);
    }
    return slot;
  }

  function freePlate() {
    if (wardGroup) scene.remove(wardGroup);
    shared.uFine0.value = shared.uRelief.value = shared.uLight.value = dummyRgba;
    shared.uIdent0.value = dummyRg;
    shared.uSoft0.value = dummySoft; shared.uDens.value = neutralDens; shared.uContact.value = shared.uAfloat.value = dummyRgba; shared.uDensMean.value = .5;
    wardGroup = null; plate = null; life = null; current = null;
  }

  /** True where the light picture has the lid with its scene up, too: a second lid under all the rest. */
  let litUp = false;
  /** Where the baked light's planes lie in its picture; none while a ward has no such picture. */
  function placeBakedLight() {
    const picture = shared.uLight.value.image, atlas = shared.uRelief.value.image, ready = shared.uLight.value !== dummyRgba && picture?.width && atlas?.width;
    const lid = 2 * PLATE.halfH * BAKED_LIGHT.lidTexel, walls = 2 * (BAKED_LIGHT.box.top - BAKED_LIGHT.box.foot) * BAKED_LIGHT.box.texel;
    shared.uLightGain.value = ready ? 1 : 0;
    litUp = Boolean(ready) && picture.height >= 2 * Math.floor(atlas.height / 6) + 2 * lid + walls;
    if (ready) shared.uLightMap.value.set(atlas.width / 2 / picture.width, Math.floor(atlas.height / 6) / picture.height, 2 * PLATE.halfW * BAKED_LIGHT.lidTexel / picture.width, 2 * PLATE.halfH * BAKED_LIGHT.lidTexel / picture.height);
  }

  /** Puts an entry's group and textures in the scene (nothing else: not the plate, its life or the cache). */
  function bind(entry) {
    if (wardGroup) scene.remove(wardGroup);
    shared.uFine0.value = entry.uniforms.uFine0;
    shared.uSoft0.value = entry.uniforms.uSoft0;
    shared.uIdent0.value = entry.uniforms.uIdent0;
    shared.uDens.value = entry.uniforms.uDens;
    shared.uContact.value = entry.uniforms.uContact;
    shared.uAfloat.value = entry.uniforms.uAfloat;
    shared.uDensMean.value = entry.densMean;
    shared.uRelief.value = entry.uniforms.uRelief ?? dummyRgba;
    shared.uLight.value = entry.uniforms.uLight ?? dummyRgba;
    scene.add(entry.group);
    wardGroup = entry.group;
  }

  function activate(slot, started, prefetched) {
    const {entry, buildMs} = slot;
    if (!groundProbe) roomProbe.select(slot.season, currentSky());
    bind(entry);
    const before = plate?.ward === entry.ward ? life : null;
    if (shown !== slot) freeShown();
    shown = slot;
    current = entry;
    plate = {...entry.plate, frames: 0};
    life = createLife(entry.plate.parts, before);
    if (compiled && entry.reliefReady) void reliefsReady(entry).then(ok => { if (ok && entry === current) onReady?.(); });
    compileScene();
    canvas.dataset.ward = entry.ward; // data-renderer turns 'three' at the first frame drawn (draw)
    canvas.dataset.season = slot.season ?? '';
    canvas.dataset.parts = String(entry.stats.parts);
    canvas.dataset.boxVertices = String(entry.stats.boxVertices); canvas.dataset.blank = '';
    canvas.dataset.bakeMs = (performance.now() - started).toFixed(0);
    canvas.dataset.prefetched = String(prefetched);
    canvas.dataset.buildMs = buildMs.toFixed(0);
    idle(() => { if (!disposed && canvas.dataset.ward === entry.ward) canvas.dataset.blank = entry.stats.blank(); });
    evict(new Set([entry.ward, ...lastNeighbours]));
    return true;
  }

  function cancelForeground() {
    if (!foreground) return;
    const {ward, slot} = foreground;
    foreground = null;
    dropSlot(ward, slot);
  }

  /** @returns {import('./ward-build.js').MeasureStep | undefined} */
  const measureBuild = ward => import.meta.env.DEV ? (step, start, end) => {
    performance.measure(`toji:ward:${ward}:${step}`, {start, end});
  } : undefined;

  async function buildFirstWard(request, started) {
    const {ward, slot} = request;
    try {
      await finishBuildInTasks(slot, measureBuild(ward));
      if (foreground !== request || failed) return;
      return activate(slot, started, false);
    } catch (error) {
      if (foreground !== request) return;
      dropSlot(ward, slot);
      throw error;
    } finally {
      if (foreground === request) foreground = null;
    }
  }

  /** A cache hit activates immediately. Before the first compile, a cache miss builds in tasks.
   * False means no plate for this ward. A cancelled build resolves without a result. */
  function setWard(ward) {
    if (foreground?.ward === ward) return foreground.result;
    cancelForeground();
    if (failed) return false;
    if (!hasPlate(ward)) { freePlate(); return false; }
    const t0 = performance.now();
    const slot = slotFor(ward);
    if (slot.entry) return activate(slot, t0, true);
    if (!compiled) {
      pausePrefetch();
      const request = {ward, slot, result: null};
      foreground = request;
      request.result = buildFirstWard(request, t0);
      return request.result;
    }
    // Keep later switches in the animation's existing draw task.
    try {
      while (slot.gen) stepBuild(slot);
    } catch (error) {
      dropSlot(ward, slot);
      throw error;
    }
    return activate(slot, t0, false);
  }

  function warmEntry(slot) {
    if (!slot.entry || slot.warmed) return;
    for (const tex of slot.entry.textures) renderer.initTexture(tex);
    slot.warmed = Promise.all([compilePrograms(slot.entry.group, scene), slot.entry.reliefReady]).then(([ok]) => {
      if (!ok || disposed || failed || !slot.entry) return;
      slot.compiled = true;
      onReady?.(); // its picture can be drawn now (drawNeighbour)
    }, () => { if (cache.get(slot.entry.ward) === slot && slot.entry !== current) dropSlot(slot.entry.ward, slot); }); // its atlas did not come: built again if it is opened
  }

  /**
   * Draws a neighbouring ward at rest in place of the plate, for the picture of it that stands beside the box, then puts
   * the plate back. Only a neighbour the prefetch has built and compiled: anything else would be built here, in one task,
   * while the box is in view. Returns false then (the page waits for onReady). The cache and the prefetch are not touched.
   */
  function drawNeighbour(ward, f, projection, unitsPerPx) {
    const slot = cache.get(ward);
    if (!plate || !compiled || !current || !slot?.entry || !slot.compiled || slot.season !== shown?.season) return false;
    const own = {entry: current, plate, life};
    bind(slot.entry);
    plate = {...slot.entry.plate, frames: 0}; life = slot.life ??= createLife(slot.entry.plate.parts);
    try { return draw(f, projection, unitsPerPx); }
    finally { bind(own.entry); plate = own.plate; life = own.life; }
  }

  function pumpPrefetch() {
    if (disposed || idleHandle !== null) return;
    const hasPending = lastNeighbours.some(w => {
      if (w === plate?.ward) return false;
      const slot = cache.get(w);
      return slot && (!slot.entry || !slot.warmed);
    });
    if (!hasPending) return;
    idleHandle = idle(deadline => {
      idleHandle = null;
      if (disposed) return;
      for (const w of lastNeighbours) {
        if (w === plate?.ward) continue;
        const slot = cache.get(w);
        if (!slot) continue;
        if (!slot.entry) {
          try {
            // As many steps as the idle period has room for (a sliced step is about TASK_SLICE_MS; a few unsliced ones, the soft field
            // and the part meshes, can be longer); one step when there is no deadline (the setTimeout fallback passes none).
            do stepBuild(slot); while (slot.gen && (deadline?.timeRemaining() ?? 0) >= TASK_SLICE_MS);
            if (slot.entry) warmEntry(slot);
          } catch (error) {
            dropSlot(w, slot);
            console.warn(`Prefetch ${w} failed:`, error);
          }
          pumpPrefetch();
          return;
        }
        if (!slot.warmed) {
          warmEntry(slot);
          pumpPrefetch();
          return;
        }
      }
    });
  }

  function pausePrefetch() {
    cancelIdle(idleHandle); clearTimeout(prefetchTimer);
    idleHandle = prefetchTimer = null;
  }

  /** Pre-builds and warms up neighbouring wards during idle time so switching stays off the main path. */
  function prefetch(wards) {
    if (disposed || failed) return;
    lastNeighbours = wards.filter(hasPlate);
    evict(new Set([plate?.ward, ...lastNeighbours]));
    for (const w of lastNeighbours) slotFor(w);
    clearTimeout(prefetchTimer);
    prefetchTimer = setTimeout(pumpPrefetch, PREFETCH_DELAY_MS);
  }

  const roomHand = createRoomHand({renderer, scene, camera, paper: paperShadow.material.uniforms, curve: shared.uProbeCurve, onReady: () => onReady?.()});
  let paper = null; // the sheet the hand's lamp has textures of (backdrop.js paper())
  /** Takes up another sheet, or none. */
  function setPaper(next) {
    paper = next;
    const u = paperShadow.material.uniforms;
    for (const [slot, image] of [[u.uFibre, paper?.fibre], [u.uMark, paper?.mark]]) {
      if (slot.value !== dummyRgba) slot.value.dispose();
      slot.value = dummyRgba;
      if (!image) continue;
      slot.value = new THREE.Texture(image);
      slot.value.wrapS = slot.value.wrapT = THREE.RepeatWrapping; slot.value.flipY = false; slot.value.needsUpdate = true;
    }
    if (paper) u.uSheetColor.value.set(paper.color);
    for (const [i, box] of u.uRead.value.entries()) { const {left, top, right, bottom} = paper?.read[i] ?? {left: -1e4, top: -1e4, right: -1e4, bottom: -1e4}; box.set(left, top, right, bottom); }
    [u.uSheet.value.z, u.uSheet.value.w] = paper?.tile ?? [1, 1];
  }
  /** Where the hand is on the lid's level (x, z): at rest, behind the middle of the box as the page sees it. */
  const handOnLid = (f, projection) => groundPoint(projection, ...handOnScreen(canvas.width / canvas.height, f.px, f.py));
  /** The hand's lamp over the page's paper (ground-shadow.js) and room (room-hand.js), `bright` of it. */
  function lightPaper(f, projection, bright, dt) {
    if ((f.paper ?? null) !== paper) setPaper(f.paper ?? null);
    const u = paperShadow.material.uniforms;
    const [x, z] = handOnLid(f, projection), [lx, ly, lz] = handLampPosition(x, z);
    u.uHand.value.set(lx, ly, lz, paper ? bright * ROOM.hand.bright : 0);
    u.uSheet.value.x = canvas.clientWidth / Math.max(1, canvas.width); u.uSheet.value.y = canvas.height;
    roomHand.update({night: f.night, room: f.room ?? null, bright, still: f.still, dt, aspect: canvas.width / Math.max(1, canvas.height), zoom: f.zoom, panX: f.panX, panY: f.panY});
  }

  /** Hangs the key light: the window by day, by night the candle, wavering at time `now` (null: still), giving `burn` of its light. */
  const setShadowEdge = ({soft, bias}) => { key.shadow.radius = soft; key.shadow.normalBias = bias; };
  function setKey(night, now, burn = 1) {
    const from = night ? 'flame' : 'window';
    key.shadow.camera = keyCamera[from]; key.shadow.bias = SHADOW_DEPTH_BIAS[from];
    if (!night) {
      shared.uKeyAt.value.set(KEY[0], KEY[1], KEY[2], 0); shared.uKeyC.value.fromArray(ROOM.key.day);
      key.color.set(ROOM.direct.key.day.color); key.intensity = ROOM.direct.key.day.intensity;
    } else {
      const {at, color, lid, pieces} = ROOM.candle, [dx, dy, dz] = candleWaver(now, flame);
      shared.uKeyAt.value.set(at[0] + dx, at[1] + dy, at[2] + dz, 1); shared.uKeyC.value.fromArray(color).multiplyScalar(lid * burn);
      key.color.setRGB(color[0], color[1], color[2]); key.intensity = pieces * burn;
    }
    setShadowEdge(SHADOW_EDGE.window);
    const {x, y, z} = shared.uKeyAt.value;
    key.position.set(x, y, z); if (!night) key.position.setLength(KEY_DISTANCE);
  }

  /**
   * @param {import('../renderer.js').Frame & {presence?:number}} f
   * @param {Float32Array} projection camera matrix for this frame (projection × the page's view)
   * @param {number} unitsPerPx plate units covered by one device pixel
   */
  function draw(f, projection, unitsPerPx) {
    if (!plate || !compiled || failed) return false;
    const quiet = f.still || f.flat, dt = Math.min(.05, Math.max(0, (f.time - lastTime) / 1000) || .016); lastTime = f.time;
    const want = f.presence ?? 0;
    if (f.still) { presence.x = want; presence.v = 0; } else stepSpring(presence, want, want > presence.x ? 8 : 2.2, dt);
    const [lx, lz] = handOnLid(f, projection).map(value => Math.max(-430, Math.min(430, value)));
    const lampH = ROOM.lamp.height, hang = front => [lx + VIEW[0] / VIEW[1] * lampH * front, lampH, lz + VIEW[2] / VIEW[1] * lampH * front], lampAt = hang(-1);
    const now = fixedClock ?? f.time;
    const state = life.update(dt, {time: now, light: [lx, lz], view: [VIEW[0] / VIEW[1], VIEW[2] / VIEW[1]], presence: presence.x, still: f.still, lift: f.lift, maps: plate.maps, mapW: plate.mw, mapH: plate.mh});
    canvas.dataset.under = state.under ? plate.parts[state.under - 1].id : '';
    packLifeState(state.a, state.b, stateData); stateTexture.needsUpdate = true;
    if (stood(plate.shade, state.a, stoodData)) stoodTexture.needsUpdate = true;
    shared.uLightUp.value = litUp ? sceneUp(plate.scene, state.a) : 0;
    shared.uAfloatUp.value = plate.boat ? afloatUp(state.b[plate.boat.index * 4 + 2]) : -1;
    if (plate.boat) shared.uAfloatAt.value.set(plate.boat.rect[0] + state.b[plate.boat.index * 4], plate.boat.rect[1] + state.b[plate.boat.index * 4 + 1], 1 / plate.boat.rect[2], 1 / plate.boat.rect[3]);
    // Dev only (?export=glb): once the plate has settled, download it at rest for a ThreeRT reference render
    // (docs/MAKIE_THREERT_REFERENCE.md). The production build drops this branch and the module.
    if (import.meta.env.DEV && ++plate.frames === 30 && new URLSearchParams(location.search).get('export') === 'glb') {
      const pose = {ward: plate.ward, parts: plate.parts, soft: plate.soft, ident: plate.ident, mw: plate.mw, mh: plate.mh,
        a: Float32Array.from(state.a), b: Float32Array.from(state.b), box};
      void import('./export-glb.js').then(m => m.downloadPlateGlb(doc, pose))
        .then(bytes => { canvas.dataset.exported = String(bytes); }, error => { console.error('glb export failed', error); canvas.dataset.exported = 'error'; });
    }

    shared.uRolls.value = ROLLS_SHOWN[f.rolls ?? 'all'];
    shared.uOpening.value = f.opening * f.opening * (3 - 2 * f.opening);

    // The cords feel the box pulled along its track; reduced motion leaves them hanging still.
    const offset = (f.offset ?? 0) * unitsPerPx * canvas.width / Math.max(1, canvas.clientWidth), velocity = (offset - drift.offset) / dt;
    const pull = quiet ? 0 : Math.max(-6000, Math.min(6000, -(velocity - drift.velocity) / dt * .5));
    drift.offset = offset; drift.velocity = velocity;
    const strands = [];
    for (const c of cords) {
      if (quiet) c.cord.settle(c.anchor); else c.cord.step(dt, {anchor: c.anchor, ax: pull, kick: (f.kick ?? 0) * 420});
      strands.push(...cordTube(c.cord.points, c.out));
    }
    setCords(strands);

    // Light: a key from the window side, a cool dim room by night, and the hand's own lamp.
    const night = f.night;
    // An aged box sits in a slightly quieter day. (The ground is dark by its own structure now, so the pieces no longer need the light held down to sit above it.)
    const age = shared.uAge.value, dayDim = night ? 1 : 1 - .14 * age;
    const time = roomTime(night);
    const lampLit = night ? f.burn ?? 1 : 1; // the hand's lamp is lit from the candle
    const roomLit = shared.uRoomLit.value = ROOM.candle.moon + (1 - ROOM.candle.moon) * lampLit;
    setKey(night, quiet || fixedClock !== null ? null : now, f.burn); key.intensity *= dayDim;
    if (!groundProbe) roomProbe.select(shown.season, currentSky());
    const traced = !groundProbe && roomProbe.update(night, lampLit, KEY[1], shared.uKeyAt.value, ROOM.candle.color);
    if (traced) {
      const {x, y, z} = shared.uProbeDirect.value;
      key.color.setRGB(x, y, z); key.intensity = 1;
      ambient.intensity = 0; // the room's spherical harmonics do the diffuse work
      if (night) setShadowEdge(SHADOW_EDGE.flame);
    } else {
      ambient.color.set(ROOM.direct.ambient[time].color); ambient.intensity = ROOM.direct.ambient[time].intensity * dayDim * roomLit;
      scene.environmentIntensity = ROOM_ENV.gain[time] * dayDim * roomLit;
    }
    const sunny = shared.uSunPaper.value.y > 0;
    sun.shadow.autoUpdate = sunny; sun.intensity = Number(sunny);
    if (sunny) {
      const {x, y, z} = shared.uSun.value;
      sun.color.setRGB(x, y, z); fitSun(shared.uSunAt.value, shared.uOpening.value);
    }
    // Under the traced room, cast shadows block 100% of direct light because SH + PMREM supply physical indirect fill.
    key.shadow.intensity = traced ? 1 : SHADOW_STRENGTH;
    if (import.meta.env.DEV) {
      const set = roomProbe.shown(night);
      canvas.dataset.roomProbe = traced ? `${set.season}.${night ? 'moon+candle' : 'day'}` : 'fallback';
      canvas.dataset.skySlot = traced ? set.slot : '';
    }
    shared.uRoomTint.value.fromArray(roomTint(night));
    placeBakedLight();
    lamp.position.set(...hang(ROOM.lamp.front[time])); lamp.intensity = ROOM.lamp.glow[time] * (ROOM.lamp.rest + presence.x) * lampLit;

    lightPaper(f, projection, night ? presence.x * lampLit * (1 - shared.uOpening.value) : 0, dt);
    const {uShadeSky, uShadeKey} = paperShadow.material.uniforms;
    uShadeKey.value.setScalar(1).sub(uShadeSky.value).multiplyScalar(night ? f.burn ?? 1 : 0);

    shared.uLamp.value.set(lampAt[0], lampAt[1], lampAt[2]);
    shared.uTime.value = (now / 1000) % 3600;
    shared.uNight.value = night ? 1 : 0;
    // A frame may carry the lid's age in years (the demonstration runs it from new to the Hatsune set's age); without one, the age it was made with.
    shared.uAge.value = f.years == null ? ageValue : ageFromYears(f.years);
    setAge(shared.uAge.value); setPolished(traced); // the coat it leaves room for ages
    shared.uPresence.value = presence.x * lampLit;
    shared.uPx.value = unitsPerPx;
    for (let i = 0; i < trails.length; i++) {
      const p = f.trails?.[i];
      if (p && fixedClock === null) trails[i].set(p.x, p.z, trailIntensity(p.time, f.time, f.still));
      else trails[i].set(0, 0, 0);
    }

    const w = canvas.width, h = canvas.height;
    if (size.w !== w || size.h !== h) { size.w = w; size.h = h; renderer.setSize(w, h, false); }
    // three's view is the page's lookAt; its projection is whatever makes projection × view equal the page's matrix.
    pageMatrix.fromArray(projection);
    camera.projectionMatrix.multiplyMatrices(pageMatrix, camera.matrixWorld); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    try { renderer.render(scene, camera); }
    catch (error) { if (!failed) throw error; }
    if (failed) return false;
    renderer.resetState();
    // Leave the context as the relief renderer expects to find it.
    gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); gl.depthMask(true); gl.disable(gl.BLEND);
    // study.js writes 'webgl' once after init; the frame says which renderer actually drew it.
    canvas.dataset.renderer = 'three';
    return true;
  }

  // Dev only, for scripts/plate-fallback-shots.mjs: the box without its shadow, drawn at once (a paused page draws no more frames; true when
  // the paper beside the box came out empty), and the shadow alone for a box at rest: a picture of the camera-plane rectangle SHADOW_REF, its
  // alpha what the shadow takes from the paper.
  if (import.meta.env.DEV) {
    window.__kyotoShadowless = () => {
      // On the paper beside the box's right wall, toward the viewer: in the shadow by day and by night, clear of the cord.
      const beside = new THREE.Vector3(BOX_WALLS.body.halfW + 20, PAPER_Y, BOX_WALLS.body.halfH * .6).project(camera), pixel = new Uint8Array(4);
      const alpha = shown => {
        paperShadow.visible = shown; renderer.render(scene, camera);
        gl.readPixels(Math.round((beside.x + 1) / 2 * canvas.width), Math.round((beside.y + 1) / 2 * canvas.height), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return pixel[3];
      };
      const shaded = alpha(true), bare = alpha(false);
      renderer.resetState();
      return shaded > 0 && bare === 0; // nothing there with the shadow on: the point is wrong, and says nothing
    };
    window.__kyotoShadow = scale => {
      const w = Math.round(SHADOW_REF.w * scale), h = Math.round(SHADOW_REF.h * scale), rows = new Uint8Array(w * h * 4), pixels = new ImageData(w, h);
      const eye = new THREE.OrthographicCamera(-SHADOW_REF.w / 2, SHADOW_REF.w / 2, SHADOW_REF.h / 2, -SHADOW_REF.h / 2, NEAR, FAR);
      eye.position.copy(camera.position); eye.quaternion.copy(camera.quaternion);
      const target = new THREE.WebGLRenderTarget(w, h), only = new THREE.Scene(); only.add(paperShadow); paperShadow.visible = true;
      renderer.setRenderTarget(target); renderer.render(only, eye); renderer.readRenderTargetPixels(target, 0, 0, w, h, rows); renderer.setRenderTarget(null);
      scene.add(paperShadow); target.dispose();
      for (let y = 0; y < h; y++) pixels.data.set(rows.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = Math.round(pixels.data[i] / 3) * 3; // WebP keeps alpha without loss: steps the eye cannot tell bring the file within its budget
      const picture = doc.createElement('canvas'); picture.width = w; picture.height = h; picture.getContext('2d')?.putImageData(pixels, 0, 0);
      return picture;
    };
  }

  if (groundProbe) window.__kyotoGround = texel => {
    const {halfW, halfH} = LID.picture, {run, top, foot} = BAKED_LIGHT.box;
    const above = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, NEAR, FAR);
    above.position.set(0, FAR / 2, 0); above.up.set(0, 0, -1); above.lookAt(0, 0, 0);
    // The lid by itself in plain daylight: no lamp, nothing standing on it, none of the light that is baked from this very picture.
    wardGroup.visible = false; shared.uContact.value = dummyRgba; shared.uTilt.value.identity();
    shared.uLightGain.value = shared.uLightUp.value = shared.uPresence.value = shared.uNight.value = shared.uOpening.value = 0; shared.uPx.value = 1 / texel; setKey(false, null);
    /** @param {number} w @param {number} h @param {number} [as] one of LAID */
    const snap = (w, h, as = 0) => {
      laidFlat.value = as;
      const target = new THREE.WebGLRenderTarget(w, h), rows = new Uint8Array(w * h * 4), picture = doc.createElement('canvas'), pixels = new ImageData(w, h);
      renderer.setRenderTarget(target); renderer.render(scene, above); renderer.readRenderTargetPixels(target, 0, 0, w, h, rows); renderer.setRenderTarget(null);
      for (let y = 0; y < h; y++) pixels.data.set(rows.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      picture.width = w; picture.height = h; picture.getContext('2d')?.putImageData(pixels, 0, 0); target.dispose();
      return picture.toDataURL('image/png');
    };
    const lid = snap(2 * halfW * texel, 2 * halfH * texel);
    const walls = snap((run[1] - run[0]) * texel, (top - foot) * texel, LAID.walls); // over the lid: drawn at the very front
    boxGroup.visible = false; wardGroup.visible = true;
    const atlas = shared.uRelief.value.image, [piece, finish] = [LAID.piece, LAID.finish].map(as => snap(atlas.width / 2, Math.floor(atlas.height / 6), as));
    laidFlat.value = 0; boxGroup.visible = true;
    return {lid, walls, piece, finish};
  };

  /** A tap on a part in close-up. Returns the part's id, or '' when the tap met bare ground. */
  function poke(x, z, time) {
    if (!plate) return '';
    const index = partAt(plate.maps, plate.mw, plate.mh, x, z);
    return index && life.act(index, time) ? plate.parts[index - 1].id : '';
  }

  built = true;
  return {
    setWard, prefetch, prepare, newSeason, draw, drawNeighbour, poke, active: () => Boolean(plate),
    animating: roomHand.animating,
    /** True during the first build and compile, or while a failure waits for the still picture. */
    loading: () => failed || Boolean(foreground || (plate && !compiled)),
    /** The room the box mirrors is here too, or did not come; until then the box stands in for it with a plainer one. */
    settled: roomProbe.settled,
    dispose() {
      disposed = true;
      pausePrefetch();
      cancelForeground();
      freePlate();
      freeShown();
      evict(new Set());
      if (cordMesh) cordMesh.geometry.dispose();
      roomHand.dispose();
      setPaper(null);
      for (const d of disposables.splice(0)) d.dispose?.();
      scene.environment = null;
      renderer.dispose();
    },
  };
  } finally {
    if (!built) { for (const d of disposables.splice(0)) d.dispose?.(); scene.environment = null; renderer.dispose(); }
  }
}
