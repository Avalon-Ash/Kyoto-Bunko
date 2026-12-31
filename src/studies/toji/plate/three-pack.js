// Bent environment reflection and polished edge normals adapted from gokayfem/glsl-studies, metals/lib/07_engine_turned_perlon_guilloche.glsl (MIT, © 2026 Gökay Aydoğan).
// Pure data for the three.js plate renderer (three-renderer.js): material table, box and mesh packing, motion state
// packing and the GLSL that moves a part. Nothing here imports three, so node:test can check it.
import {MAT_LOOK, lookOf, AGE_COLORS, COAT_KIND, TONE, TIER, RECIPE, meshLook} from './mat.js';
import {ROOM, BAKED_LIGHT} from './room.js';
import {LID} from './lid.js';
import {FEEL} from '../feel.js';
import {MAX_PARTS} from './parts.js';
import {AFLOAT} from './rest-shade.js';
import {CELL} from './reliefs.js';
import {PLATE} from './vocab.js';
import {BOX_VERTEX, BOX_WALLS, PAPER_Y, PART, ROLLS_SHOWN} from './box.js';

/** Luminance weights shared by the box surfaces and the picture on the lid. */
export const M_LUMA = [.3, .55, .15];
const lumaGlsl = glslCompactVec3(M_LUMA);

/** MAT → a raised part's MeshPhysicalMaterial parameters and shader columns: the `mesh` column of MAT_LOOK (mat.js). */
export const MATERIALS = Object.freeze(Object.fromEntries(Object.entries(MAT_LOOK).filter(([, row]) => row.mesh).map(([id, row]) => [id, row.mesh])));

/**
 * A material as it looks at `age` (0 as new, 1 as the Hatsune trousseau today): the numbers and the colour move toward
 * the entry's `aged` values. Raised gold goes paler, flatter and less saturated than the ground it stands on.
 */
export function agedSpec(spec, age) {
  if (!spec.aged || !(age > 0)) return spec;
  const out = {...spec};
  for (const [k, v] of Object.entries(spec.aged)) {
    if (typeof v === 'number') out[k] = spec[k] + (v - spec[k]) * age;
    else {
      const a = parseInt(spec[k].slice(1), 16), b = parseInt(v.slice(1), 16);
      const ch = s => Math.round((a >> s & 255) + ((b >> s & 255) - (a >> s & 255)) * age);
      out[k] = '#' + (ch(16) << 16 | ch(8) << 8 | ch(0)).toString(16).padStart(6, '0');
    }
  }
  return out;
}

/** The box has its own small material ids (see buildBox in box.js). */
/**
 * The inside of the box and its tray (box ids 22, 28): plain nashiji, as the insides of the Hatsune boxes are: amber lacquer over an even
 * scatter of gold flake, no picture. three.js has already lit the face (the lamp's glow, the shade under the rolls); that light is kept
 * as the light on the flake, so the inside is not a flat brown.
 */
export const BOX_INNER_FRAG_GLSL = `
{
  vec3 nn=abs(normalize(vKyotoSideN)),w=vKyotoSideW;
  vec2 sp=nn.y>.6?w.xz:(nn.x>nn.z?w.zy:w.xy);
  mWake=0.;mSh=1.;mSetKey(vKyotoSideW);mSetLightAt(normalize(vKyotoSideN),vKyotoSideW,sp);
  float lit=dot(outgoingLight,${lumaGlsl});
  vec3 nj=mNashiji(1.05,M_GOLD)*vec3(1.,.86,.62);
  // The flakes have taken the key light once already (mSetLightAt): beside the candle, where that is several times the day's, its second share is held down.
  lit/=1.+uKeyAt.w*4.*lit;
  outgoingLight=mix(outgoingLight*mix(.55,.3,uKeyAt.w),nj*(.5+2.3*lit),.8);
}`;
/** What the box's floor and all that lies on it send up, over what a white level face there would with nothing round it (linear; path traced: tools/box-trace/inside.py). It lights what lies in the box from below. */
export const BOX_INNER_SENDS = [.37, .28, .16];
/** What the lid's own ground sends on of the light on it: the mean of the eleven lids as scripts/plate-ground.mjs reads them, linear. */
export const LID_SENDS = [.49, .22, .07];
/** How thick a leaf reads on the edge of a pile or the end of a scroll, in plate units: several of real paper together, which part where they were turned. */
const LEAF_EDGE = 1.15;
/** Matt leaf gold as it lies on paper, linear. It is lit by the light the paper has, so the shader takes it as a share of the paper's own colour (uGoldOver). */
export const LEAF_GOLD = [.56, .35, .1];
/**
 * The papers in the box (contents.js: the scrolls' covers, the ryoshi in the tray), decorated as a box of this rank has them: small squares of
 * cut gold leaf (kirihaku) and a dust of gold (sunago), gathered in a drifting cloud band, over a faint dye under the cloud. Laid by uv, so it
 * goes round a scroll. three.js's own lighting is kept as the light on it.
 */
export const BOX_PAPER_FRAG_GLSL = `
{
  vec2 sp=vKyotoSide;
  if(uPaper.y>.5){
    // The edges of the leaves, uv.x across them. Where a leaf is thinner than a pixel only the wider gaps are left to see.
    float across=max(fwidth(sp.x),1e-4),seen=1.-smoothstep(.3,.9,across/${glslFloat(LEAF_EDGE)});
    float leaf=.5+.5*cos(6.2832*sp.x/${glslFloat(LEAF_EDGE)}+3.*mVnoise(vec2(sp.x*.4,sp.y*.05)));
    float gap=smoothstep(.55,.85,mVnoise(vec2(sp.x*.8,sp.y*.03+9.)));
    outgoingLight*=(1.-.3*seen*(1.-leaf))*(1.-.22*gap);
  } else {
    float cloud=smoothstep(.42,.68,mVnoise(sp*.017+3.)*.7+mVnoise(sp*.06)*.3);
    outgoingLight*=mix(vec3(1.),vec3(.90,.80,.62),cloud*.8);
    float bare=.42*(1.-uPaper.x),soft=clamp(fwidth(sp.x)+fwidth(sp.y),.05,2.);
    vec2 g=floor(sp/7.),f=(fract(sp/7.)-.5-(mHash2(g)-.5)*.4)*7.;float h=mHash(g+7.),turn=6.2832*mHash(g+11.); // each square fell as it would
    f=abs(mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*f);
    float sq=(1.-smoothstep(-.5*soft,.5*soft,max(f.x,f.y)-(.9+1.3*mHash(g+5.))))*step(.88-.5*cloud+bare,h);
    vec2 dg=floor(sp/1.7),df=(fract(sp/1.7)-.3-.4*mHash2(dg+1.))*1.7;
    float dust=(1.-smoothstep(-.5*soft,.5*soft,length(df)-.45))*step(.93-.4*cloud+bare,mHash(dg+3.));
    // Leaf gold lying on paper is matt and lit by what lights the paper: it takes the light for its own colour in place of the paper's.
    outgoingLight*=mix(vec3(1.),uGoldOver,max(sq,dust*.8));
  }
}`;
// The lid's age in years and uAge: age.js (shared with the page's age slider).
export {AGE_TAU_YEARS, CALIBRATION_YEARS, ageFromYears} from './age.js';
const paperLook = (name, color, {gold = 0, edges = false}) => meshLook({name, coat: 'none', shine: false, color, metalness: 0, roughness: .9, clearcoat: 0, clearcoatRoughness: 0, flake: 0, paper: Object.freeze({gold, edges})});
export const BOX_MATERIALS = {
  // Hatsune: the whole body is nashiji (amber lacquer over gold powder), not black lacquer (user decision, handoff §3).
  20: meshLook({name: 'side', color: '#a8722e', metalness: .72, roughness: .45, clearcoat: 1, clearcoatRoughness: .06, flake: 0, nashijiSide: true}),
  // The lid's lip: gold, as on the Hatsune boxes (museum photos show no silver rim).
  21: meshLook({name: 'rim', aged: {color: '#ad9668', roughness: .46}, color: '#c39345', metalness: 1, roughness: .3, clearcoat: .2, clearcoatRoughness: .1, flake: .2}),
  22: meshLook({name: 'inner', coat: 'sunk', color: '#8c6a2d', metalness: .8, roughness: .5, clearcoat: .5, clearcoatRoughness: .1, flake: .5, nashijiInner: true}),
  // Papers (contents.js CONTENT): undyed with gold dust, the edges of a pile, clove-dyed, dark indigo. paper: how much gold lies on it; whether it shows its leaves.
  23: paperLook('paper', '#cdbd98', {gold: 1}),
  25: paperLook('edges', '#d9c8a2', {edges: true}),
  29: paperLook('clove', '#8f6c45', {gold: .45}),
  30: paperLook('indigo', '#2b3040', {gold: .3}),
  24: meshLook({name: 'gold', aged: {color: '#c2aa76', roughness: .46}, color: '#d7a64a', metalness: 1, roughness: .3, clearcoat: .2, clearcoatRoughness: .1, flake: .3}),
  26: meshLook({name: 'edge', aged: {color: '#b39c6c', roughness: .46}, color: '#c99a42', metalness: 1, roughness: .3, clearcoat: .2, clearcoatRoughness: .1, flake: .3}),
  27: meshLook({name: 'cord', shine: false, color: '#85100a', metalness: 0, roughness: .6, clearcoat: 0, clearcoatRoughness: 0, flake: 0}),
  28: meshLook({name: 'tray', coat: 'sunk', color: '#b4843a', metalness: .8, roughness: .5, clearcoat: .5, clearcoatRoughness: .1, flake: .5, nashijiInner: true}),
};

/** The lid's own ground (box ids 0): the picture is painted on it. */
export const GROUND_LID = meshLook({name: 'lid', color: '#ffffff', metalness: .3, roughness: .4, clearcoat: 1, clearcoatRoughness: .06, flake: 0});

/** Texels per row of the motion texture; row 0 holds `a` (sway, stand, rise, glow), row 1 holds `b` (dx, dz, lift, group). */
export const STATE_WIDTH = MAX_PARTS, STATE_HEIGHT = 2;

/** Writes createLife's two Float32Arrays into one RGBA float texture's data, row 0 then row 1. */
export function packLifeState(a, b, out = new Float32Array(STATE_WIDTH * STATE_HEIGHT * 4)) {
  const row = STATE_WIDTH * 4;
  if (a.length < row || b.length < row) throw new Error('packLifeState: state arrays are shorter than MAX_PARTS * 4');
  out.set(a.subarray(0, row), 0); out.set(b.subarray(0, row), row);
  return out;
}

/** Splits buildBox's vertices [from, to) by box material id: Map(id → {position, normal, uv, part}) of Float32Arrays. */
export function sliceBox(data, from, to) {
  const {position, normal, uv, mat: matOffset, part, shut, stride} = BOX_VERTEX;
  const lists = new Map();
  for (let v = from; v < to; v++) {
    const i = v * stride, mat = data[i + matOffset];
    if (!lists.has(mat)) lists.set(mat, {position: [], normal: [], uv: [], part: [], shut: []});
    const l = lists.get(mat);
    for (let k = position; k < normal; k++) l.position.push(data[i + k]);
    for (let k = normal; k < uv; k++) l.normal.push(data[i + k]);
    for (let k = uv; k < matOffset; k++) l.uv.push(data[i + k]);
    l.part.push(data[i + part]); l.shut.push(data[i + shut]);
  }
  return new Map([...lists].map(([mat, l]) => [mat, {position: new Float32Array(l.position), normal: new Float32Array(l.normal), uv: new Float32Array(l.uv), part: new Float32Array(l.part), shut: new Float32Array(l.shut)}]));
}

/**
 * LID (lid.js, docs/adr/0029) as GLSL constants: the lid's geometry and the pieces' pose numbers. Guarded, so a shader that
 * takes several chunks holding it defines it once. The shaders name these and never spell a value of the lid themselves
 * (scripts/lid.test.mjs).
 */
export const LID_GLSL = [
  '#ifndef KYOTO_LID',
  '#define KYOTO_LID',
  `const vec2 LID_PICTURE=vec2(${glslFloat(LID.picture.halfW)},${glslFloat(LID.picture.halfH)}),LID_RIM=vec2(${glslFloat(LID.rim.halfW)},${glslFloat(LID.rim.halfH)});`,
  `const float ${Object.entries({
    LID_DOME: LID.dome, LID_SWELL: LID.swell, LID_FADE_FROM: LID.fade.from, LID_FADE_TO: LID.fade.to,
    LID_REST_PART: LID.rest.part, LID_REST_TREE: LID.rest.tree, LID_REST_MIST: LID.rest.mist,
    LID_STAND_FROM: LID.standUp[0], LID_STAND_TO: LID.standUp[1], LID_SLOPE_STEP: LID.slopeStep,
    LID_OPEN_LIFT: LID.open.lift, LID_OPEN_SLIDE: LID.open.slide, LID_PIVOT_Y: LID.pivotY,
  }).map(([name, v]) => `${name}=${glslFloat(v)}`).join(',')};`,
  'float lidDomeY(vec2 p){vec2 r=p/LID_RIM;return LID_DOME*(1.-r.x*r.x)*(1.-r.y*r.y);}',
  'vec3 lidDomeN(vec2 p){vec2 r=p/LID_RIM,rr=1.-r*r;return normalize(vec3(2.*LID_DOME*p.x/(LID_RIM.x*LID_RIM.x)*rr.y,1.,2.*LID_DOME*p.y/(LID_RIM.y*LID_RIM.y)*rr.x));}',
  '#endif',
].join('\n');

/**
 * Opening and leaning, for a point p in a vertex chunk that declares uOpening and uTilt: the lid (and what is on it) rises
 * and slides back with the opening, then the whole box leans about the pivot. A text template expanded where it is used,
 * not a GLSL function (docs/adr/0028 B0, docs/adr/0029). `opens` is the GLSL condition for "this point moves with the lid"
 * ('' when it always does).
 */
const lidPoseGlsl = (opens = '') =>
  `${opens ? `${opens}{` : ''}p.y+=uOpening*LID_OPEN_LIFT; p.z-=uOpening*LID_OPEN_SLIDE;${opens ? '}' : ''}
  vec3 centre=vec3(0.,LID_PIVOT_Y,0.); p=uTilt*(p-centre)+centre;`;

/** Layer 0 height field: the shallow dome plus the blurred soft swell modulated by each bank's rise state. */
const GROUND_Y_FN_GLSL = `float groundY(vec2 p){
  vec2 c=clamp(p,-LID_PICTURE,LID_PICTURE),uv=(c+LID_PICTURE)/(2.*LID_PICTURE);
  ivec2 sz=textureSize(uIdent0,0);
  int id=int(texelFetch(uIdent0,clamp(ivec2(uv*vec2(sz)),ivec2(0),sz-1),0).r*255.+.5);
  float rise=texelFetch(uState,ivec2(id,0),0).z;
  float dome=lidDomeY(p);
  vec2 e=1.-smoothstep(LID_PICTURE-LID_FADE_FROM,LID_PICTURE-LID_FADE_TO,abs(c));
  return dome+textureLod(uSoft0,uv,0.).r*LID_SWELL*mix(.3,1.,rise)*e.x*e.y;
}`;
export const GROUND_GLSL = `
uniform sampler2D uSoft0, uIdent0;
${LID_GLSL}
${GROUND_Y_FN_GLSL}`;

/**
 * Downsamples the red channel of layer 0 (4×4 box, matching mip 2 of the legacy GPU blur) and runs a
 * 15-tap separable Gaussian blur (`exp(-i*i/14)`), producing the soft swell height field in 0..1.
 */
export function bakeSoftLayer(rgba, w, h) {
  const sw = Math.round(w / 4), sh = Math.round(h / 4);
  const src = new Float32Array(sw * sh), tmp = new Float32Array(sw * sh), dst = new Float32Array(sw * sh);
  for (let sy = 0; sy < sh; sy++) {
    const y0 = Math.floor(sy * h / sh), y1 = Math.min(h, Math.floor((sy + 1) * h / sh));
    for (let sx = 0; sx < sw; sx++) {
      const x0 = Math.floor(sx * w / sw), x1 = Math.min(w, Math.floor((sx + 1) * w / sw));
      let sum = 0, count = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { sum += rgba[(y * w + x) * 4]; count++; }
      src[sy * sw + sx] = count ? sum / (count * 255) : 0;
    }
  }
  const weights = new Float32Array(15);
  let norm = 0;
  for (let i = -7; i <= 7; i++) { const wt = Math.exp(-(i * i) / 14); weights[i + 7] = wt; norm += wt; }
  for (let i = 0; i < 15; i++) weights[i] /= norm;
  for (let y = 0; y < sh; y++) {
    const row = y * sw;
    for (let x = 0; x < sw; x++) {
      let sum = 0;
      for (let i = -7; i <= 7; i++) sum += weights[i + 7] * src[row + Math.max(0, Math.min(sw - 1, x + i))];
      tmp[row + x] = sum;
    }
  }
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      let sum = 0;
      for (let i = -7; i <= 7; i++) sum += weights[i + 7] * tmp[Math.max(0, Math.min(sh - 1, y + i)) * sw + x];
      dst[y * sw + x] = sum;
    }
  }
  return {data: dst, sw, sh};
}

/** A number as a GLSL float, written out in full (String, not toFixed), so the shader holds exactly the table's value. */
export function glslFloat(v) { const text = String(v); return /[.e]/.test(text) ? text : `${text}.`; }
/** Use the compact spelling of legacy inline colors so the generated shaders keep their cache keys. */
export function glslCompactVec3(color, separator = ',') {
  return `vec3(${color.map(v => glslFloat(v).replace(/^(-?)0\./, '$1.')).join(separator)})`;
}
const glslVec3 = c => `vec3(${c.map(glslFloat).join(',')})`;
/**
 * ROOM (room.js) as GLSL constants: the room the box sits in, for the lid's shader and the pieces' alike. The shaders name
 * these and never spell a value of the room themselves (scripts/room.test.mjs).
 */
/**
 * The Sun, or by night the Moon. uSunAt: the way to it. uSunMap: how much of it each point of the paper's level sees (bake-box-room.py), over uSunRect
 * (x0, z0, 1 / width, 1 / depth), and none outside. A point over the paper sees what the paper does where its ray to the light comes down.
 */
export const SUN_GLSL = `
uniform vec3 uSunAt; uniform sampler2D uSunMap; uniform vec4 uSunRect;
uniform vec3 uSunPaper; // how much more of it the paper sends on than of all the other light there (0: it does not come to the box)
float kyotoSunOnPaper(vec2 p,float lod){vec2 uv=(p-uSunRect.xy)*uSunRect.zw;return uv==clamp(uv,0.,1.)?textureLod(uSunMap,uv,lod).r:0.;}
float kyotoSunBeam(vec3 at){return kyotoSunOnPaper(at.xz-uSunAt.xz/uSunAt.y*(at.y-(${glslFloat(PAPER_Y)})),0.);}`;
/**
 * How the room's pictures are developed (bake-room.py tone(), docs/adr/0055), linear light in and out: x / (1 + z x) as far as x; from there a logarithm
 * of the scale y. The share w of it goes by the brightest channel, hue kept, the rest channel by channel, so what is very bright pales.
 */
export const DEVELOP_GLSL = `
uniform vec4 uProbeCurve;
vec3 kyotoDeveloped(vec3 c){
  vec4 light=vec4(c,max(max(c.r,c.g),max(c.b,1e-6))),low=min(light,uProbeCurve.x);float bend=1.+uProbeCurve.z*uProbeCurve.x;
  vec4 shown=min(low/(1.+uProbeCurve.z*low)+uProbeCurve.y*log(1.+(light-low)/uProbeCurve.y)/(bend*bend),1.);
  return mix(shown.rgb,c*shown.a/light.a,uProbeCurve.w);
}`;
export const ROOM_GLSL = [
  `const vec3 ROOM_KEY_DAY=${glslVec3(ROOM.key.day)},ROOM_KEY_NIGHT=${glslVec3(ROOM.key.night)},ROOM_AMB_DAY=${glslVec3(ROOM.amb.day)},ROOM_AMB_NIGHT=${glslVec3(ROOM.amb.night)};`,
  `const float ${Object.entries({
    ROOM_WIN_EDGE_SHARP: ROOM.window.edge.sharp, ROOM_WIN_EDGE_ROUGH: ROOM.window.edge.rough,
    ROOM_WIN_GAIN_SHARP: ROOM.window.gain.sharp, ROOM_WIN_GAIN_ROUGH: ROOM.window.gain.rough,
    ROOM_SKY_FLOOR: ROOM.sky.floor, ROOM_SKY_ZENITH: ROOM.sky.zenith, ROOM_SKY_HORIZON: ROOM.sky.horizon, ROOM_LAMP_SPREAD: ROOM.lamp.spread, ROOM_SHELF_NIGHT: ROOM.shelfNight,
  }).map(([name, v]) => `${name}=${glslFloat(v)}`).join(',')};`,
].join('\n');
/**
 * What a mirror of roughness `rough` shows along the ray `r`, as GLSL text: the sky's light (colour `ambC`) and the window
 * toward `key` (colour `keyC`). The one description of the room's shape: the lid's shader spells it out per pixel (mRoom) and
 * the environment map is the same text drawn on a sphere (room-env.js). `terms` declares up and win; sky and window use them.
 * It is text, not a GLSL function, on purpose: a function call reworded the lid's shader enough for the compiler to round
 * its gold flakes otherwise in two dev views (docs/plans/2026-11-28-room.md, B0). Needs ROOM_GLSL in the shader.
 */
export const roomLightGlsl = ({r, rough, key, keyC, ambC}) => ({
  terms: `float up=smoothstep(ROOM_SKY_HORIZON,1.,${r}.y),win=smoothstep(mix(ROOM_WIN_EDGE_SHARP,ROOM_WIN_EDGE_ROUGH,${rough}),1.,dot(${r},${key}));`,
  sky: `${ambC}*(ROOM_SKY_FLOOR+ROOM_SKY_ZENITH*up*up)`,
  window: `${keyC}*win*mix(ROOM_WIN_GAIN_SHARP,ROOM_WIN_GAIN_ROUGH,${rough})`,
});
const LID_ROOM = roomLightGlsl({r: 'r', rough: 'rough', key: 'uKey', keyC: 'mWinC', ambC: 'mAmbC'});

// The projected object axis carries the part's pose, including lean and sway. Keeping both
// projections unnormalised fades the bend when the axis is end-on or parallel to the normal.
export const BRUSH_REFLECTION_GLSL = `
varying vec3 vKyotoBrushAxis;
uniform float uBrushBend;
vec3 kyotoBrushNormal(vec3 n, vec3 v) {
  vec3 axis=normalize(vKyotoBrushAxis);
  vec3 t=axis-n*dot(n,axis);
  vec3 across=cross(cross(t,v),t);
  return normalize(mix(n,across,uBrushBend));
}`;

/** Shared diamond-halftone kirikane & gold/oxidized-silver helpers for tree trunks and rock bodies. */
export const PART_KIRIKANE_GLSL = `
const vec3 K_M_OXID=${glslCompactVec3(AGE_COLORS.silver.oxid)}; // oxidized silver-grey on shaded faces (matches M_OXID)
const vec3 K_KIRI_GOLD=vec3(.92,.62,.14); // bright cut-gold foil color for halftone kirikane pieces
const vec3 K_KIRI_GOLD_AGED=vec3(.80,.66,.40); // the same foil gone pale and flat with age
vec3 kyotoKiriGold(){return mix(K_KIRI_GOLD,K_KIRI_GOLD_AGED,uAge);}
// Silver sulphides with age: K_TARNISH is what is left of it at age 1 (a warm dark grey). k is how exposed the place
// is to it: 1 in the hollows and the shade, less on ridges and foil that handling keeps rubbed bright.
const vec3 K_TARNISH=${glslCompactVec3(AGE_COLORS.silver.tarnish)};
const vec3 K_ROCK_FOOT=${glslCompactVec3(AGE_COLORS.ground)}; // the aged ground's tone, which a rock keeps at its foot
const float K_ROCK_FOOT_H=9., K_ROCK_FOOT_AMT=.6; // how high the ground's tone climbs the rock, and how fully it takes it
vec3 kyotoAgedSilver(vec3 c,float k){return c*mix(vec3(1.),K_TARNISH,clamp(uAge*k,0.,1.));}
const vec3 K_ROCK_BODY_GOLD=vec3(.45,.29,.09); // dark bronze ground between the gold foil on the lit face of a rock
const vec3 K_ROCK_BODY_SHADE=vec3(.27,.27,.26); // the ground where the rock turns away from the light: oxidized silver, dark
const vec3 K_ROCK_FOIL_SILVER=vec3(.90,.91,.88); // kirigin foil on the lit face (silver wood, three-renderer.js)
const vec3 K_ROCK_FOIL_OXID=vec3(.60,.60,.57); // foil where it turns from the light: oxidized silver
const float K_TRUNK_OXID_SCALE=.76; // oxidized silver brightness on shaded gold trunks relative to K_M_OXID
const float K_TRUNK_OXID_STRENGTH=.4; // blend weight toward oxidized silver on shaded gold trunk faces
const vec3 K_TRUNK_SILVER_SHADE=vec3(.34,.34,.33); // a trunk's shaded side: oxidized silver
const vec3 K_TRUNK_SILVER_LIT=vec3(.74,.75,.73); // a trunk's lit side: silver, a little greyer than the foil on it
const float K_TRUNK_BARK_MASK=.55; // suppress kirikane pieces inside deep bark seams so grain stays readable
const float K_ROCK_LIT_LO=-.35; // rock N.L threshold where shaded M_OXID begins transitioning to gold
const float K_ROCK_LIT_HI=.30; // rock N.L threshold where lit gold reaches full strength
const float K_TRUNK_LIT_LO=-.30; // trunk N.L threshold where shaded M_OXID begins transitioning to gold
const float K_TRUNK_LIT_HI=.55; // trunk N.L threshold where lit gold and dense kirikane reach full strength
const float K_TRUNK_KIRI_CELL=2.8; // trunk kirikane diagonal lattice spacing in plate units
const float K_ROCK_KIRI_CELL=3.0; // rock kirikane diagonal lattice spacing in plate units
const float K_ROCK_SZ_MIN=.08, K_ROCK_SZ_MAX=.37; // half-width of a rock foil diamond in cell units: smallest in the dark, largest in the light
const float K_ROCK_DENS_MIN=.22; // share of cells that carry foil where the rock is darkest (1 where it is lit)
const float K_ROCK_KIRI_JITTER=.24; // rock foil position jitter in cell units
const float K_ROCK_AMT_LO=-.1, K_ROCK_AMT_HI=.62; // N.L range over which foil grows from small and sparse to large and dense
const float K_ROCK_LOW_AMT=.62; // foil amount at the foot of the rock, relative to its shoulders
const float K_ROCK_RIM_AMT=.30; // foil amount added along the outline, where the surface turns edge-on
const float K_ROCK_RIM_EXP=2.; // how tightly that outline boost hugs the edge
const float K_KIRI_SZ=.26; // base half-width of a kirikane square in cell units (<= 3 px at 1440px)
const float K_KIRI_JITTER=.18; // per-cell position jitter in cell units (keeps squares inside cell bounds)
const float K_KIRI_DENS_BASE=.12; // minimum cell occupancy fraction at low litness
const float K_KIRI_DENS_GAIN=1.15; // litness multiplier controlling cell occupancy ramp
const float K_KIRI_AA=.55; // anti-aliasing filter width in pixels for kirikane edges
const float K_TRUNK_KIRI_COVER=.88; // color blend strength of kirikane foil over trunk bark
const float K_ROCK_KIRI_COVER=.96; // color blend strength of kirikane foil over rock body
const float K_OXID_ROUGH=.56; // slightly matte roughness on oxidized silver shaded faces
const float K_KIRI_ROUGH=.36; // daytime metallic roughness on cut-gold kirikane pieces
const float K_KIRI_ROUGH_NIGHT=.46; // calmer nighttime roughness on kirikane pieces to prevent glare
const float K_KIRI_TILT=.45; // per-cell micro-facet normal tilt for subtle kirikane sparkle
const float K_KIRI_SPEC_EXP=56.; // specular exponent for kirikane diamond glints
const float K_KIRI_GLINT=.38; // daytime kirikane glint intensity
const float K_KIRI_NIGHT_GLINT=.22; // nighttime glint scale so kirikane sparkle converges softly
const vec3 K_KIRI_NIGHT_SPEC_TINT=vec3(.78,.66,.48); // warm attenuation on directSpecular at night to avoid grey-white glare
float kyotoHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 kyotoHash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float kyotoKiriPattern(vec2 p,float cell,float amount,float px,out vec2 tilt){
  vec2 q=mat2(.7071,-.7071,.7071,.7071)*p/cell,id=floor(q),j=kyotoHash2(id)-.5,f=fract(q)-.5-j*K_KIRI_JITTER;
  tilt=j;
  float a=clamp(amount,0.,1.),baseSz=K_KIRI_SZ*sqrt(a);
  float dens=clamp(K_KIRI_DENS_BASE+a*K_KIRI_DENS_GAIN,0.,1.);
  float sz=baseSz*(.72+.48*kyotoHash(id+5.1))*step(kyotoHash(id+9.7),dens);
  float pxSafe=max(px,.05),aa=pxSafe/cell*K_KIRI_AA;
  float cov=(1.-smoothstep(sz-aa,sz+aa,max(abs(f.x),abs(f.y))))*step(.02,sz);
  float vis=smoothstep(1.3,3.2,cell/pxSafe);
  return mix(3.8*baseSz*baseSz*dens,cov,vis);
}
float kyotoRockKiriPattern(vec2 p,float amt,float px,out vec2 tilt,out float tone){
  float cell=K_ROCK_KIRI_CELL;
  vec2 q=mat2(.7071,-.7071,.7071,.7071)*p/cell,id=floor(q),j=kyotoHash2(id)-.5,f=fract(q)-.5-j*K_ROCK_KIRI_JITTER;
  tilt=j; tone=kyotoHash(id+2.3);
  // The squares are laid by hand in loose groups, not as a net over the whole rock (an even lattice read as a pine cone): a slow
  // field decides where a group lies; between groups the rock's own powdered body shows, with a stray square here and there.
  vec2 gq=q/2.3,gi=floor(gq),gf=fract(gq);gf=gf*gf*(3.-2.*gf);
  float grp=mix(mix(kyotoHash(gi+31.),kyotoHash(gi+vec2(1.,0.)+31.),gf.x),mix(kyotoHash(gi+vec2(0.,1.)+31.),kyotoHash(gi+vec2(1.,1.)+31.),gf.x),gf.y);
  float a=clamp(amt,0.,1.),base=mix(K_ROCK_SZ_MIN,K_ROCK_SZ_MAX,a),dens=mix(K_ROCK_DENS_MIN,.92,a)*mix(.1,1.,smoothstep(.33,.5,grp));
  float hw=base*(.62+.55*kyotoHash(id+5.1))*step(kyotoHash(id+9.7),dens);
  float pxSafe=max(px,.05),aa=pxSafe/cell*K_KIRI_AA;
  float cov=(1.-smoothstep(hw-aa,hw+aa,max(abs(f.x),abs(f.y))))*step(.02,hw);
  float vis=smoothstep(1.3,3.2,cell/pxSafe);
  return mix(4.*base*base*dens,cov,vis);
}
float kyotoKiriGlint(vec3 nw,vec2 tilt,float cov,vec3 keyDir,vec3 viewDir,float night){
  vec3 nf=normalize(nw+vec3(tilt.x,0.,tilt.y)*K_KIRI_TILT);
  vec3 hk=normalize(keyDir+viewDir);
  float spec=pow(max(dot(nf,hk),1e-4),K_KIRI_SPEC_EXP);
  return cov*spec*K_KIRI_GLINT*mix(1.,K_KIRI_NIGHT_GLINT,night);
}`;

const TREE_MOTION_CORE_GLSL = `
uniform sampler2D uState; uniform mat3 uTilt; uniform float uOpening;
varying float vGlow; varying float vLift;
${GROUND_GLSL}
void kyotoTreeTransform(vec2 rest, float height, vec3 localN, vec2 along, vec4 owner, vec4 style,
    out vec3 outPos, out vec3 outNormal, out vec3 outTanX, out vec3 outTanZ){
  int id=int(owner.x+.5); vec4 A=texelFetch(uState,ivec2(id,0),0), B=texelFetch(uState,ivec2(id,1),0);
  float foot=owner.y; vec2 anchor=owner.zw;
  float theta=A.y*style.x, ct=cos(theta), st=sin(theta), cs=cos(A.x), sn=sin(A.x);
  vec2 r=rest-anchor, q=anchor+vec2(cs*r.x-sn*r.y,sn*r.x+cs*r.y)+B.xy;
  vec3 up=vec3(0.,ct,st), down=vec3(0.,-st,ct), right=vec3(1.,0.,0.);
  vec3 tx=right*cs+down*sn, tz=-right*sn+down*cs;
  // Lying, each point rests on the ground under it; standing, on the line the piece stands on.
  float upF=style.x>0.?smoothstep(LID_STAND_FROM,LID_STAND_TO,A.y):0.;
  float gy=mix(groundY(q),groundY(vec2(q.x,foot)),upF);
  vec3 p=vec3(q.x,gy+B.z+LID_REST_TREE,foot)+down*(q.y-foot)+up*height;
  ${lidPoseGlsl()}
  outPos=p;
  outNormal=uTilt*normalize(tx*localN.x+up*localN.y+tz*localN.z);
  outTanX=uTilt*(tx*along.x+tz*along.y);
  outTanZ=uTilt*(-tx*along.y+tz*along.x);
#ifdef KYOTO_BRUSH
  vKyotoBrushAxis=mat3(modelViewMatrix)*outTanX;
#endif
  vGlow=A.w; vLift=height;
}`;

/**
 * A relief piece (reliefs.js): a grid raised by the height in its ward's atlas, moved as a tree is. The atlas is three planes of one
 * layout, one under another (scripts/build-reliefs.py): normals and line work (.5 none, more a line drawn on, less a groove); cover of gold, silver and dark; height and cover of red.
 */
/**
 * What the pieces, the lid and the box do to light that comes from all round, worked out ahead of time (scripts/bake-light.py, docs/adr/0064). It is a
 * share and holds under any lamp: how much of an even light reaches the fixed camera, by whatever way, over what would with nothing else there.
 * A piece has that in one figure for each colour (under it in G and B, the sharp height: RELIEF_SHADE). The lid has it in two: what other things throw
 * on it, and how much of the room it sees; beside that, how much it has of the two lamps that never move, the high shoji and the candle. uLightMap: the share of the picture's width and height that the atlas's half-size plane takes (x, y; the
 * height's lies under it) and the lid's (z, w; the thrown light left, the open shares right). uLightGain: 1 with a picture there, 0 with none.
 * Under the lid's lie the two walls of the box that face the camera (BAKED_LIGHT.box): the light other things throw on them, as a share of
 * what falls on the open lid (the wall's own shader turns it into its nashiji's colours), then in `open` how much of the sky and of the high shoji each point sees.
 * Under those, in a ward that raises all it has as one scene, the lid once more, with the scene up (docs/adr/0071).
 */
export const BAKED_LIGHT_GLSL = `
uniform sampler2D uLight; uniform vec4 uLightMap; uniform float uLightGain;
const vec2 BAKED_WALL=vec2(${glslFloat(BAKED_LIGHT.box.run[1] - BAKED_LIGHT.box.run[0])},${glslFloat(BAKED_LIGHT.box.top - BAKED_LIGHT.box.foot)})*${glslFloat(BAKED_LIGHT.box.texel)};
const float BAKED_EDGE=1.; // texels a read keeps from the next plane of the picture: enough for its own size and for half of it (the box on a small screen)
vec3 kyotoBakedPiece(vec2 uv){vec3 t=texture(uLight,vec2(uv.x,uv.y*3.)*uLightMap.xy).rgb;return t*t;}
vec3 kyotoBakedLidAt(vec2 p,float from,out vec3 open){ // open: what is left here of the room, of the high shoji and of the candle
  vec2 edge=BAKED_EDGE/vec2(textureSize(uLight,0)),at=vec2(0.,from)+clamp((p/vec2(${glslFloat(PLATE.halfW)},${glslFloat(PLATE.halfH)})*.5+.5)*uLightMap.zw,edge,uLightMap.zw-edge);
  vec3 t=texture(uLight,at).rgb;open=texture(uLight,at+vec2(uLightMap.z,0.)).rgb;open*=open;return t*t;
}
vec3 kyotoBakedLid(vec2 p,out vec3 open){return kyotoBakedLidAt(p,2.*uLightMap.y,open);}
vec3 kyotoBakedLidUp(vec2 p,out vec3 open){return kyotoBakedLidAt(p,2.*uLightMap.y+uLightMap.w+2.*BAKED_WALL.y/float(textureSize(uLight,0).y),open);}
vec3 kyotoBakedWall(vec2 wall,out vec2 open){
  const vec2 SPAN=BAKED_WALL;
  vec2 size=vec2(textureSize(uLight,0)),at=clamp(vec2(wall.x-${glslFloat(BAKED_LIGHT.box.run[0])},${glslFloat(BAKED_LIGHT.box.top)}-wall.y)*${glslFloat(BAKED_LIGHT.box.texel)},vec2(BAKED_EDGE),SPAN-BAKED_EDGE)+vec2(0.,(2.*uLightMap.y+uLightMap.w)*size.y);
  vec3 t=texture(uLight,at/size).rgb;open=texture(uLight,(at+vec2(0.,SPAN.y))/size).rg;open*=open;return t*t;
}`;
const glslVec2 = v => `vec2(${v.map(glslFloat).join(',')})`;
/** What a boat leaves of the light on the water under it, of the room's (x) and of the high shoji's (y). uAfloatAt: where its shade's picture lies now, as an offset and a scale; uAfloatUp: how high it floats, 0 to 1; under 0 without a boat. */
const AFLOAT_GLSL = `
uniform sampler2D uAfloat; uniform vec4 uAfloatAt; uniform float uAfloatUp;
vec2 kyotoUnderBoat(vec2 p){
  vec4 room=texture(uAfloat,(p-uAfloatAt.xy-mix(${glslVec2(AFLOAT.low.room.by)},${glslVec2(AFLOAT.high.room.by)},uAfloatUp))*uAfloatAt.zw),shoji=texture(uAfloat,(p-uAfloatAt.xy-mix(${glslVec2(AFLOAT.low.shoji.by)},${glslVec2(AFLOAT.high.shoji.by)},uAfloatUp))*uAfloatAt.zw);
  return 1.-vec2(mix(room.r,room.g,uAfloatUp),mix(shoji.b,shoji.a,uAfloatUp));
}`;
const RELIEF_PLANE_GLSL = `
uniform sampler2D uRelief;
varying vec2 vReliefUv; varying float vReliefChannel, vReliefWake, vReliefRise, vReliefKiri, vReliefStill, vReliefHeight;
vec3 kyotoReliefPlane(vec2 at,float plane){return texture2D(uRelief,at+vec2(0.,plane/3.)).rgb;}`;
export const RELIEF_ATLAS_GLSL = `${RELIEF_PLANE_GLSL}
// Sprinkled powder (maki-bokashi): c is how thick it lies; grain by grain where a grain is wider than a pixel, smooth beyond.
const float K_RELIEF_GRAIN=1.6; // grains per plate unit
const float K_RELIEF_FULL=.86; // the share of grains that lie where the powder is thickest: the ground always glints through
// Light leaves a powder after several grains and loses some of the metal's colour on the way.
const float K_RELIEF_PALE=.25;
vec3 kyotoPowderPale(vec3 c){ return mix(c,vec3(max(c.r,max(c.g,c.b))),K_RELIEF_PALE); }
float kyotoReliefPowder(vec2 rest){
  float c=kyotoReliefPlane(vReliefUv,1.).r;
  vec3 q=fract(vec3(floor(rest*K_RELIEF_GRAIN).xyx)*.1031); q+=dot(q,q.yzx+33.33);
  float grain=smoothstep(-.12,.12,c*K_RELIEF_FULL-fract((q.x+q.y)*q.z));
  return mix(grain,c,smoothstep(.35,1.1,length(fwidth(rest))*K_RELIEF_GRAIN));
}
// A twig narrower than a pixel averages below half cover in the smaller mips, and half wood half snow gives neither its half: a cut at
// half drops them whole. So as the atlas shrinks a pixel goes to the material that has the most of it, judged by the cover of all of them
// together, and its cut comes down by K_RELIEF_THIN, which is also how much of a pixel a broad outline gains.
const float K_RELIEF_THIN=.25;
float kyotoReliefCover(){
  vec3 a=kyotoReliefPlane(vReliefUv,1.); vec2 b=kyotoReliefPlane(vReliefUv,2.).gb;
  float c=vReliefChannel<.5?a.r:vReliefChannel<1.5?a.g:vReliefChannel<2.5?a.b:vReliefChannel<3.5?b.x:b.y;
  vec2 size=vec2(textureSize(uRelief,0)),dx=dFdx(vReliefUv)*size,dy=dFdy(vReliefUv)*size; // texels to a pixel
  float owns=smoothstep(1.,3.,min(length(dx),length(dy)))*step(max(max(max(a.r,a.g),max(a.b,b.x)),b.y),c);
  float cover=mix(c,a.r+a.g+a.b+b.x+b.y,owns)*vReliefWake;
  return clamp((cover-.5+K_RELIEF_THIN*owns)/max(fwidth(c*vReliefWake),.02)+.5,0.,1.);
}`;
/**
 * Drawn water (mat.js, flows): a brushed line keeps its edge, and swells of light go down the river (to the right, a little toward the eye), broken so
 * that neighbouring lines are not lit together.
 */
export const WATER_LINE_GLSL = `uniform float uTime;
// Waves to a plate unit (radians), radians a second, and how much of a line shows between two swells.
const vec3 K_CURRENT=vec3(.045,.55,.5);
float kyotoReliefLine(){ float c=kyotoReliefPlane(vReliefUv,1.).r; return clamp((c-.5)/max(fwidth(c),.02)+.5,0.,1.); }
float kyotoCurrent(vec2 rest){
  float u=rest.x*K_CURRENT.x+rest.y*.07-uTime*K_CURRENT.y;
  return mix(K_CURRENT.z,1.,smoothstep(-.3,.9,sin(u+1.7*sin(rest.y*.11+rest.x*.013))));
}`;
/**
 * The atlas's height is smoothed for the mesh it raises (MESH_SIGMA in scripts/build-reliefs.py), so an eave is a slope there and throws no shadow on the
 * wall under it: a low sun lit a hall's front whole, brighter than its roof. The light's picture (bake-light.py) keeps the height sharp, and each pixel the
 * sun, the moon or the candle reaches reads that: first which point of the sharp form its line of sight meets, for the eye sees the dark side of a step the mesh has smoothed away, then
 * whether anything stands between that point and the light. Only that light is judged there; colour and normal stay the pixel's own.
 *   look   how far along the sight line, in plate units, toward the eye and away from it, and in how many steps
 *   reach  how far toward the light, in plate units, and steps: how many heights are read on the way
 *   edge   how far under what stands before it, in plate units, a point is wholly in the dark
 *   blur   how many mips coarser than a texel to a pixel the heights are read. At that one a roof's tiles come out as specks once the light skims them; a
 *          whole level loses the railings' shadows by a low sun. A flame is no point and skims the lid as it rises, so it takes the whole level.
 */
export const RELIEF_SHADE = {look: {toward: 2, away: 1.5, steps: 5}, reach: 6, steps: 16, edge: .12, blur: {sky: .5, flame: 1}};
const LOOK_STEP = (RELIEF_SHADE.look.toward + RELIEF_SHADE.look.away) / RELIEF_SHADE.look.steps;
export const RELIEF_SHADE_GLSL = `
#define KYOTO_RELIEF_SHADE
vec3 kyotoPlaneN; vec2 kyotoPerUnit; float kyotoPixelMip,kyotoShadeMip; // of the atlas: how far a plate unit goes, the mip whose texel is a pixel, and the one read
void kyotoShadeSetup(vec2 rest,vec3 plane){ // derivatives, so not under a branch
  vec2 rx=dFdx(rest),ry=dFdy(rest),ux=dFdx(vReliefUv),uy=dFdy(vReliefUv),size=vec2(textureSize(uLight,0))*uLightMap.xy*vec2(1.,3.);
  kyotoPlaneN=normalize(plane);
  kyotoPerUnit=vec2(ux.x*rx.x+uy.x*ry.x,ux.y*rx.y+uy.y*ry.y)/max(vec2(rx.x*rx.x+ry.x*ry.x,rx.y*rx.y+ry.y*ry.y),1e-8);
  kyotoPixelMip=max(log2(max(length(ux*size),length(uy*size))),0.);
}
// x: the sharp height, y: whether this is still the same piece (none between the atlas's tiles).
vec2 kyotoSharp(vec2 uv){ vec2 t=textureLod(uLight,vec2(uv.x,uv.y*3.+1.)*uLightMap.xy,kyotoShadeMip).gb; return vec2(t.x*vReliefRise,step(.5,t.y)); }
vec3 kyotoOnPiece(vec3 v){ return vec3(dot(v,vTreeTanX),dot(v,vTreeTanZ),dot(v,kyotoPlaneN)); }
float kyotoReliefShade(vec3 toLight,bool flame){
  kyotoShadeMip=kyotoPixelMip+(flame?${glslFloat(RELIEF_SHADE.blur.flame)}:${glslFloat(RELIEF_SHADE.blur.sky)});
  vec3 l=kyotoOnPiece(toLight),eye=kyotoOnPiece(vec3(0.,0.,1.)); float run=length(l.xy),lean=length(eye.xy);
  if(uLightGain<=0.||vReliefRise<=0.||l.z<=0.||run<.02)return 1.;
  vec2 uv=vReliefUv; float from=vReliefHeight;
  if(eye.z>.05&&lean>.02){
    vec2 way=eye.xy/lean*kyotoPerUnit; float up=eye.z/lean,hit=-${glslFloat(RELIEF_SHADE.look.away)},before=0.;
    for(int i=0;i<=${RELIEF_SHADE.look.steps};i++){
      float a=${glslFloat(RELIEF_SHADE.look.toward)}-float(i)*${glslFloat(LOOK_STEP)},over=vReliefHeight+a*up-kyotoSharp(vReliefUv+way*a).x;
      if(over<=0.){ hit=i==0?a:a-over/(before-over)*${glslFloat(LOOK_STEP)}; break; }
      before=over;
    }
    uv+=way*hit; from=min(kyotoSharp(uv).x,vReliefHeight+hit*up);
  }
  vec2 way=l.xy/run*kyotoPerUnit; float climb=l.z/run,clear=0.;
  for(int i=1;i<=${RELIEF_SHADE.steps};i++){
    float s=float(i)*${glslFloat(RELIEF_SHADE.reach / RELIEF_SHADE.steps)}; vec2 there=kyotoSharp(uv+way*s);
    if(there.y<.5)break;
    clear=min(clear,from+s*climb-there.x);
    if(clear<=-${glslFloat(RELIEF_SHADE.edge)})return 0.;
  }
  return 1.+clear/${glslFloat(RELIEF_SHADE.edge)};
}`;
/**
 * How a raised piece is built up, in the order the work is done (Japanese urushi glossary, III 2-5, 14, 18, 19; docs/adr/0045).
 *   takamaki-e   raised, smoothed, coated, sprinkled close (coarse powder, then finer powder in its gaps), fixed, then the powder is ground with
 *                charcoal and polished. No lacquer is laid over it: its face is satin metal. The charcoal does not reach a hollow, so the grains
 *                there stay round and dull, in the brown of the lacquer that fixed them. Lines are drawn on last (tsukegaki): thin, raised, bright.
 *                A dark line is a gap where no powder was laid (kakiwari) and shows the lacquer below.
 *   shishiai     one side slopes away into the ground and both are coated and ground out together (togidashi), so the film stays on where it is low.
 * A material's `stack` (mat.js): grain, a grain's width in plate units; cover, the share the coarse grains hide; fill, how far finer gold fills the
 * gaps between them (1 tsumemaki, 0 bare lacquer); film, how far the piece is shishiai (0 takamaki-e); polish, how far its face is a mirror
 * of metal once ground (1), or stays satin or white (less); bare, how far its dark lines show the
 * lacquer (white things, sand and snow, stay pale). Here, what follows from the form:
 *   level, wide  mips of the atlas read as the height round a point, near and far (3 is 8 texels, 2.3 plate units)
 *   edge, wideEdge  the difference from it, in plate units, at which a point is a ridge or a hollow
 *   fix, pool    the lacquer that fixes the powder, and what a hollow of a shishiai piece holds (thickness, COAT's 1)
 *   burnish, dull  roughness of the polished face and of a hollow's; shut: the share of the room's light a hollow loses
 *   thin, bare   how many more gaps a hollow has, and the share of them polishing closes on a ridge; dome: how round an unpolished grain is
 *   mottle       how unevenly the powder was sprinkled
 */
/**
 * Cut foil (kirikane, kirigin) on rocks and trunks: squares in ordered rows, a few rows to a group, on the parts that stand proud, with open
 * powder between the groups (makie-painting techniques §4.5). A piece's `kiri` (reliefs/<ward>.json) is the share of its ground that has a group.
 *   group, pitch  plate units from group to group and from square to square; size: a square's half width, least and most
 *   proud         how far above its surroundings, in plate units, a square's own place must stand; silver: the share of groups cut from silver
 *   rim           the lacquer seen round a square, in plate units; tilt: how unevenly the squares lie
 */
export const KIRI = {group: 13, pitch: 2.5, size: [.78, 1.02], proud: .22, silver: .4, rim: .22, tilt: .3};
const STACK_LEVEL = 3.2;
export const STACK = {level: STACK_LEVEL, wide: 5.2, wideEdge: 1.6, edge: .5, fix: .5, pool: 1.5, burnish: .3, dull: .62, shut: .5, thin: 1.4, bare: .85, dome: .45, mottle: .8};
export const RELIEF_STACK_GLSL = `
const vec3 K_BODY=vec3(.045,.022,.012); // the lacquer a piece is raised in, seen where no powder lies
uniform vec4 uStack; // grain, cover, fill, film
uniform vec2 uStackFinish; // bare, polish
float kyotoReliefLevel(vec2 uv,float mip){ // the height round this point, smoothed; the lid beside the piece counts as height 0, so an outline is a ridge
  vec2 e=exp2(mip-.6)/vec2(textureSize(uRelief,0)); float sum=0.;
  for(int i=0;i<4;i++) sum+=textureLod(uRelief,uv+e*vec2(i<2?-1.:1.,i%2==0?-1.:1.)+vec2(0.,2./3.),mip).r;
  return sum*.25;
}
// x: how far this point is a ridge, y: how deep in a hollow, z: the film over it.
vec3 kyotoStack(float groove){
  float h=kyotoReliefPlane(vReliefUv,2.).r;
  float over=(h-kyotoReliefLevel(vReliefUv,${glslFloat(STACK.level)}))*vReliefRise,wide=(h-kyotoReliefLevel(vReliefUv,${glslFloat(STACK.wide)}))*vReliefRise;
  float ridge=smoothstep(.06,${glslFloat(STACK.edge)},over)*(1.-groove);
  float hollow=clamp(max(-over/${glslFloat(STACK.edge)},-wide/${glslFloat(STACK.wideEdge)}),0.,1.);
  return vec3(ridge,hollow,${glslFloat(STACK.fix)}*(1.-ridge)+(${glslFloat(STACK.fix)}+${glslFloat(STACK.pool)}*uStack.w)*hollow);
}
// x: a line drawn on, y: a line left bare. Crisp where a texel is a pixel or more; as the atlas shrinks a cut would break a thin line into dots, so there it fades.
vec2 kyotoStackLines(float line,float groove){
  vec2 size=vec2(textureSize(uRelief,0)); float shrink=smoothstep(1.2,3.,max(length(dFdx(vReliefUv)*size),length(dFdy(vReliefUv)*size)));
  float drawn=mix(smoothstep(.06,.42,line),min(line*1.4,1.),shrink);
  return vec2(drawn,mix(smoothstep(.16,.55,groove),groove*.9,shrink)*(1.-drawn)*uStackFinish.x);
}
// Round powder: xy the slope of the grain at this point, z whether there is one, w its own tone.
vec4 kyotoGrains(vec2 p,float cover){
  // The four cells round the point are enough: a grain in any other is .65 of a cell away or more, past its own edge (.66). Fewer turns, quicker compile.
  vec2 g=p/uStack.x-.5,id=floor(g),f=g-id+.5,best=vec2(0.),own=vec2(0.); float near=9.;
  for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1),float(i>>1)),h=kyotoHash2(id+o),r=o+.15+.7*h-f; float d=dot(r,r); if(d<near){near=d;best=r;own=kyotoHash2(id+o+7.7);} }
  float d=sqrt(near),shut=smoothstep(.9,1.,cover); // powder laid close enough has no gaps, and is ground flat
  return vec4(-best*2.*(1.-shut),mix(step(own.x,cover)*(1.-smoothstep(.5,.66,d)),1.,shut),mix(own.y,.5,shut));
}
// x: a square covers this point, y: the lacquer round it, z: 1 silver 0 gold, w: its own shade; tilt: how it lies.
vec4 kyotoFoil(vec2 p,out vec2 tilt){
  vec2 px=dFdx(p),py=dFdy(p),ux=dFdx(vReliefUv),uy=dFdy(vReliefUv);
  vec2 toUv=vec2(length(vec2(ux.x,uy.x)),length(vec2(ux.y,uy.y)))/max(vec2(length(vec2(px.x,py.x)),length(vec2(px.y,py.y))),1e-5);
  tilt=vec2(0.); vec4 hit=vec4(0.); vec2 at=p;
  if(vReliefKiri<=0.||vReliefChannel<.5)return hit; // foliage and other gold carry none
  vec2 g=floor(p/${glslFloat(KIRI.group)}-.5); float aa=max(uPx,.05)*.6; // four cells: a group in any other has its middle .7 of a cell away or more, past its reach
  for(int i=0;i<4;i++){
    vec2 id=g+vec2(float(i&1),float(i>>1)); if(kyotoHash(id+4.7)>vReliefKiri)continue;
    vec2 c=(id+.2+.6*kyotoHash2(id))*${glslFloat(KIRI.group)}; float a=(kyotoHash(id+2.2)-.5)*1.1; mat2 turn=mat2(cos(a),-sin(a),sin(a),cos(a));
    vec2 n=vec2(2.+floor(kyotoHash(id+9.1)*2.99),2.+floor(kyotoHash(id+5.3)*1.99)),s=turn*(p-c)/${glslFloat(KIRI.pitch)}+n*.5,k=floor(s);
    if(k.x<0.||k.y<0.||k.x>=n.x||k.y>=n.y)continue;
    vec2 own=kyotoHash2(id*7.+k+3.1),f=abs((s-k-.5)*${glslFloat(KIRI.pitch)}); float d=max(f.x,f.y)-mix(${glslFloat(KIRI.size[0])},${glslFloat(KIRI.size[1])},own.x);
    float on=1.-smoothstep(-aa,aa,d),rim=(1.-smoothstep(-aa,aa,d-${glslFloat(KIRI.rim)}))-on;
    if(on+rim>hit.x+hit.y){hit=vec4(on,rim,step(kyotoHash(id+6.6),${glslFloat(KIRI.silver)}),own.y);tilt=(own-.5)*${glslFloat(KIRI.tilt)};at=c+((k+.5-n*.5)*${glslFloat(KIRI.pitch)})*turn;}
  }
  if(hit.x+hit.y<=0.)return hit;
  // The square is laid whole or not at all, judged at its own middle.
  vec2 uv=vReliefUv+(at-p)*toUv; float h=textureLod(uRelief,uv+vec2(0.,2./3.),1.).r; vec3 cover=textureLod(uRelief,uv+vec2(0.,1./3.),1.).rgb;
  float proud=(h-kyotoReliefLevel(uv,${glslFloat(STACK_LEVEL)}))*vReliefRise,body=vReliefChannel<1.5?cover.g:cover.b;
  hit.xy*=step(${glslFloat(KIRI.proud)},proud)*step(.7,body);
  return hit;
}
float kyotoMottle(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(kyotoHash(i),kyotoHash(i+vec2(1.,0.)),f.x),mix(kyotoHash(i+vec2(0.,1.)),kyotoHash(i+1.),f.x),f.y)-.5;}
// The share of the body the coarse grains hide: less in a hollow, nearly all on a polished ridge, and a little uneven everywhere.
float kyotoStackCover(vec3 lay,vec2 p){
  float gaps=(1.-uStack.y)*(1.+${glslFloat(STACK.thin)}*lay.y)*(1.-${glslFloat(STACK.bare)}*lay.x);
  return 1.-min(gaps*(1.+${glslFloat(STACK.mottle)}*(kyotoMottle(p*.45)+kyotoMottle(p*.19+7.))),.75);
}`;
/**
 * What the years and the polishing cloth leave on a silver piece: a film of sulphide that stays in the hollows and in patches, and is rubbed thin on
 * what stands proud and along the strokes of the cloth. Old silver is satin and uneven; one even polish reads as plastic.
 *   patch    cells per plate unit of the film's patches, wide and small; stroke, hair: a stroke's and a scratch's cells along and across the cloth's way
 *   film     what the film leaves of the silver's light where it is thickest (it stays pale: makie-painting R8)
 *   rough    roughness where the silver is rubbed bare and where the film lies; cut: how steep a scratch is
 */
export const SILVER_WEAR = {patch: [.06, .19], stroke: [.07, .62], hair: [.16, 2.1], film: [.36, .325, .275], rough: [.4, .7], cut: .3};
export const SILVER_WEAR_GLSL = `
const mat2 K_CLOTH=mat2(.906,.423,-.423,.906); const float K_SILVER_CUT=${glslFloat(SILVER_WEAR.cut)};
const vec3 K_SILVER_FILM=${glslVec3(SILVER_WEAR.film)}; const vec2 K_SILVER_ROUGH=vec2(${SILVER_WEAR.rough.map(glslFloat).join(',')});
// x: the film (0..1), y: the slope across the scratches
vec2 kyotoSilverWear(vec3 lay,vec2 p){
  vec2 q=K_CLOTH*p; float seen=smoothstep(1.4,.5,uPx*${glslFloat(SILVER_WEAR.hair[1])});
  float cloud=kyotoMottle(p*${glslFloat(SILVER_WEAR.patch[0])}+3.)+.6*kyotoMottle(p*${glslFloat(SILVER_WEAR.patch[1])}+11.),stroke=kyotoMottle(q*vec2(${glslFloat(SILVER_WEAR.stroke[0])},${glslFloat(SILVER_WEAR.stroke[1])})+5.);
  float hair=kyotoMottle(q*vec2(${glslFloat(SILVER_WEAR.hair[0])},${glslFloat(SILVER_WEAR.hair[1])})+17.)*seen;
  return vec2(clamp(.56+1.7*cloud+1.1*stroke+.7*hair+.6*lay.y-.55*lay.x,0.,1.)*uAge,(stroke*.5+hair)*uAge);
}`;
/** plate units over its foot in which a standing piece, as a caster (KYOTO_CASTS), comes forward from its back to its face. The sheet is all there is of a piece: with its face out at the foot, light from behind comes in under it, and the shadow of what is as thin as the bridge's piers begins some 3 units off. Two cells of its grid, or the taper falls between vertices. */
const CAST_FOOT = 2 * CELL;
export const RELIEF_MOTION_GLSL = `
attribute vec4 aOwner; attribute vec4 aStyle;
${RELIEF_PLANE_GLSL}
${TREE_MOTION_CORE_GLSL}
void kyotoRelief(vec3 aPos, vec3 aForm, vec2 aUv, out vec3 outPos, out vec3 outNormal, out vec3 outTanX, out vec3 outTanZ){
  // aForm = (rise, lift, sinks): a bird is at one perch at a time and sinks into the lacquer at the other.
  vReliefWake=aForm.z>.5?smoothstep(.04,.22,texelFetch(uState,ivec2(int(aOwner.x+.5),0),0).z):1.;
  vReliefHeight=kyotoReliefPlane(aUv,2.).r*aForm.x;
  float height=(vReliefHeight+aForm.y)*vReliefWake;
#ifdef KYOTO_CASTS
  if(aStyle.x>0.)height*=mix(1.,clamp((aOwner.y-aPos.z)/${glslFloat(CAST_FOOT)},0.,1.),smoothstep(LID_STAND_FROM,LID_STAND_TO,texelFetch(uState,ivec2(int(aOwner.x+.5),0),0).y));
#endif
  kyotoTreeTransform(aPos.xz, height, vec3(0.,1.,0.), vec2(1.,0.), aOwner, aStyle, outPos, outNormal, outTanX, outTanZ);
  vReliefUv=aUv; vReliefChannel=aStyle.z; vReliefRise=aForm.x; vReliefKiri=aStyle.w;
  vReliefStill=1.-smoothstep(.02,.5,texelFetch(uState,ivec2(int(aOwner.x+.5),0),0).y); // the baked light is that of a piece lying down
}`;

/** The box and its lid: only the lid (part 0) opens, everything leans with the hand. */
export const BOX_MOTION_GLSL = `
uniform mat3 uTilt; uniform float uOpening; uniform int uRolls;
attribute float aPart;
varying float vGlow;
${LID_GLSL}
void kyotoBox(vec3 aPos, vec3 aNormal, out vec3 outPos, out vec3 outNormal){
  // The reader draws the middle roll while it is out, and its picture is cut from a frame that has none of the others before it (ROLLS_SHOWN).
  // What a frame leaves out is collapsed here, for the colour and the shadow alike.
  vec3 p=(uRolls==${ROLLS_SHOWN.taken}&&aPart==${glslFloat(PART.middleRoll)})||(uRolls==${ROLLS_SHOWN.alone}&&aPart==${glslFloat(PART.otherRolls)})?vec3(0.):aPos;
  ${lidPoseGlsl('if(aPart<.5)')}
  outPos=p; outNormal=uTilt*aNormal; vGlow=0.;
}`;

/** Lid top vertex deformation: shares groundY with RELIEF_MOTION_GLSL and passes plate coordinates to the fragment shader. */
export const BOX_GROUND_GLSL = `
uniform sampler2D uState; uniform mat3 uTilt; uniform float uOpening;
attribute float aPart;
varying float vGlow;
varying vec2 vKyotoPlate;
varying vec3 vKyotoWorld, vKyotoTanX, vKyotoTanZ;
${GROUND_GLSL}
void kyotoGround(vec3 aPos, vec3 aNormal, out vec3 outPos, out vec3 outNormal){
  vec3 p=vec3(aPos.x,groundY(aPos.xz),aPos.z);
  ${lidPoseGlsl('if(aPart<.5)')}
  outPos=p; outNormal=uTilt*aNormal; vGlow=0.;
  vKyotoPlate=aPos.xz; vKyotoWorld=p;
  vKyotoTanX=uTilt*vec3(1.,0.,0.); vKyotoTanZ=uTilt*vec3(0.,0.,1.);
}`;

/** Lid top shadow-depth vertex deformation so building shadows meet hills at their raised height. */
export const BOX_GROUND_DEPTH_GLSL = `
uniform sampler2D uState; uniform mat3 uTilt; uniform float uOpening;
attribute float aPart;
${GROUND_GLSL}
void kyotoGround(vec3 aPos, vec3 aNormal, out vec3 outPos, out vec3 outNormal){
  vec3 p=vec3(aPos.x,groundY(aPos.xz),aPos.z);
  ${lidPoseGlsl('if(aPart<.5)')}
  outPos=p; outNormal=uTilt*aNormal;
}`;

/**
 * The powder-density field (docs/archive/2026-12-21-MAKIE_GROUND_PLAN.md D3): the ground's nashiji is denser near mist, banks, rocks,
 * buildings and water and thinner in the open, and the two meet without an edge.
 *   width     texels across the baked field (plate is 720 wide); small is enough, it is smooth
 *   falloff   plate units from a heavy part at which the extra density has faded out
 *   more      how much denser than the base right on a part (fraction of the base density)
 *   less      how much thinner than the base in the open, far from everything
 *   refShift  the reference sits this far below the mean: the powder loses more brightness when thinned than it gains
 *             when thickened (the biggest layer is already full), so a ward's mean is kept up by this
 * The base density is unchanged where the field equals the ward's own mean (uDensMean, measured when it is baked), so
 * a ward with a lot of open ground is not dimmed overall and a crowded one is not brightened. Dev only: ?dens=off skips the bake, ?dens=view paints the field itself, ?dens=mask paints plain ground magenta.
 */
/** The contact field (bake.js bakeContactField): texels across the lid, and how far from a foot it reaches, in plate units. */
export const CONTACT = {width: 512, falloff: 18};
export const DENSITY = {width: 256, falloff: 80, more: .65, less: .22, refShift: .06};

/**
 * The shared coat (docs/plans/2026-11-16-coat.md): one tinted clear lacquer over every surface but the paper. It is Beer-Lambert
 * absorption in the film, applied to what lies under the coat and never to the coat's own mirror. Light goes in and comes out, so
 * the film is crossed twice, once along the key light and once along the view, each bent by the lacquer's index (K_COAT_N).
 * COAT.color is the colour the film leaves a ray that crosses it twice at right angles through thickness 1 (OpenPBR's coat_color), so
 * the absorption is -ln(C) per unit thickness. The thickness follows the form (kyotoCoatPart, mThick on the ground): thick in
 * hollows, at the foot of things and under eaves, thin on crowns and raised faces, and never nothing, as the old lacquer on
 * a raised part is still coated. uCoatK is ?coat times the box's age; with it at 0 nothing here runs.
 */
/**
 * Round two (docs/plans/2026-11-16-coat.md §7): what the coat does depends on whether a thing lies under the lacquer or on it.
 *   sunk   (nashiji chips, silver hirame, the box's walls and inside)  film all over, the same amber everywhere (COAT.sunk).
 *   edge   (togidashi: flat inlays, hills, banks, sandbars, mist, water)  the face is ground flush and bare: no colour. The edge
 *          is wrapped by lacquer: only a ring just inside the outline takes COAT.edge, strongest at the outline, none a little in.
 *   top    (takamaki-e roofs, rocks, trees, foxes, birds, frames, cut gold, the lid's gold rim)  a thin, cooler film (COAT.top); a hard step.
 *   faint  (aogai, coral)  inlaid, barely stained.
 * Colours are what the film leaves a ray crossing it twice at right angles through thickness 1 (OpenPBR coat_color); the absorption is
 * -ln(C) per unit thickness, along the key and the view, each bent by the index. gain keeps the luminance of the class where it applies.
 */
export const COAT = {sunk: [.955, .76, .44], edge: [.50, .28, .10], top: [.985, .93, .80], faint: [.995, .975, .93], sunkGain: 1.2, topGain: 1.03, index: 1.5, shine: .32, shineRough: .1,
  edgeWidth: [.6, .5],
  edgeNoise: {base: .75, amplitude: .5, frequency: .9, phase: 3},
};

/** Inline the same uneven coat edge on the ground and mist, preserving each shader's expression tree. */
function coatEdgeWidthGlsl(uv) {
  const [width, agedWidth] = COAT.edgeWidth.map(glslFloat);
  const {base, amplitude, frequency, phase} = COAT.edgeNoise;
  return `(${width}+${agedWidth}*uAge)*(${glslFloat(base)}+${glslFloat(amplitude)}*mVnoise(${uv}*${glslFloat(frequency)}+${glslFloat(phase)}))`;
}
export const COAT_GLSL = `
#ifndef KYOTO_COAT_DEFS
#define KYOTO_COAT_DEFS
uniform float uCoatK; uniform vec3 uCoatUp, uCoatV, uCoatL;
const vec3 K_COAT_AS=-log(${glslVec3(COAT.sunk)}), K_COAT_AE=-log(${glslVec3(COAT.edge)}), K_COAT_AT=-log(${glslVec3(COAT.top)}), K_COAT_AF=-log(${glslVec3(COAT.faint)});
const float K_COAT_RN2=1./(${glslFloat(COAT.index * COAT.index)}), K_COAT_GS=${glslFloat(COAT.sunkGain)}, K_COAT_GT=${glslFloat(COAT.topGain)};
vec3 kyotoCoatT(vec3 A,float thick,float cv,float cl){
  float tv=sqrt(1.-(1.-cv*cv)*K_COAT_RN2),tl=sqrt(1.-(1.-cl*cl)*K_COAT_RN2);
  return exp(-A*thick*.5*(1./tv+1./tl)*uCoatK);
}
// cls: 0 sunk, 1 top, 2 faint. The thickness follows the form: thick at the foot and on faces turned from the sky, thin high up and on crowns.
vec3 kyotoCoatPart(vec3 nW,float lift,int cls){
  float up=clamp(dot(nW,uCoatUp),0.,1.);
  float th=mix(1.5,.7,smoothstep(0.,16.,lift))*(.75+.5*(1.-up));
  vec3 A=cls==0?K_COAT_AS:cls==1?K_COAT_AT:K_COAT_AF;
  float g=cls==0?K_COAT_GS:cls==1?K_COAT_GT:1.;
  return kyotoCoatT(A,th,clamp(dot(nW,uCoatV),0.,1.),clamp(dot(nW,uCoatL),0.,1.))*pow(g,min(uCoatK/.85,1.));
}
#endif`;
const MAKIE_COMMON_GLSL = `
#ifdef KYOTO_COAT_ON
${COAT_GLSL}
#endif
uniform vec3 uView, uKey, uKeyC, uLamp; uniform float uRoomLit; // uRoomLit: by night, how much of the room's light there is (ROOM.candle.moon until the candle burns)
uniform vec4 uKeyAt; // the light that shapes things: toward the window (w 0), or where the candle is (w 1); uKeyC: its colour at the middle of the lid. uKey: always toward the window
uniform float uTime, uNight, uPresence, uPx, uOpening, uAge;
${ROOM_GLSL}
uniform vec3 uTrails[${FEEL.trailMaxPoints}];
uniform sampler2D uSoft0, uIdent0;
${LID_GLSL}
const vec3 M_GOLD=vec3(1.,.70,.26), M_PALE=vec3(.98,.84,.48), M_SILVER=vec3(.84,.85,.83), M_LACQ=vec3(.020,.015,.013), M_AMBER=vec3(1.,.86,.58), M_OXID=${glslCompactVec3(AGE_COLORS.silver.oxid)};
const float M_AMB=.17, M_KEY=.44, M_POOL=1.75;
// The lacquer's window (ThreeRT reference, docs/agent-runs/2026-11-14-threert-reference.md L3), in two layers: the
// coat mirrors a narrow warm-white band (M_BAND_*), and the powder under it a broad gold sheen that brightens the
// body without whitening it (M_SHEEN_*). SWEEP: how fast the place follows the lean; FALL: how fast it fades across
// the lid; WIDTH: the gaussian's tightness (larger is narrower); GAIN: how bright, by day (a night keeps .45 of it).
// Age (uAge, 0 as new to 1): the amber lacquer has browned (M_FLAKE_AGED tints the chips, and the lacquer between them
// is less amber), and its surface has hazed, laying a very thin grey veil (M_AGE_VEIL) while the
// mirror in the coat, the sheen in the powder and the lamp's pool all weaken (M_AGE_GLOSS, _SHEEN, _POOL at age 1).
// The ground is dark because of the lacquer between its chips (mNashiji), never because the whole thing is multiplied down: the
// tiers are M_DEPTH_A/B/C (three depths of chip) and M_FILL (the gold under the lacquer where powder lies close); a night keeps M_FLAKE_NIGHT of them.
// Raised gold keeps its value but loses saturation (M_AGE_PALE): the picture ends up paler than its ground.
const vec3 M_AGE_VEIL=vec3(.0035,.003,.002);
const float M_DEPTH_A=.078, M_DEPTH_B=.19, M_DEPTH_C=.53, M_FILL=.8, M_FLAKE_NIGHT=.78;
// Intact lacquer: age reveals the buried gold and softens the reflection.
// A close scatter near the motifs still leaves dark amber between chips.
const float M_AGE_BOKASHI=1.45;
const float M_AGE_HAZE=.65, M_AGE_MURA=.15;
const vec3 M_CORAL=vec3(.60,.115,.06);
const vec3 M_TARNISH=${glslCompactVec3(AGE_COLORS.silver.tarnish)};
const float M_AGE_GLOSS=.35, M_AGE_SHEEN=.25, M_AGE_POOL=.28, M_AGE_PALE=.42;
const float M_BAND_SWEEP=6.5, M_BAND_FALL=1., M_BAND_WIDTH=2.2, M_BAND_GAIN=.14, M_SHEEN_WIDTH=.35, M_SHEEN_GAIN=.55;
const mat2 M_R1=mat2(.940,.342,-.342,.940), M_R2=mat2(.766,-.643,.643,.766), M_R3=mat2(.5,.866,-.866,.5);
vec2 mPuv(vec2 q){return (clamp(q,-LID_PICTURE,LID_PICTURE)+LID_PICTURE)/(2.*LID_PICTURE);}
ivec2 mIdent0(vec2 p){
  ivec2 sz=textureSize(uIdent0,0);
  return ivec2(texelFetch(uIdent0,clamp(ivec2((p+LID_PICTURE)/(2.*LID_PICTURE)*vec2(sz)),ivec2(0),sz-1),0).rg*255.+.5);
}
float mHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 mHash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float mVnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mHash(i),mHash(i+vec2(1.,0.)),f.x),mix(mHash(i+vec2(0.,1.)),mHash(i+1.),f.x),f.y);}
vec3 mN, mKey, mHk, mHp, mKeyC, mWinC, mPoolC, mAmbC, mWP; float mThick=1., mKS=1., mKE=0., mKT=0., mAtt, mDk, mDp, mFaceK, mFaceP, mWake=0., mSh=1., mOcc=1., mBand=0., mSheen=0.;
vec3 mThrown=vec3(0.); // light other things throw on this point, as a share of what falls on the open lid
float mPool(){return M_POOL*mix(1.,M_AGE_POOL,uAge);}
// The light on a surface that takes k of the key and p of the lamp (1, 1 is the lid itself).
vec3 mLightOf(float k,float p){return M_AMB*mAmbC*mOcc+mThrown*(M_AMB*mAmbC+M_KEY*mKey.y*mKeyC)+(M_KEY*mDk*k*mKeyC+mPool()*mAtt*mDp*p*mPoolC)*mSh;}
vec3 mLight(){return mLightOf(1.,1.);}
vec3 mSpec(float e){return (M_KEY*pow(max(dot(mN,mHk),0.),e)*mKeyC+mPool()*mAtt*pow(max(dot(mN,mHp),0.),e)*mPoolC)*mSh;}
vec3 mAgedSilver(vec3 f0,vec2 p,float k){return f0*mix(vec3(1.),M_TARNISH,clamp(uAge*k*(.86+.26*smoothstep(.25,.8,mVnoise(p*.05+17.))),0.,1.));}
vec3 mRoom(float rough){
  vec3 r=reflect(-uView,mN);
  ${LID_ROOM.terms}
  return (${LID_ROOM.sky}+${LID_ROOM.window})*mix(1.,mOcc,.7);
}
// The light that shapes things, as it comes to this pixel. A shader calls it once, first: the compiler spells out every mSetLight below in full.
void mSetKey(vec3 worldPos){
  vec3 toKey=uKeyAt.xyz-worldPos*uKeyAt.w;float k2=dot(toKey,toKey);
  mKey=toKey*inversesqrt(k2);mKeyC=uKeyC*mix(1.,dot(uKeyAt.xyz,uKeyAt.xyz)/k2,uKeyAt.w);
}
void mSetLight(vec3 n,vec3 worldPos){
  mN=n;mWP=worldPos;
  mWinC=mix(ROOM_KEY_DAY,ROOM_KEY_NIGHT*uRoomLit,uNight);
  mPoolC=mix(vec3(1.,.93,.80),vec3(1.,.80,.52),uNight);
  mAmbC=mix(ROOM_AMB_DAY,ROOM_AMB_NIGHT*uRoomLit,uNight);
  vec3 toLamp=uLamp-worldPos;float d2=dot(toLamp,toLamp);vec3 lp=toLamp*inversesqrt(max(d2,1.));
  mAtt=(uPresence/(1.+d2/ROOM_LAMP_SPREAD))+mWake*.55;
  mDk=max(dot(n,mKey),0.);mDp=max(dot(n,lp),0.);
  mHk=normalize(mKey+uView);mHp=normalize(lp+uView);
  // Polished lacquer mirrors a soft window: a broad diagonal band whose place follows the reflected ray, so it
  // sweeps across the lid as the box leans toward the hand (the 移光), and rests off-centre when the box is still.
  vec3 r=reflect(-uView,n);
  float s=dot(r.xz-vec2(-.35,-.74),vec2(.62,-.78))*M_BAND_SWEEP+dot(worldPos.xz,vec2(.0021,.0013))*M_BAND_FALL-.35;
  float dim=mix(1.,.45,uNight);
  mBand=exp(-s*s*M_BAND_WIDTH)*mSh*dim;
  mSheen=exp(-s*s*M_SHEEN_WIDTH)*mix(.6,1.,mSh)*dim;
}
float mFlake(vec2 p,float cell,float size,float dens,float sq,float spread,out vec3 glint){
  float vis=smoothstep(1.3,3.2,cell/max(uPx,.05));
  dens=min(dens,1.);
  float avg=dens*mix(1.95,3.57,sq)*size*size;
  vec3 broad=(M_KEY*pow(max(dot(mN,mHk),0.),12.)*mKeyC+M_POOL*mAtt*pow(max(dot(mN,mHp),0.),12.)*mPoolC)*mSh;
  vec2 g=p/cell,id=floor(g),r=mHash2(id);
  float present=step(mHash(id+7.31),dens);
  float sz=size*mix(1.,.55+.45*mHash(id+11.3),1.-sq*.6);
  vec2 d=fract(g)-(.5+(r-.5)*(1.-2.*sz));
  float a=(mHash(id+3.17)-.5)*mix(6.283,.5,sq),ca=cos(a),sa=sin(a);d=vec2(ca*d.x-sa*d.y,sa*d.x+ca*d.y);
  float ang=atan(d.y,d.x);
  float round_=length(d)*(1.+.26*sin(ang*3.+r.x*6.3)+.16*sin(ang*4.+r.y*9.)+.08*sin(ang*7.+r.x*4.));
  float dist=mix(round_,max(abs(d.x),abs(d.y)*mix(.8,1.25,r.x)),sq),aa=max(uPx,.05)/cell*.75;
  float cov=present*(1.-smoothstep(sz-aa,sz+aa,dist));
  vec3 nf=normalize(mN+vec3(r.x-.5,0.,r.y-.5)*spread);
  vec3 gl=(M_KEY*.45*pow(max(dot(nf,mHk),0.),70.)*mKeyC+M_POOL*mAtt*pow(max(dot(nf,mHp),0.),70.)*mPoolC)*mSh;
  glint=mix(avg*broad*.55,cov*gl*2.6,vis);
  return mix(avg,cov,vis);
}
// Gyobu nashiji (刑部梨子地): large, irregular flakes of gold sunk in the lacquer, flat, each its own shape and way round.
// They are the inset cells of a jittered Voronoi mosaic, so none touches or covers another and there is no lattice;
// dP and dC (how dense the flakes are here, and at the flake's own centre) thin them smoothly: the flake shrinks, then
// the ones that are left out vanish. Size runs about 2.5 to 5 plate units.
const float M_GY_CELL=5.5;
float mVd=0.; // distance (in cells) from the last mVoro point to its seed
float mVoro(vec2 q,out vec2 id,out vec2 cen){
  vec2 g=floor(q),f=fract(q),mr=vec2(0.),mg=vec2(0.);float md=9.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 o=vec2(float(i),float(j)),r=o+mHash2(g+o)*.86+.07-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=o;}}
  float bd=9.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 o=mg+vec2(float(i),float(j)),r=o+mHash2(g+o)*.86+.07-f,dv=r-mr;float l=dot(dv,dv);if(l>1e-5)bd=min(bd,dot(.5*(mr+r),dv)*inversesqrt(l));}
  id=g+mg;cen=id+mHash2(id)*.86+.07;mVd=sqrt(md);return bd;
}
float mGyobuCov(vec2 p,float bd,vec2 id,float dP,float dC){
  float gap=.08+(1.-clamp(dP,0.,1.))*.34+.16*mHash(id+6.1),aa=max(uPx,.05)*.75/M_GY_CELL;
  // Corners are rounded off (the far reaches of a cell lose ground first) and the edge is roughened.
  float wob=(mVnoise(p*.9+id*3.1)-.5)*.22+(mVnoise(p*2.3+id)-.5)*.08-.2*mVd;
  return step(mHash(id+2.9),clamp(dC*.96,0.,1.))*smoothstep(gap-aa,gap+aa,bd+wob);
}
// Kirikane as an accent (the Hatsune hills carry it only along their lit ridges and edges): small squares laid in short
// rows, three to nine to a group, along the edge, with open ground between the groups. e (0..1) is how much of an edge
// this is; the squares shrink to nothing as it falls. tdir runs along the edge. A group is a row of slots, one square to
// a slot, so each pixel only has to ask which slot of each nearby group it is in.
float mKiriCluster(vec2 p,vec2 tdir,float e,out vec3 glint){
  const float CL=21.,PITCH=2.9;
  vec2 g=floor(p/CL),nrm=vec2(-tdir.y,tdir.x);
  float cov=0.,aa=max(uPx,.05)*.75;glint=vec3(0.);
  if(e<.02)return 0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 id=g+vec2(float(i),float(j));
    if(mHash(id+4.7)>.55)continue;
    vec2 c=(id+.2+.6*mHash2(id))*CL,d=p-c;
    float n=3.+floor(mHash(id+9.1)*7.),s=dot(d,tdir)/PITCH+n*.5,k=floor(s);
    if(k<0.||k>=n)continue;
    vec2 hk=mHash2(id*7.+k+3.1);
    float u0=(s-k-.5)*PITCH,v0=dot(d,nrm)-(hk.y-.5)*.7-(k-n*.5)*(mHash(id+1.3)-.5)*.3;
    float ca=cos((hk.x-.5)*.5),sa=sin((hk.x-.5)*.5);
    vec2 q=vec2(ca*u0-sa*v0,sa*u0+ca*v0);
    float sz=mix(.8,1.2,hk.x)*smoothstep(.2,.65,e);
    float cv=(1.-smoothstep(sz-aa,sz+aa,max(abs(q.x),abs(q.y))))*step(.02,sz);
    if(cv>cov){
      cov=cv;
      vec3 nf=normalize(mN+vec3(hk.x-.5,0.,hk.y-.5)*.5);
      glint=(M_KEY*.5*pow(max(dot(nf,mHk),0.),60.)*mKeyC+M_POOL*mAtt*pow(max(dot(nf,mHp),0.),60.)*mPoolC)*mSh*2.4;
    }
  }
  glint*=cov;return cov;
}
// How far a point is from the inside of a shape's edge, 0 well inside and 1 at the outline: six taps on a ring of radius r around it, each
// counting if the field there is below lo..hi (outside). Togidashi: the lacquer wraps the edge, so the colour is put on this ring and nowhere else.
#ifdef KYOTO_COAT_ON
float mEdgeOut(sampler2D tex,int ch,vec2 p,float r,float lo,float hi){
  float o=0.;
  for(int i=0;i<6;i++){
    float a=float(i)*1.0472+1.3;vec2 d=vec2(cos(a),sin(a));
    vec4 t=texture(tex,mPuv(p+d*r)),u=texture(tex,mPuv(p+vec2(-d.y,d.x)*r*.5));
    o+=2.-smoothstep(lo,hi,ch==0?t.g:ch==1?t.r:t.a)-smoothstep(lo,hi,ch==0?u.g:ch==1?u.r:u.a);
  }
  return o*.08333;
}
#endif
vec3 mCoat(){return (vec3(1.,.95,.86)*(mSpec(220.)*.42+mSpec(36.)*.10)+mRoom(0.)*.045+mWinC*mBand*M_BAND_GAIN)*mix(1.,M_AGE_GLOSS*(.45+M_AGE_HAZE*mVnoise(mWP.xz*.035+9.)),uAge);}
// Nashiji (梨子地), the Hatsune way: the ground is dark lacquer and the gold is in it as flat chips, large, each of its own
// shape and size, in several golds (mostly orange, some yellow, some reddish, a few pale). They are laid in three layers
// at three depths, so chips overlap and some lie deeper (dimmer) than others. The ground is dark because of the lacquer
// between the chips, not because anything is darkened: where the powder lies close (dens high: 濃梨子地) the chips cover
// nearly all of it, the layers lie brighter, and the lacquer between them has a deep gold under it, so a close ground is
// one step up from a sparse one with no edge between. dens is the powder's density here (.4 thin, .9 the ground, 2+ dense).
const vec2 M_PN[5]=vec2[5](vec2(1.,0.),vec2(.309,.951),vec2(-.809,.588),vec2(-.809,-.588),vec2(.309,-.951));
// Suki-urushi clears with age: new, it is a deep brown film over the powder; over the years it grows more transparent and lighter, so the
// gold under it shows brighter and yellower (the Edo-period Hatsune set is bright partly for its quantity of gold, partly because its
// lacquer has cleared; user, 2026-11-17). So age does not brown the chips: it lets a little more of them through.
// New (age 0, fresh from the workshop) the film is at its darkest and brownest (M_FLAKE_NEW); at age 1 it has cleared (M_FLAKE_AGED).
const vec3 M_FLAKE_NEW=vec3(.86,.76,.60), M_FLAKE_AGED=vec3(1.06,1.,.90);
// The chips that lie deep are the ones the lacquer hides: as it clears they show more, and less reddened (the deepest tier by
// M_AGE_CLEAR_A at age 1, the middle one by M_AGE_CLEAR_B; the shallow tier was never hidden).
const float M_NEW_CLEAR_A=.6, M_NEW_CLEAR_B=.78, M_AGE_CLEAR_A=2.2, M_AGE_CLEAR_B=1.5;
// What a pixel's chips and metal are from its position and light alone. mSetLightAt (below) sets them once, before any
// mNashiji or mMetal: a shader calls those many times (the lid's main body 8 and 21 times) with only colour, density and
// rise changing, and D3D inlines every call, so the shared part written once is most of the lid's cold compile
// (docs/plans/2026-11-18-material-table.md §8.17).
struct MChip{float vis,shape,hx,area;vec3 hue,gl,light;}; // area: the share of a cell its chip covers, on average
// Each chip lies at its own tilt and its own depth, and is lit by them. Tilt: up to M_CHIP_TILT/2 off level on each axis. A chip is
// metal, so it scatters in a broad lobe (M_CHIP_LOBE, the exponent) round its own mirror direction: as the lamp moves, other
// chips come up and the last ones go down. The light is shared out by facing over the mean facing of all chips, so a ground
// keeps the brightness mLight gives it and the three tiers stand; M_CHIP_FLOOR is what a chip turned away still takes.
// M_CHIP_LOBE_MEAN, _GAIN: the same lobe seen over every tilt at once (a gaussian lobe widened by the tilt's variance, M_CHIP_VAR).
// Depth: M_CHIP_SINK is the film's thickness between the shallowest and the deepest chip of one layer (COAT.sunk's amber).
const float M_CHIP_TILT=.5, M_CHIP_LOBE=16., M_CHIP_FLOOR=.14, M_CHIP_SINK=2.2, M_LAYER_SINK=1.6, M_CHIP_TONE=.95;
// Form (docs/plans/2026-12-19-nashiji-grain.md): nashiji powder is filings beaten flat, so no two are alike. Half-length M_CHIP_LO to
// M_CHIP_HI of a cell; M_SLIVER of them are narrow; the outline is torn by M_CHIP_TEAR.
// A chip is thin: it curls along its length by up to M_CHIP_CURL/2 and M_CRUMPLED of them are creased by M_CHIP_CREASE, so one chip has a
// bright side and a dark one. It lies aslant, one end deeper than the other: M_CHIP_SLANT is the film its slope crosses in one unit.
const float M_CHIP_LO=.26, M_CHIP_HI=.42, M_SLIVER=.16, M_CHIP_TEAR=.13, M_CHIP_CURL=.6, M_CRUMPLED=.4, M_CHIP_CREASE=.22, M_CHIP_SLANT=5.;
// Round grain (marufun: filings ground, not beaten): M_GRAIN_SHARE of the pieces, about M_GRAIN_R units in radius, domed by M_GRAIN_DOME, a
// clearer gold than the chips (its ground face breaks the lacquer).
const float M_GRAIN_SHARE=.25, M_GRAIN_R=.95, M_GRAIN_DOME=.75;
const float M_CHIP_AREA=2.43*(M_CHIP_LO*M_CHIP_LO+M_CHIP_LO*M_CHIP_HI+M_CHIP_HI*M_CHIP_HI)/3.*mix(.79,.33,M_SLIVER); // 2.43: a five-sided piece with unit axes
const float M_CHIP_VAR=(M_CHIP_TILT*M_CHIP_TILT+M_CHIP_CURL*M_CHIP_CURL*.12)/12.+M_CRUMPLED*M_CHIP_CREASE*M_CHIP_CREASE*.5; // the tilt's variance on one axis
const float M_CHIP_LOBE_MEAN=1./(1./M_CHIP_LOBE+M_CHIP_VAR), M_CHIP_LOBE_GAIN=M_CHIP_LOBE_MEAN/M_CHIP_LOBE;
const vec3 M_CHIP_FILM=-log(${glslVec3(COAT.sunk)});
// What a chip mirrors crosses the film over it too: the deepest layer flashes red-orange, the shallow one bright gold. Each layer
// lies M_LAYER_SINK of film under the one above it: the middle one step down, the deep one two (their bodies' hue carries it already, in mNashiji).
const vec3 M_SINK_A=exp(-M_CHIP_FILM*M_LAYER_SINK*2.), M_SINK_B=exp(-M_CHIP_FILM*M_LAYER_SINK);
float mFaceMean(vec3 h){return M_CHIP_LOBE_GAIN*pow(max(dot(mN,h),0.),M_CHIP_LOBE_MEAN)+M_CHIP_FLOOR;}
float mFace(vec3 nf,vec3 h,float mean){return (pow(max(dot(nf,h),0.),M_CHIP_LOBE)+M_CHIP_FLOOR)/mean;}
// Three sizes of powder, sifted: fine lies deep, coarse lies shallow. Plate units a cell, one chip each; under about 1.6 a 1440-wide
// screen shows only their mean (vis).
const float M_CELL_A=2., M_CELL_B=3., M_CELL_C=4.5;
// How far the lay of the chips is warped, in units. The noise is .37 a unit and climbs 1.5 at most, so from 1/(.37*1.5)=1.8 up the warp
// folds over itself and leaves bare holes with crescents beside them.
const float M_CHIP_WARP=1.1;
MChip mChipA,mChipB,mChipC; // mNashiji's three layers of chips
float mMura;                // mNashiji's broad unevenness
vec3 mMetA,mMetB,mMetC;     // mMetal's diffuse, room and specular terms
// One layer of chips: one in each cell, a torn piece of five random sides at its own angle, its middle anywhere in the cell: only when it
// is as likely in every part of the cell do the cells stop showing as a weave from afar (docs/plans/2026-12-25-paper-and-light.md). So
// chips lie over one another, and M_CHIP_SPACING sets the cells closer by the gold that hides. hl, hw are its half-length and half-width
// as a share of cell; q is the pixel in the chip's own axes, its edge near 1. mChipAt: the chip at w, in a layer whose cells are turned
// and shifted against the other layers'; w*turn takes a direction in the layer back to the plate.
// Four cells are searched. A corner reaches .58 of a cell at most, so it is cut short only when its chip's middle lies right at the cell's edge (none in 6000 random chips); search nine past M_CHIP_HI=.42.
const float M_CHIP_SPACING=.97;
MChip mChipAt(vec2 w,mat2 turn,float shift,float cell){
  vec2 p=(turn*w+shift)/(cell*M_CHIP_SPACING),near=floor(p-.5);
  MChip k;
  float gl=min(M_GRAIN_R/cell,M_CHIP_HI);
  k.area=mix(M_CHIP_AREA,2.86*gl*gl,M_GRAIN_SHARE); // 2.86: a grain .91 as wide as long
  k.vis=smoothstep(1.3,3.2,cell/max(uPx,.05));
  vec2 id=near,d=vec2(0.),q=vec2(0.),turned=vec2(1.,0.),h=vec2(1.);
  float top=-1.;k.shape=0.;
  for(int i=0;i<4;i++){
    vec2 c=near+vec2(float(i&1),float(i>>1)),a=mHash2(c+3.7),b=mHash2(c+9.1),o1=mHash2(c+31.1),o2=mHash2(c+41.3),t=mHash2(c+7.31);
    bool ground=o2.y<M_GRAIN_SHARE;
    float hl=ground?min(M_GRAIN_R*mix(.75,1.2,a.x)/cell,M_CHIP_HI):mix(M_CHIP_LO,M_CHIP_HI,a.x);
    float hw=hl*(ground?mix(.82,1.,a.y):mHash2(c+17.9).x<M_SLIVER?mix(.24,.42,a.y):mix(.58,1.,a.y));
    vec2 o=(p-c-mHash2(c+53.8))*M_CHIP_SPACING,cs=vec2(cos(b.x*6.283),sin(b.x*6.283));
    vec2 u=vec2(cs.x*o.x-cs.y*o.y,cs.y*o.x+cs.x*o.y)/vec2(hl,hw),e=u+M_CHIP_TEAR*sin(u.yx*vec2(5.1,6.7)+t*6.283);
    float dist=ground?length(u)-1.:max(max(max(dot(e,M_PN[0])-(.72+.28*b.y),dot(e,M_PN[1])-(.72+.28*o1.x)),max(dot(e,M_PN[2])-(.72+.28*o1.y),dot(e,M_PN[3])-(.72+.28*o2.x))),dot(e,M_PN[4])-(.72+.28*o2.y));
    float aa=max(uPx,.05)*.75/(cell*hw),shape=1.-smoothstep(-aa,aa,dist),over=shape>.5?2.-t.x:shape; // of the chips on this pixel the one present most often (hx) lies on top
    if(over>top){top=over;id=c;d=o;q=u;turned=cs;h=t;k.shape=shape;}
  }
  k.hx=h.x;
  vec2 r=mHash2(id),o1=mHash2(id+31.1),o2=mHash2(id+41.3),f=mHash2(id+17.9);
  float ca=turned.x,sa=turned.y,hh=h.y;
  bool grain=o2.y<M_GRAIN_SHARE;
  vec2 lie=(r-.5)*M_CHIP_TILT,bend=vec2(ca,-sa)*q.x*(f.y-.5)*M_CHIP_CURL+step(o1.x,M_CRUMPLED)*M_CHIP_CREASE*sin(q*vec2(4.3,3.7)+o2*6.283);
  if(grain)bend=vec2(ca*q.x+sa*q.y,ca*q.y-sa*q.x)*M_GRAIN_DOME-lie;
  vec3 film=exp(-M_CHIP_FILM*max(M_CHIP_SINK*(fract(hh*37.3)-.5)+M_CHIP_SLANT*dot(lie,d*cell),-.5*M_CHIP_SINK)); // no end rises above the shallowest chip
  k.hue=(hh<.58?vec3(1.,.38,.09):hh<.78?vec3(1.,.54,.13):hh<.93?vec3(.92,.25,.07):vec3(1.,.70,.32))*film;
  if(grain)k.hue=vec3(1.,.62,.20);
  vec2 tip=(lie+bend)*turn;
  vec3 nf=normalize(mN+vec3(tip.x,0.,tip.y));
  k.light=mLightOf(mFace(nf,mHk,mFaceK),mFace(nf,mHp,mFaceP));
  k.gl=(M_KEY*.45*pow(max(dot(nf,mHk),0.),70.)*mKeyC+M_POOL*mAtt*pow(max(dot(nf,mHp),0.),70.)*mPoolC)*mSh*film;
  return k;
}
// The chip layer k where a share pres of its cells hold a chip: its coverage of the pixel; col is the chip's colour (lit),
// glint the light it mirrors.
float mChips(MChip k,float pres,float depth,vec3 hueMul,vec3 L,vec3 broad,out vec3 col,out vec3 glint){
  float cov=step(k.hx,pres)*k.shape;
  vec3 chip=k.hue*hueMul*M_CHIP_TONE*depth*(.06+.90*k.light);
  float avg=pres*k.area;
  col=mix(vec3(1.,.40,.10)*hueMul*M_CHIP_TONE*depth*(.06+.90*L),chip,k.vis);
  // Rolled-off highlights keep the amber and the fine lines legible under
  // the moving lamp. A chip under the film reflects less at greater depth.
  const float GLINT_KNEE=1.25;
  vec3 flash=k.gl/(1.+max(max(k.gl.r,k.gl.g),k.gl.b)/GLINT_KNEE);
  glint=mix(avg*broad*.55,cov*flash*1.9,k.vis);
  return mix(avg,cov,k.vis);
}
vec3 mNashiji(float dens,vec3 tint){
  vec3 L=mLight(),hueMul=clamp(tint/M_GOLD,vec3(.6),vec3(2.)),c1,c2,c3,g1,g2,g3;
  float dn=smoothstep(1.05,2.1,dens);
  vec3 broad=(M_KEY*pow(max(dot(mN,mHk),0.),12.)*mKeyC+M_POOL*mAtt*pow(max(dot(mN,mHp),0.),12.)*mPoolC)*mSh;
  vec3 age=mix(M_FLAKE_NEW,M_FLAKE_AGED,uAge)*mix(1.,mix(M_FLAKE_NIGHT,M_FLAKE_NIGHT*.8,dn),uNight);
  float a=mChips(mChipA,mix(.3,1.,clamp(dens*1.0,0.,1.)),mix(M_DEPTH_A,M_DEPTH_A*5.4,dn)*mix(M_NEW_CLEAR_A,M_AGE_CLEAR_A,uAge),hueMul*age*mix(vec3(1.,.80,.64),vec3(1.,.92,.82),uAge),L,broad,c1,g1);
  float b=mChips(mChipB,mix(.3,1.,clamp(dens*.85,0.,1.)),mix(M_DEPTH_B,M_DEPTH_B*3.0,dn)*mix(M_NEW_CLEAR_B,M_AGE_CLEAR_B,uAge),hueMul*age,L,broad,c2,g2);
  float c=mChips(mChipC,mix(.2,1.,clamp(dens*.55,0.,1.)),mix(M_DEPTH_C,M_DEPTH_C*1.5,dn),hueMul*age*vec3(1.,1.10,1.22),L,broad,c3,g3);
  // The lacquer between the chips: nearly black amber; where the powder lies close, the gold under it shows through.
  vec3 lacq=mix(vec3(.30,.10,.045)*(.02+.05*L)*mix(1.8,1.,uAge),vec3(.62,.28,.07)*hueMul*age*M_FILL*(.06+.90*L),dn*.85);
  vec3 col=mix(mix(mix(lacq,c1,a),c2,b),c3,c);
  float sheen=mSheen*mix(1.,M_AGE_SHEEN,uAge);
  col*=(1.+M_SHEEN_GAIN*sheen)*(1.+(mMura-.5)*M_AGE_MURA*uAge);
  vec3 glint=(g1*.62*M_SINK_A+g2*.95*M_SINK_B+g3*1.25)*tint*M_AMBER;
  return col+glint*(1.+2.2*mBand*mix(1.,M_AGE_GLOSS,uAge)+1.2*sheen)+M_AGE_VEIL*uAge*(mAmbC*.55*mOcc+mKeyC*mDk*.45*mSh)+mCoat()*.18;
}
vec3 mMetal(vec3 f0,float rise){
  f0=mix(f0,vec3(dot(f0,${lumaGlsl}))*vec3(1.05,1.,.90),M_AGE_PALE*uAge);
  vec3 c=f0*f0*mMetA+f0*mMetB*.85+mix(f0,vec3(1.),.14)*mMetC;
  return mix(c*vec3(.80,.60,.36)*.8,c,smoothstep(.12,.85,rise));
}
// The light on this pixel (mSetLight) and what its chips and metal are at p, the position every mNashiji and mMetal of the shader is at.
void mSetLightAt(vec3 n,vec3 worldPos,vec2 p){
  mSetLight(n,worldPos);
  mFaceK=mFaceMean(mHk);mFaceP=mFaceMean(mHp);
  // The chips' lay is warped a little: it draws some out and presses others together.
  vec2 w=p+(vec2(mVnoise(p*.37+3.1),mVnoise(p*.37+11.7))-.5)*M_CHIP_WARP;
  mChipA=mChipAt(w,M_R1,0.,M_CELL_A);mChipB=mChipAt(w,M_R2,13.7,M_CELL_B);mChipC=mChipAt(w,M_R3,41.3,M_CELL_C);
  mMura=mVnoise(p*.011+3.);
  vec3 g;mFlake(p,.5,.4,.9,0.,.35,g);
  mMetA=.04+.30*mLight();mMetB=mRoom(.7);mMetC=mSpec(34.)*.8+mSpec(9.)*.10+g*.5;
}
// A polished edge narrows the window reflection and the direct specular lobe together.
vec3 mSheet(vec3 f0,float roughScale){
  return f0*(.05+.18*mLight()+mRoom(.12*roughScale)*.8)
    +mix(f0,vec3(1.),.5)*(mSpec(160./(roughScale*roughScale))*1.5+mSpec(18.)*.18);
}
vec3 mSheet(vec3 f0){return mSheet(f0,1.);}
vec3 mKiriColor(vec3 foil){return mSheet(foil)*.6+foil*(.16+.95*mLight());}
vec3 mGyobuShade(vec2 id,out vec3 glint){
  vec2 r=mHash2(id+3.3);float hv=mHash(id+8.8);
  vec3 foil=mix(M_GOLD,M_PALE,.35+.45*hv),L=mLight();
  vec3 nf=normalize(mN+vec3(r.x-.5,0.,r.y-.5)*.3);
  vec3 col=foil*vec3(1.,.82,.5)*(.12+.95*L)*(.84+.32*hv)+mSheet(foil)*.26*mix(1.,.3,uAge);
  // Old flakes have gone dull, and a few have darkened.
  col*=1.-.4*uAge*step(.84,mHash(id+1.7));
  glint=foil*(M_KEY*.45*pow(max(dot(nf,mHk),0.),70.)*mKeyC+M_POOL*mAtt*pow(max(dot(nf,mHp),0.),70.)*mPoolC)*mSh*2.*mix(1.,.4,uAge);
  return col;
}
// Silver hirame (the silver sand and the silver banks): coarse silver flakes of two sizes lie close under the lacquer, each a
// little brighter or darker than its neighbours. dS (0..1) is how thickly they lie; c is what they lie on.
vec3 mHirame(vec3 c,vec2 kp,float dS,float rise){
    vec2 id1,c1,id2,c2;
    float b1=mVoro(M_R3*kp/2.3,id1,c1),b2=mVoro(M_R1*kp/1.25+7.3,id2,c2);
    float a1=max(uPx,.05)*.75/2.3,a2=max(uPx,.05)*.75/1.25;
    float g1=.09+(1.-dS)*.40+.04*mHash(id1+6.1),g2=.10+(1.-dS)*.40+.04*mHash(id2+6.1);
    float v1=step(mHash(id1+2.9),min(dS*1.2,1.))*smoothstep(g1-a1,g1+a1,b1+(mVnoise(kp*.9)-.5)*.1);
    float v2=step(mHash(id2+2.9),min(dS*1.2,1.))*smoothstep(g2-a2,g2+a2,b2+(mVnoise(kp*1.3+4.)-.5)*.1);
    float cv=max(v1,v2*(1.-v1)),pick=v1>.5?1.:0.;
    vec2 fid=pick>.5?id1:id2;
    float fh=mHash(fid+8.8);vec2 fr=mHash2(fid+3.3);
    vec3 fs0=mAgedSilver(M_SILVER*1.1,kp,.3)*(1.-.12*uAge*step(.86,mHash(fid+1.7)));
    vec3 sc=mMetal(fs0,rise)*(.98+.40*fh);
    vec3 snf=normalize(mN+vec3(fr.x-.5,0.,fr.y-.5)*.3);
    sc+=mix(fs0,vec3(1.),.4)*(M_KEY*.5*pow(max(dot(snf,mHk),0.),48.)*mKeyC+M_POOL*mAtt*pow(max(dot(snf,mHp),0.),48.)*mPoolC)*mSh*mix(1.,.4,uAge);
    // Between the flakes the ground is the same silver, a shade down, so the grain is in the flakes and not in dark joints.
    c=mix(c,mMetal(mAgedSilver(M_SILVER*.85,kp,.3),rise)*1.12,dS*.92);
    return mix(c,sc,cv);
}
vec3 mCoated(vec3 c){
#ifdef KYOTO_COAT_ON
  if(uCoatK>0.){
    vec3 T=kyotoCoatT(K_COAT_AS*mKS+K_COAT_AT*mKT+K_COAT_AE*mKE,mThick,clamp(dot(mN,uCoatV),0.,1.),clamp(dot(mN,uCoatL),0.,1.))*pow(K_COAT_GS,mKS*min(uCoatK/.85,1.))*pow(K_COAT_GT,mKT*min(uCoatK/.85,1.));
    c=c*T+mCoat()*(1.-T)*.3;
  }
#endif
  return c;
}
vec4 mFinish(vec3 c,float a){
  c=mCoated(c)*1.25;float l=max(dot(c,${lumaGlsl}),1e-4),t=l/(1.+l*.42);
  c=mix(c*(t/l),vec3(t),smoothstep(.9,2.6,l)*.55);c=min(c,vec3(1.));
  return vec4(pow(c,vec3(.4545)),a);
}`;

/**
 * MAT_LOOK (mat.js) as GLSL constant arrays, one per column, indexed by the material id; and the names of each column's kinds.
 * The ground shader reads these and never compares a material id with a number. A float is written out in full (String, not
 * toFixed), so the shader holds exactly the table's value.
 */
const LOOK_N = Math.max(...Object.keys(MAT_LOOK).map(Number)) + 1;
const lookColumn = (type, value) => `const ${type} T_${value.name}[${LOOK_N}]=${type}[${LOOK_N}](${Array.from({length: LOOK_N}, (_, id) => value.of(lookOf(id))).join(',')});`;
const glslName = key => key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();
const glslKinds = (prefix, kinds) => `const int ${Object.entries(kinds).map(([key, id]) => `${prefix}_${glslName(key)}=${id}`).join(',')};`;
export const MAT_LOOK_GLSL = [
  `const int LOOK_N=${LOOK_N};`,
  glslKinds('COAT', COAT_KIND), glslKinds('TONE', TONE), glslKinds('TIER', TIER), glslKinds('RECIPE', RECIPE),
  lookColumn('float', {name: 'CH', of: row => glslFloat(row.ch)}),
  lookColumn('bool', {name: 'CH_RIDGE', of: row => String(row.chRidge)}),
  lookColumn('float', {name: 'LH', of: row => glslFloat(row.lh)}),
  lookColumn('int', {name: 'COAT', of: row => COAT_KIND[row.coat]}),
  lookColumn('bool', {name: 'DENSITY', of: row => String(row.density)}),
  lookColumn('float', {name: 'FLAKE_D', of: row => glslFloat(row.flakeD)}),
  lookColumn('float', {name: 'FLAKE_CELL', of: row => glslFloat(row.flakeCell)}),
  lookColumn('bool', {name: 'FOIL', of: row => String(row.foil)}),
  lookColumn('float', {name: 'SHEET_LIP_SLOPE', of: row => glslFloat(row.sheetLipSlope)}),
  lookColumn('float', {name: 'EDGE_ROUGH_SCALE', of: row => glslFloat(row.edgeRoughScale)}),
  lookColumn('float', {name: 'SHEET_SILVER', of: row => glslFloat(row.sheetSilver)}),
  lookColumn('int', {name: 'TONE', of: row => TONE[row.tone]}),
  lookColumn('bool', {name: 'HILL', of: row => String(row.hill)}),
  lookColumn('int', {name: 'TIER', of: row => TIER[row.tier]}),
  lookColumn('bool', {name: 'CLOUD', of: row => String(row.cloud)}),
  lookColumn('int', {name: 'RECIPE', of: row => RECIPE[row.recipe]}),
].join('\n');

/** Fragment declarations injected into groundMaterial (MeshPhysicalMaterial). */
export const MAKIE_GROUND_PARS_GLSL = `
varying float vGlow; uniform float uGlowBase, uGlowGain;
uniform sampler2D uState, uFine0, uDens, uContact, uStood; uniform float uLightUp; uniform vec3 uRoomTint; uniform mat3 uTilt;
${BAKED_LIGHT_GLSL}
${AFLOAT_GLSL}
uniform float uDensView, uDensMean;
// Where things stand they shut out the room: the lid gets less of the sky's light there (M_OCC_AMB) and a little
// less of everything else (M_OCC_ALL). It is light withheld, never a colour laid on, and it fades out with no edge.
const float M_OCC_AMB=.85, M_OCC_ALL=.16;
${MAT_LOOK_GLSL}
const float M_DENS_MORE=${glslFloat(DENSITY.more)}, M_DENS_LESS=${glslFloat(DENSITY.less)};
varying vec2 vKyotoPlate;
varying vec3 vKyotoWorld, vKyotoTanX, vKyotoTanZ;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
#endif
${MAKIE_COMMON_GLSL}
${GROUND_Y_FN_GLSL}
// Filter the part's outline itself: the fine.g coverage can also be full on the bank below a leaf.
float mPartCoverage(vec2 p,int owner){
  ivec2 size=textureSize(uIdent0,0);
  vec2 texel=mPuv(p)*vec2(size)-.5;
  ivec2 i=ivec2(floor(texel)),last=size-1;
  vec2 f=fract(texel);
  vec4 a=vec4(texelFetch(uIdent0,clamp(i,ivec2(0),last),0).r,
              texelFetch(uIdent0,clamp(i+ivec2(1,0),ivec2(0),last),0).r,
              texelFetch(uIdent0,clamp(i+ivec2(0,1),ivec2(0),last),0).r,
              texelFetch(uIdent0,clamp(i+ivec2(1),ivec2(0),last),0).r);
  vec4 cover=vec4(equal(ivec4(a*255.+.5),ivec4(owner)));
  return mix(mix(cover.x,cover.y,f.x),mix(cover.z,cover.w,f.x),f.y);
}
`;

/** Whether a point of the lid lies past the painted field, on the border: the lid's two programs share the pixels by it, none twice. */
const ON_BORDER_GLSL = 'abs(kp.x)>LID_PICTURE.x||abs(kp.y)>LID_PICTURE.y';
/**
 * The lid's border, a program of its own. In one program with the picture D3D runs both for every pixel (a loop in the picture's side samples
 * by implicit derivatives, so ANGLE flattens the branch between them): on an integrated GPU that is
 * five times the picture's own cost (docs/agent-runs/2026-12-26-engine-audit-accounts.md).
 */
export const MAKIE_BORDER_FRAG_GLSL = `
mat3 invTilt=transpose(uTilt);
vec3 lidV=invTilt*uView;
float yMesh=(invTilt*(vKyotoWorld-vec3(0.,LID_PIVOT_Y,0.))).y+LID_PIVOT_Y-uOpening*LID_OPEN_LIFT;
vec2 kp=vKyotoPlate+(lidDomeY(vKyotoPlate)-yMesh)*(lidV.xz/lidV.y);
if(!(${ON_BORDER_GLSL}))discard;
vec3 lidW;
{
  vec3 p=vec3(kp.x,lidDomeY(kp),kp.y);
  ${lidPoseGlsl()}
  lidW=p;
}
vec3 lidN=uTilt*lidDomeN(kp);
mSetKey(lidW);
{
  vec2 e=abs(kp)-LID_PICTURE;float out_=max(e.x,e.y);
  mWake=0.;mSh=1.;mSetLightAt(lidN,lidW,kp);
  vec3 bc=out_>7.4?mMetal(M_GOLD*.92,1.):out_>6.4?mMetal(M_GOLD*.6,1.):mNashiji(.9,M_GOLD);
#ifdef KYOTO_COAT_ON
  mKS=0.;mKT=1.; // the lip's gold is thin and bright
#endif
  outgoingLight=mFinish(bc,1.).rgb;
  diffuseColor.a=1.;
}`;

/** Fragment body replacing outgoingLight right before #include <opaque_fragment> on the lid's painted field. */
export const MAKIE_GROUND_FRAG_GLSL = `
// The translated lid still occupies the top of the viewport when fully open.
mat3 invTilt=transpose(uTilt);
vec3 lidV=invTilt*uView;
float yMesh=(invTilt*(vKyotoWorld-vec3(0.,LID_PIVOT_Y,0.))).y+LID_PIVOT_Y-uOpening*LID_OPEN_LIFT;
vec2 rayStep=lidV.xz/lidV.y;
float ly=groundY(vKyotoPlate);
vec2 kp=vKyotoPlate+(ly-yMesh)*rayStep;
ly=groundY(kp);
kp=vKyotoPlate+(ly-yMesh)*rayStep;
if(${ON_BORDER_GLSL})discard;
vec3 lidN=uTilt*lidDomeN(kp);
vec3 lidW;
{
  vec3 p=vec3(kp.x,ly,kp.y);
  ${lidPoseGlsl()}
  lidW=p;
}
mSetKey(lidW);
{
  ivec2 im=mIdent0(kp);int id=im.x,mat=im.y,mi=clamp(mat,0,LOOK_N-1); // mi: the material's row in MAT_LOOK (the T_ arrays)
  float rise=texelFetch(uState,ivec2(id,0),0).z,glow=texelFetch(uState,ivec2(id,0),0).w;
  vec4 fine=texture(uFine0,mPuv(kp));float hs=texture(uSoft0,mPuv(kp)).r;
  float eS=3.,sH=LID_SWELL*mix(.3,1.,rise),cH=T_CH_RIDGE[mi]?T_CH[mi]*smoothstep(.56,.72,fine.g):T_CH[mi],lH=T_LH[mi],eC=max(uPx*.9,.55);
  vec4 st=vec4(texture(uSoft0,mPuv(kp+vec2(eS,0.))).r,texture(uSoft0,mPuv(kp-vec2(eS,0.))).r,
               texture(uSoft0,mPuv(kp+vec2(0.,eS))).r,texture(uSoft0,mPuv(kp-vec2(0.,eS))).r);
  vec2 gs=vec2(st.x-st.y,st.z-st.w)/(2.*eS)*sH;
  vec4 fx1=texture(uFine0,mPuv(kp+vec2(eC,0.))),fx0=texture(uFine0,mPuv(kp-vec2(eC,0.))),
       fz1=texture(uFine0,mPuv(kp+vec2(0.,eC))),fz0=texture(uFine0,mPuv(kp-vec2(0.,eC)));
  vec2 grad=gs+vec2((fx1.g-fx0.g)*cH+(fx1.b-fx0.b)*lH,(fz1.g-fz0.g)*cH+(fz1.b-fz0.b)*lH)/(2.*eC)*mix(.55,1.,rise);
  grad*=min(1.,2.4/max(length(grad),1e-4));
  mWake=0.;float ring=0.;
  for(int i=0;i<${FEEL.trailMaxPoints};i++){
    vec2 d=lidW.xz-uTrails[i].xy;float dd=dot(d,d),tw=uTrails[i].z;
    mWake=max(mWake,exp(-dd/900.)*tw);
    float l=sqrt(dd);ring+=tw*exp(-l/46.)*sin(l*.55-(1.-tw)*26.);
  }
  float sh=1.;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    if(receiveShadow&&(uKeyAt.w>0.||uLightGain<=0.)){ // by day the light picture has the key's shade (below)
      vec4 lidSc=directionalShadowMatrix[0]*vec4(lidW+lidN*directionalLightShadows[0].shadowNormalBias,1.);
      sh=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowIntensity,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,lidSc);
    }
  #endif
  vec3 open=vec3(1.);float still=uLightGain>0.?1.-texture(uStood,mPuv(kp)).r:0.; // how far this ground is as the light picture has it (rest-shade.js)
  // The mesh a piece's shadow is drawn from slopes down to the lid where the piece ends steep, so that shadow starts late and ends early: at rest the traced one is read.
  // By night the drawn one is let through as well, for the birds: they fly, and are not in the picture.
  // By day the key is the high shoji, as wide as a wall: a tower that stands draws no shadow on the lid by it (traced: within 3 % of none). A hall and its trees do: uLightUp.
  if(uLightGain>0.){mThrown=kyotoBakedLid(kp,open)*still;sh=uKeyAt.w>0.?mix(sh,min(sh,open.b),still):mix(1.,open.g,still);open=mix(vec3(1.),open,still);}
  if(uLightUp>0.){vec3 up;mThrown+=kyotoBakedLidUp(kp,up)*uLightUp;open.r*=mix(1.,up.r,uLightUp);if(uKeyAt.w<=0.)sh*=mix(1.,up.g,uLightUp);} // by candle the live shadow has the scene
  if(uLightGain>0.&&uAfloatUp>=0.){vec2 boat=kyotoUnderBoat(kp);open.rg*=boat;if(uKeyAt.w<=0.)sh*=boat.y;} // by candle the live shadow has the boat
  mSh=mix(1.,sh,.86);
  // Occlusion from the contact field (bake.js), where the light picture does not have it: squared twice over so it has no edge anywhere.
  float occ=texture(uContact,mPuv(kp)).r;occ*=occ*(3.-2.*occ);float shut=occ*(1.-max(still,uLightUp));
  mOcc=open.r*(1.-M_OCC_AMB*shut*uAge);
  mSh*=1.-M_OCC_ALL*shut*uAge;
  // The film lies thick in the hollows and at the foot of things, thin over raised ground (the coat, kyotoCoatT).
  mThick=(.55+.8*occ+.55*(1.-smoothstep(0.,.3,hs)))*(.85+.3*mVnoise(kp*.3+4.));
  // A flat inlay (cut foil, sheet, coral) is exactly its own outline: the plain ground runs right up to its edge.
  float inlay=clamp((fine.g-.5)/max(fwidth(fine.g),.004)+.5,0.,1.);
#ifdef KYOTO_COAT_ON
  if(uCoatK>0.){
    // Which kind of coat this pixel has (three-pack COAT): sunk chips; a flush inlay's edge, wrapped by the lacquer, in a soft ring inside the outline;
    // or a thin film. Hills, banks and sandbars are raised toward their crest and fade out at the foot: no ring, the crest keeps its own light.
    mKS=0.;mKT=1.;mKE=0.;float mFlat=0.;
    float er=${coatEdgeWidthGlsl('kp')}*(.8+.4*mThick);
    int ck=T_COAT[mi];
    if(ck==COAT_SUNK){mKS=1.;mKT=0.;}
    else if(ck==COAT_HALF){mKS=.45;mKT=.55;}
    else if(ck==COAT_FOOT){mKS=1.-smoothstep(.01,.14,hs);mKT=1.-mKS;}
    else if(ck==COAT_POWDER30){mKS=1.-smoothstep(.0,.3,fine.g);mKT=1.-mKS;}
    else if(ck==COAT_POWDER35){mKS=1.-smoothstep(.0,.35,fine.g);mKT=1.-mKS;}
    else if(ck==COAT_WATER_EDGE){mFlat=1.;mKE=.3*smoothstep(.0,.5,mEdgeOut(uFine0,0,kp,er,.02,.06));mKT=1.-mKE;}
    else if(ck==COAT_INLAY_EDGE){mFlat=1.;float ke=smoothstep(.0,.5,mEdgeOut(uFine0,0,kp,er,.42,.58));mKE=ke*smoothstep(0.,.25,inlay);mKS=(1.-inlay)*(1.-mKE);mKT=inlay*(1.-ke);}
    else if(ck==COAT_NONE){mKT=0.;mKS=0.;mKE=0.;}
    // Flush inlay has no step: the relief that bevels its outline is left out (the drawn line stays, dimmed inside the ring).
    if(mFlat>0.){
      vec2 gfg=vec2(fx1.g-fx0.g,fz1.g-fz0.g)*cH/(2.*eC)*mix(.55,1.,rise),gfb=vec2(fx1.b-fx0.b,fz1.b-fz0.b)*lH/(2.*eC)*mix(.55,1.,rise);
      grad=gs+gfb;grad*=min(1.,2.4/max(length(grad),1e-4));
    }
  }
#endif
  // Across the outline is perpendicular to the leaf vein. Opposite edges tip toward opposite sides of the room.
  const float MIN_LIP_PX=1.2;
  vec2 lipRadius=max(MIN_LIP_PX*fwidth(kp),2.*LID_PICTURE/vec2(textureSize(uIdent0,0)));
  mSetLightAt(normalize(lidN-grad.x*vKyotoTanX-grad.y*vKyotoTanZ),lidW,kp);
  float line=fine.b;vec3 L=mLight();
  float w=smoothstep(.02,.34,hs);
  float dens=.82+.22*mVnoise(kp*.02),kAmt=0.,wN=0.,wM=0.,wS=0.,bigD=0.,bigCell=6.6,bigSq=0.,kiriV=0.,kiriB=0.;
  vec3 tint=M_GOLD,f0=M_GOLD,c=vec3(0.);
  float dField=texture(uDens,mPuv(kp)).r;
  // Maki-bokashi: powder gathers toward things and thins in the open. On an old, darker ground the grading carries
  // further (M_AGE_BOKASHI times as strong at age 1): it is what joins a form to the ground it stands on.
  // (Under a bank, a gold suhama or a far mountain the ground is the plain ground itself: their powder is laid over it and thins into it,
  // so nothing marks where their outline runs.)
  // rc: the material's recipe; gold: its metal. The branches below never ask which material it is. (They stay in this body, base first
  // and finish after the shared powder: moved into functions, the shader took most of a minute to compile in Chrome on Windows.)
  int rc=T_RECIPE[mi];bool gold=T_TONE[mi]==TONE_GOLD;
  if(T_DENSITY[mi]){float bk=mix(1.,M_AGE_BOKASHI,uAge);wN=1.;dens*=dField>=uDensMean?1.+M_DENS_MORE*bk*(dField-uDensMean)/max(1.-uDensMean,.05):1.-min(M_DENS_LESS*bk,.6)*(uDensMean-dField)/max(uDensMean,.05);}
  else if(rc==RECIPE_HILL){
    float cloud=T_CLOUD[mi]?mVnoise(kp*.045)*.6+mVnoise(kp*.13)*.3:.55;
    // Land in the Hatsune lids is pale smooth gold; powder gathers thick at the foot and thins toward the crown.
    wM=smoothstep(.06,.62,hs)*(.30+.25*cloud)*.2;wN=1.-wM;dens=mix(dens,2.1,smoothstep(.02,.3,hs)*(1.-wM));
    kAmt=smoothstep(.01,.09,hs)*.85;
    f0=mix(M_GOLD,M_PALE,.55);tint=mix(M_GOLD,M_PALE,.35*w);rise=max(rise,.75);c=M_PALE*line*(.14+.6*L)*w;
  }
  else if(rc==RECIPE_GYOBU){wN=1.;dens=mix(dens,2.,w);kAmt=smoothstep(.01,.09,hs)*.85;c=M_PALE*line*(.12+.5*L)*w;}
  else if(rc==RECIPE_GOLD){wM=1.;c=M_PALE*line*(.12+.6*L)*mix(.5,1.,rise);}
  // Flat silver stands for white things (sand, petals): it dulls but stays pale. Raised and shaded silver goes dark.
  else if(rc==RECIPE_HIRAME){wN=1.;dens=.95;}
  else if(rc==RECIPE_FOIL&&gold){wM=inlay;wN=1.-inlay;f0=M_GOLD*.9;rise=max(rise,.6);bigD=.4;bigCell=7.;bigSq=1.;c=M_PALE*line*(.22+.6*L)*inlay*(1.-mKE);}
  else if(rc==RECIPE_FOIL){wM=inlay;wN=1.-inlay;f0=mAgedSilver(mix(M_SILVER,M_GOLD,.25)*.9,kp,.35);rise=max(rise,.6);bigD=.4;bigCell=7.;bigSq=1.;c=M_SILVER*line*(.22+.6*L)*inlay*(1.-mKE);}
  else if(rc==RECIPE_AOGAI){wN=1.;}
  else if(rc==RECIPE_SHEET){
    wS=inlay;wN=1.-inlay;
    // Very fine parallel polishing marks stay inside the cut metal.
    float polish=1.+.045*(2.*mVnoise(vec2(kp.x*.07,kp.y*2.8))-1.)*(1.-smoothstep(.2,.7,uPx));
    if(T_TONE[mi]==TONE_SILVER){
      f0=mAgedSilver(M_SILVER,kp,.3)*polish;
      c+=f0*(.05+.26*L)*inlay;
    }
    else{
      // Polished gold sheet: silver in the alloy cools both the reflection and the broad lit face.
      float alloy=T_SHEET_SILVER[mi];
      f0=mix(M_PALE,M_SILVER,alloy)*polish;
      vec3 body=mix(mix(M_GOLD,M_PALE,.4),M_SILVER,alloy);
      if(T_SHEET_LIP_SLOPE[mi]>0.){
        vec2 across=vec2(mPartCoverage(kp+vec2(lipRadius.x,0.),id)-mPartCoverage(kp-vec2(lipRadius.x,0.),id),
                         mPartCoverage(kp+vec2(0.,lipRadius.y),id)-mPartCoverage(kp-vec2(0.,lipRadius.y),id));
        across*=min(lipRadius.x,lipRadius.y)/lipRadius;
        float magnitude=length(across),lip=min(1.,magnitude)*inlay;
        grad+=across/max(magnitude,.0001)*T_SHEET_LIP_SLOPE[mi]*lip;
        mSetLight(normalize(lidN-grad.x*vKyotoTanX-grad.y*vKyotoTanZ),lidW); // the light alone: the chips under the lip keep the ground's
        L=mLight();
        float roughScale=mix(1.,T_EDGE_ROUGH_SCALE[mi],lip);
        c=wS*mSheet(f0,roughScale);
        wS=0.; // This edge has already reflected the room with its own polish.
      }
      c+=(f0*glow*.5+body*(.10+.46*L))*inlay;
    }
  }
  else if(rc==RECIPE_KASUMI){wS=.82;wM=.18;f0=M_GOLD;tint=M_GOLD;}
  else if(rc==RECIPE_CORAL){vec3 L=mLightOf(1.,1.);wN=1.-inlay;c=(M_CORAL*(.12+.70*L)+mCoat()*.55)*inlay;}
  else if(rc==RECIPE_LACQUER)c=M_LACQ*(.8+1.4*L)+mCoat()*2.2+M_GOLD*line*(.16+.80*L)*mix(.5,1.,rise);
  else c=mix(vec3(.10,.06,.025)*(.4+.5*L),vec3(1.,.62,.22)*1.15,glow)+M_LACQ;
  c+=wN*mNashiji(dens,tint)+wM*mMetal(f0,rise)+wS*mSheet(f0);
  // Gold suhama carries a scatter of larger flakes that catch the light (the powder of the Hatsune set is coarse and of several golds).
  if(T_FLAKE_D[mi]>0.){bigD=T_FLAKE_D[mi];bigCell=T_FLAKE_CELL[mi];}
  vec3 bigG;float bigX=mFlake(M_R2*kp,bigCell,mix(.47,.30,bigSq),bigD,bigSq,.26,bigG);
  if(T_FOIL[mi]){
    vec3 foil=T_TONE[mi]==TONE_GOLD?M_PALE:mAgedSilver(M_SILVER,kp,.6);bigX*=inlay;bigG*=inlay;
    c=mix(c,mSheet(foil)+foil*(.10+.25*L)+foil*glow*(.45+.45*sin(kp.x*.31+kp.y*.17-uTime*9.)),bigX)+foil*bigG*.6;
  }else c=mix(c,tint*vec3(1.,.80,.44)*(.07+.74*L),bigX*.92)+tint*M_AMBER*bigG;
  if(rc==RECIPE_BANK||rc==RECIPE_SUHAMA){
    // Doha. kiri: the string of cut gold squares (B channel at full strength; a rim line is half that).
    float kiri=smoothstep(.86,.98,fine.b);
    if(rc==RECIPE_BANK){
      // A bank. fine.g is its height: 1 at the ridge, falling to 0 where the wedge ends in the lacquer, so its colour fades out with it.
      float Hh=fine.g,ha=smoothstep(.01,.2,Hh),crest=smoothstep(.18,.92,Hh);
      if(gold){
        // Gold: powder sprinkled on the lacquer, dense along the crest and thinning down the slope into the ground's own, so that its
        // grains and the lacquer between them are seen; large flakes of gyobu in it.
        float grain=mVnoise(kp*1.7),lie=smoothstep(.0,.9,Hh+.3*(grain-.5)*(1.-.6*crest));
        c=mix(c,mNashiji(mix(dens,2.3,lie),mix(tint,mix(M_GOLD,M_PALE,.2),lie))*(.92+.2*grain),ha);
        // Between the large grains a fine powder: it faces every way, so it takes the light and does not mirror the room.
        c=mix(c,mix(M_GOLD,M_PALE,.3)*(.1+.62*L)*(.72+.56*mVnoise(kp*3.3)),lie*mix(.45,.78,crest));
        vec2 gid,gcen;float gbd=mVoro(M_R2*kp/M_GY_CELL,gid,gcen);
        float hC=texture(uFine0,mPuv(transpose(M_R2)*(gcen*M_GY_CELL))).g;
        float gcov=mGyobuCov(kp,gbd,gid,smoothstep(.01,.85,Hh),smoothstep(.01,.85,hC));
        vec3 gg,gcol=mGyobuShade(gid,gg);
        c=mix(c,gcol,gcov*ha)+gg*gcov*ha;
        c=mix(c,mMetal(mix(M_GOLD,M_PALE,.3),max(rise,.7))*(.8+.25*grain),crest*crest*.2);
      }else{
        // Silver hirame is polished level. Its flake density follows the wedge.
        c=mHirame(c,kp,ha*mix(.35,1.,crest),max(rise,.7));
      }
      kiriB=ha;
    }else{
      // A suhama tongue (togidashi): ground flush with the lid, no step and no shade at its edge.
      if(gold){
        // Gold suhama. fine.g is how thick the powder lies: 1 along the drawn edge, thinning away from it until it is the ground's own
        // sprinkle (maki-bokashi). Thick, it is a polished, finely raked sand, brighter and yellower than the ground; thin, single flakes.
        float dn=fine.g,body=smoothstep(.35,.9,dn),a=smoothstep(.0,.1,dn);
        float rake=.93+.07*sin(kp.y*2.1+mVnoise(kp*.06)*7.)*(.6+.4*mVnoise(kp*.4));
        vec3 pw=mix(mNashiji(mix(dens,2.8,pow(dn,1.3)),mix(tint,mix(M_GOLD,M_PALE,.35),a)),mMetal(M_GOLD,max(rise,.8)),.4*body)*mix(vec3(1.),vec3(1.3,1.18,.96)*rake,body);
        c=mix(c,pw,a);
        // Larger flakes lie in the powder and glint as the light moves: the face is not one flat tone.
        c=mix(c,mix(M_GOLD,M_PALE,.55)*(.1+.85*L),bigX*.5*a)+M_AMBER*bigG*.55*a;
        // The drawn edge: a fine line of pale gold laid on top (tsukegaki).
        c=mix(c,mMetal(mix(M_GOLD,M_PALE,.7),1.)*1.2,smoothstep(.1,.45,line)*.9);
        kiriB=a;
      }else{
        // Silver suhama, made the way the gold is: fine.g is how thick the powder lies, 1 along the drawn edge, thinning away from it into
        // the ground's own sprinkle. Thick, it is a matt grey-white body with flat flakes in it; thin, single silver flakes on the lacquer.
        float dn=fine.g,body=smoothstep(.3,.85,dn),a=smoothstep(.0,.1,dn);
        vec3 sil=mAgedSilver(M_SILVER,kp,.8);
        vec3 pw=mix(mNashiji(mix(dens,2.6,pow(dn,1.3)),mix(tint,sil,.35+.5*a)),mix(mHirame(mMetal(sil,max(rise,.8))*.9,kp,.8,max(rise,.8)),mMetal(mAgedSilver(M_OXID,kp,1.),1.)*.8,.25),.2+.7*body);
        c=mix(c,pw,a);
        c=mix(c,mMetal(mix(M_SILVER,M_PALE,.25),1.)*1.1,smoothstep(.1,.45,line)*.8);
        kiriB=a;
      }
    }
    c=mix(c,mKiriColor(mix(M_GOLD,M_PALE,.8))*mix(1.5,1.,uAge)+M_PALE*.12*kiri,kiri);
    kiriV=kiri;
  }
  if(rc==RECIPE_TOYAMA){
    // Niku-ai togidashi: fine satin powder at the ridge. The open foot
    // thins into the original lacquer. No large chips or cut gold here.
    float ridge=smoothstep(.12,.98,fine.g);
    vec3 powder=gold?mix(M_GOLD,M_PALE,.56):vec3(.86,.90,.62);
    float grain=mVnoise(kp*1.7);
    float cover=smoothstep(.0,.78,fine.g+.14*(grain-.5)*fine.g);
    vec3 satin=mMetal(powder,.9)*(.88+.24*grain)+powder*(.09+.24*L);
    c=mix(c,satin,cover)+powder*ridge*(.05+.32*L);
  }
  if(kAmt>0.){
    // Halftone kirikane on banks: light-facing slopes and the rim of the bank get the big pieces.
    // Which way the bank faces the light, from the soft relief's slope: the lit face gets big pieces, the far face
    // is left darker with only specks, so the pieces carry the bank's depth.
    float slope=smoothstep(.02,.25,length(gs)),face=-dot(gs/max(length(gs),1e-4),normalize(mKey.xz))*slope;
    float rim=smoothstep(.0,.04,hs)*(1.-smoothstep(.1,.7,hs));
    // One gradient from the rim inward, carried by two techniques (Hatsune rocks and sandbars): kirikane at the bright
    // end, thinning; dense nashiji under and between the pieces, carrying on past the last piece and thinning in turn
    // into the plain ground.
    float g=clamp(.08+.85*rim+.6*max(face,0.)-.25*max(-face,0.),0.,1.);
    c=mix(c,mNashiji(mix(1.,2.4,smoothstep(.1,.75,g)),mix(M_GOLD,M_PALE,.3)),kAmt*smoothstep(.02,.4,g)*.92);
    {
      // Gyobu nashiji: the face of the bank is large irregular flakes in the lacquer, denser toward the crown, thinning down the slope.
      vec2 gid,gcen;float gbd=mVoro(M_R2*kp/M_GY_CELL,gid,gcen);
      float hC=texture(uSoft0,mPuv(transpose(M_R2)*(gcen*M_GY_CELL))).r;
      float dN=.8+.4*mVnoise(kp*.03);
      float gcov=mGyobuCov(kp,gbd,gid,smoothstep(.01,.10,hs)*mix(.82,1.,smoothstep(.1,.45,hs))*dN,smoothstep(.01,.10,hC)*mix(.82,1.,smoothstep(.1,.45,hC)));
      vec3 gg,gcol=mGyobuShade(gid,gg);
      c=mix(c,gcol,gcov)+gg*gcov;
    }
    vec2 td=normalize(vec2(-gs.y,gs.x)+vec2(.012,0.));
    vec3 kg;float kv=mKiriCluster(kp,td,smoothstep(.35,1.,g)*kAmt/.85,kg);
    // Old foil has gone flat: it is still the lightest thing on the bank, but it no longer flashes.
    c=mix(c,mKiriColor(mix(M_GOLD,M_PALE,.75))*mix(1.15,.74,uAge),kv)+M_PALE*kg*mix(1.,.4,uAge);
    kiriV=kv;
  }
  if(rc==RECIPE_HIRAME){
    // Silver hirame ground: coarse silver flakes of two sizes lie close under the lacquer, each a little brighter or
    // darker than its neighbours. Toward the garden's edge they thin and the gold nashiji shows between them, then alone.
    float inn=1.;
    for(int k=0;k<8;k++){float a=float(k)*.7854;vec2 dv=vec2(cos(a),sin(a));inn+=float(mIdent0(kp+dv*5.).x==id)+float(mIdent0(kp+dv*10.).x==id)+float(mIdent0(kp+dv*16.).x==id);}
    float dS=smoothstep(.45,.9,inn/25.+(mVnoise(kp*.25)-.5)*.16);
    c=mHirame(c,kp,dS,rise);
    // It stands for white sand: where the flakes lie close it is lifted toward a pale, cool silver (it read as a dull taupe mat),
    // and stops short of paper white, so that the grains and the furrows have somewhere to go.
    c=mix(c,c*vec3(1.3,1.33,1.36)+M_SILVER*(.05+.14*L),dS);
    float furrow=smoothstep(.05,.75,line),grain=clamp((mVnoise(kp*.8+3.)-.5)*.6+(mVnoise(kp*1.9+9.)-.5)*.45,-.17,.3),drift=mVnoise(kp*.055+21.)-.5;
    c*=1.-dS*(.33-1.05*grain-.2*drift+.2*furrow);
  }
  if(rc==RECIPE_AOGAI){
    vec2 r=mHash2(floor(kp/2.3));
    float t=dot(normalize(mN+vec3(r.x-.5,0.,r.y-.5)*.5),mHp)*2.4+r.x*1.7+mAtt*.6;
    vec3 film=mix(vec3(.16,.50,.50),vec3(.26,.40,.70),.5+.5*sin(t*3.1));
    film=mix(film,vec3(.80,.56,.64),smoothstep(.55,1.,.5+.5*sin(t*2.3+2.))*.45);
    c=mix(c,film*(.16+.60*L)+vec3(.9,1.,1.)*mSpec(120.)*.9,clamp((fine.g-.2)/max(fwidth(fine.g)*1.5,.004)+.5,0.,1.));
  }
  if(rc==RECIPE_RYUSUI){
    // Ryusui: tight, swirling, roughly parallel gold lines over gold (the Hatsune trousseau's streams), not a grey band.
    float m=clamp((fine.g-.035)/max(fwidth(fine.g)*1.5,.004)+.5,0.,1.);
    vec2 q=kp+vec2(mVnoise(kp*.035),mVnoise(kp*.035+7.3))*14.;
    float ph=(q.y+sin(q.x*.085+q.y*.02)*5.5+sin(q.x*.23+q.y*.05)*1.6)/3.4-uTime*.05;
    float fw=fwidth(ph),d=abs(fract(ph)-.5)*2.;
    const float LINE_FILL=.19;
    float ln=mix(1.-smoothstep(LINE_FILL-fw,LINE_FILL+fw,d),LINE_FILL,smoothstep(.22,.55,fw));
    float flow=.55+.45*sin(kp.y*.20-uTime*1.5+kp.x*.06);
    // Depth: how far this point is from the pond's own edge (share of the points around it, out to 40 units, that are water).
    float inn=0.;
    for(int k=0;k<8;k++){float a=float(k)*.7854+.39;vec2 dv=vec2(cos(a),sin(a));inn+=float(mIdent0(kp+dv*10.).x==id)+float(mIdent0(kp+dv*22.).x==id)+float(mIdent0(kp+dv*40.).x==id);}
    float deep=smoothstep(.45,.96,inn/24.+(mVnoise(kp*.05)-.5)*.12);
    // More flakes gather at the banks and in narrow channels. The pool's
    // centre shows the spaces between chips through intact amber lacquer.
    float shore=1.-deep,sw=.5+.5*sin(ph*.55+mVnoise(kp*.018)*5.);
    const float POOL_DENSITY=1.28, BANK_DENSITY=2.16;
    // Vary the powder field across the pool independently of the fine
    // line rhythm. Repeating that rhythm in both layers produces stripes.
    float density=mix(POOL_DENSITY,BANK_DENSITY,shore)+.10*mVnoise(kp*.046);
    vec3 water=mNashiji(density,mix(M_GOLD,M_PALE,.22*shore));
    // Fine gold lines gather into currents. Silver is limited to small
    // reflections and the wake, so it cannot form a border around a pond.
    float current=mix(.2,.92,smoothstep(.19,.75,sw))*mix(.48,1.,flow);
    current=mix(current,.38+.15*flow,smoothstep(.34,.95,fw));
    vec3 crest=mSheet(M_PALE)*.5+M_PALE*(.14+.68*L);
    float fleck=line*smoothstep(.55,.8,mVnoise(kp*.14))*flow;
    vec3 wtr=mix(water,crest,ln*current)+M_SILVER*(fleck+max(ring,0.)*.5)*(.12+.38*L)+mCoat()*.24;
    c=mix(c,wtr,m);
  }
  if(uDensView>4.5)c=T_TIER[mi]==TIER_GROUND?vec3(1.,0.,1.):T_TIER[mi]==TIER_DENSE?vec3(0.,1.,1.):vec3(0.,1.,0.); // dev layers: plain ground magenta, dense-nashiji faces cyan, the rest green
  else if(uDensView>2.5)c=vec3(texture(uContact,mPuv(kp)).r*.8);
  else if(uDensView>1.5)c=T_TIER[mi]==TIER_GROUND?vec3(1.,0.,1.):vec3(0.,1.,0.); // dev mask: which pixels are plain ground
  else if(uDensView>.5)c=vec3(dField*.8);
  if(uDensView>.5&&uDensView<5.5){mKS=0.;mKE=0.;mKT=0.;} // dev views are data, not a picture: no coat on them (the coat view itself needs the three amounts)
  outgoingLight=mFinish(c,1.).rgb;
  if(uDensView>5.5)outgoingLight=vec3(mKS,mKE,mKT); // dev ?dens=coat: sunk red, wrapped edge green, thin film blue
  if(uDensView>3.5&&uDensView<4.5)outgoingLight=vec3(kiriV,0.,T_HILL[mi]?1.-kiriV:kiriB*(1.-kiriV)); // dev: red = kirikane, blue = other hill ground (?dens=kiri)
  diffuseColor.a=1.;
}`;

/** Box sides (box id 20): the lid's nashiji continues down the walls, with a low gold bank and a faint mist band, as
 * on the Hatsune stationery box and document box whose landscapes run onto the sides. uv = (perimeter run, world y). */
export const BOX_SIDE_VERT_GLSL = `varying vec2 vKyotoSide; varying vec3 vKyotoSideW, vKyotoSideN;`;
export const BOX_SIDE_PARS_GLSL = `
varying vec2 vKyotoSide; varying vec3 vKyotoSideW, vKyotoSideN;
${MAKIE_COMMON_GLSL}
${BAKED_LIGHT_GLSL}
float mSideBank(vec2 s){return s.y-(-92.+20.*mVnoise(vec2(s.x*.011,1.3))+9.*mVnoise(vec2(s.x*.043,4.1)));}
float mSideG(vec2 s){float b=mSideBank(s);return (1.-smoothstep(-1.5,1.5,b))*step(s.y,-35.)*(1.-smoothstep(0.,26.,-b));}`;
export const BOX_SIDE_FRAG_GLSL = `
{
  vec2 sp=vKyotoSide;
  // The light that does not move: the lip shades the wall below it, and what the wall stands on throws light back. It is that of the closed box.
  vec2 open=vec2(1.);
  if(uLightGain>0.){float shut=1.-smoothstep(0.,.12,uOpening);mThrown=kyotoBakedWall(sp,open)*shut;open=mix(vec2(1.),open,shut);}
  mWake=0.;mOcc=open.x;mSh=open.y;
  if(uKeyAt.w>0.){ // what the wall sees of the candle: all of it but the strip under the lid's lip
    vec3 n=normalize(vKyotoSideN),k=normalize(uKeyAt.xyz-vKyotoSideW);
    float under=${glslFloat(BOX_WALLS.lid.foot)}-vKyotoSideW.y,lip=${glslFloat(BOX_WALLS.lid.halfH - BOX_WALLS.body.halfH)}*k.y/max(dot(k,n),.05);
    float faces=smoothstep(0.,.12,dot(k,n));
    mSh=faces*(under<0.?1.:smoothstep(-2.5,2.5,under-lip+uOpening*400.));
    mThrown*=ROOM_SHELF_NIGHT*faces; // the paper it stands on is dark by night, and on the far side it lies in the box's shadow
  }
  mSetKey(vKyotoSideW);mSetLightAt(normalize(vKyotoSideN),vKyotoSideW,sp);
  float body=step(sp.y,-35.);
  float bank=sp.y-(-92.+20.*mVnoise(vec2(sp.x*.011,1.3))+9.*mVnoise(vec2(sp.x*.043,4.1)));
  float land=(1.-smoothstep(-1.5,1.5,bank))*body;
  float mist=smoothstep(.56,.64,mVnoise(vec2(sp.x*.0075,(sp.y+(1.-body)*40.)*.05+2.)))*(1.-land);
  vec3 c=mNashiji(.95,M_GOLD);
  c=mix(c,mMetal(mix(M_GOLD,M_PALE,.5),1.)*.85+mNashiji(1.3,M_PALE)*.2,land*.55);
  c=mix(c,.5*mMetal(M_PALE*.95,1.)+.25*mSheet(M_PALE)+.3*mNashiji(1.6,M_PALE),mist*.45);
  c+=M_PALE*(1.-smoothstep(0.,.9,abs(bank)))*body*(.06+.3*mLight());
  float g=land*(1.-smoothstep(0.,26.,-bank));
  c=mix(c*(1.-.12*land),mNashiji(mix(1.,2.4,smoothstep(.1,.75,g)),mix(M_GOLD,M_PALE,.3)),smoothstep(.02,.4,g)*.9);
  {
    vec2 gid,gcen;float gbd=mVoro(M_R2*sp/M_GY_CELL,gid,gcen);
    float gc=mSideG(transpose(M_R2)*(gcen*M_GY_CELL));
    float gcov=mGyobuCov(sp,gbd,gid,land*mix(.2,.92,g),mix(.2,.92,gc))*land;
    vec3 gg,gcol=mGyobuShade(gid,gg);
    c=mix(c,gcol,gcov)+gg*gcov;
  }
  vec2 td=normalize(vec2(1.,(mSideBank(sp-vec2(1.,0.))-mSideBank(sp+vec2(1.,0.)))*.5));
  vec3 kg;float kv=mKiriCluster(sp,td,smoothstep(.4,1.,g),kg);
  c=mix(c,mKiriColor(mix(M_GOLD,M_PALE,.6)),kv)+M_PALE*kg;
  // Walls face the room, not the window: keep them a warmer, slightly deeper amber than the lid.
  const float K_SIDE_DIM=.82; // dim box walls one step below the lid while keeping rim and edge bright
  float low=smoothstep(-70.,-134.,sp.y); // the film gathers toward the foot
  mThick=.6+1.0*low;
  outgoingLight=mFinish(c*vec3(1.,.86,.62)*.9*K_SIDE_DIM,1.).rgb;
}`;

