// The visitor's hand candle on the room behind the box (desk, sill, shoji; docs/adr/0054): pure shader builder and lamp placement.
// Every term and constant matches tools/box-trace/hand_model.py (Model.light(square=False) and Model.shown()) so the shader can be checked against the path tracer.
// Pure data and GLSL text: no three.js here, so node:test can inspect it.
import {BOX_WALLS, PAPER_Y} from './box.js';
import {EYE, TARGET} from './camera.js';
import {HAND_COLOR, READ_BOXES, READ_HOLD_GLSL, SHUT_OUT_GLSL} from './ground-shadow.js';
import {CANDLESTICK, ROOM, SHOIN} from './room.js';
import {DEVELOP_GLSL, glslFloat} from './three-pack.js';
import {cross, normalize, subtract} from '../geometry.js';

/**
 * @typedef {{alpha?: number, ior?: number, share?: number, along?: number, across?: number, gain?: number}} BareFinish
 * @typedef {{site: string, encoding: string, planes: number[][], finish: number[], finishes: BareFinish[], shoji: {z: number, right: number, foot: number, color: number[]}}} BareRoom
 */

const VIEW_DIR = normalize(subtract(TARGET, EYE));
const EYE_DIR = VIEW_DIR.map(v => -v);
const RIGHT_DIR = normalize(cross(VIEW_DIR, [0, 1, 0]));
const UP_DIR = cross(RIGHT_DIR, VIEW_DIR);

/** Far edge of the sheet of paper (z, plate units): the lamp does not cross past it toward the window. */
export const SHEET_FAR_Z = SHOIN.sheet.at[1] - SHOIN.sheet.half[1];

/** Share of (flame half size / distance)^2 added to a film's alpha^2: a flame is no point (hand_model.py FLAME_WIDENS, fitted against hand.py). */
export const FLAME_WIDENS = .4;

/** Walk from a shoji point out to the sill's front over the plane map (hand_model.py): step count, stick depth along the view, and minimum clearance under it, plate units. */
export const LATTICE = Object.freeze({steps: 12, thick: 16, clear: 1});

/** Seconds over which the room's hand light fades in when bare data arrives while the hand is already over the scene. */
export const ROOM_HAND_FADE_SEC = .3;

/** Numerical floors matching hand_model.py: penumbra floor on the candlestick, reflected shoji edge softness, slab height floor, and display gamma exponent. */
const CANDLE_SOFT_MIN = .5, MIRROR_BLUR_MIN = 1, HEIGHT_MIN = .01, GAMMA_INV = .4545;
/** Clip-space depth of the fullscreen room layer: behind the box and reliefs, inside the clip volume. */
const BACK_DEPTH = .999;

const glslVec2 = v => `vec2(${v.map(glslFloat).join(',')})`;
const glslVec3 = v => `vec3(${v.map(glslFloat).join(',')})`;
const glslVec4 = v => `vec4(${v.map(glslFloat).join(',')})`;

/**
 * Where the visitor's hand lamp hangs in plate space, given where the cursor's sight line meets the lid's plane (y = 0).
 * Over the sheet and near desk it hangs ROOM.lamp.height above the paper-level hit (matching ground-shadow.js). Toward the
 * window its z stops at the sheet's far edge (SHEET_FAR_Z); past SHOIN.window.z the hit rises along the sight line and the
 * lamp rises and shifts horizontally with it, with no jump at either boundary.
 * @param {number} lidX @param {number} lidZ @returns {[number, number, number]}
 */
export function handLampPosition(lidX, lidZ) {
  const [vx, vy, vz] = EYE_DIR;
  const hitX = lidX + vx / vy * PAPER_Y;
  const hitZ = lidZ + vz / vy * PAPER_Y;
  const rise = Math.max(0, (SHOIN.window.z - hitZ) * (vy / vz));
  return [hitX + vx / vy * rise, ROOM.lamp.height + rise, Math.max(SHEET_FAR_Z, hitZ)];
}

/**
 * The desk's average linear reflectance for ground-shadow.js: full SHOIN.desk until the room layer is shown, then faded out
 * to 0 so the desk is never lit twice.
 * @param {number} roomFade 0 when the room layer is off, 1 when fully shown
 * @returns {[number, number, number]}
 */
export function deskColorFor(roomFade) {
  const keep = Math.max(0, Math.min(1, 1 - roomFade));
  return [SHOIN.desk[0] * keep, SHOIN.desk[1] * keep, SHOIN.desk[2] * keep];
}

/** Fullscreen triangle covering clip space, mapping clip coordinates onto the camera plane and the room picture's UV (top-down, flipY = false). */
export const ROOM_HAND_VERT_GLSL = `
varying vec2 vCam;
varying vec2 vUv;
uniform vec4 uViewBox; // left, bottom, width, height on the camera plane
uniform vec3 uRoomRef; // ref.w, ref.h, ref.y from static-layout.js ROOM_REF
void main(){
  vec2 s=position.xy*.5+.5;
  vCam=uViewBox.xy+s*uViewBox.zw;
  vUv=vec2(vCam.x/uRoomRef.x+.5,.5-(vCam.y-uRoomRef.z)/uRoomRef.y);
  gl_Position=vec4(position.xy,${glslFloat(BACK_DEPTH)},1.);
}`;

/**
 * Builds the room hand-candle fragment shader from bare.json so every plane, finish and shoji constant comes straight from
 * the baked metadata (and ROOM, SHOIN, CANDLESTICK, BOX_WALLS, camera.js). Each lighting and shadow term is its own function.
 * @param {BareRoom} bare
 */
export function buildRoomHandFragment(bare) {
  const deskId = bare.planes.findIndex(([, y]) => y === 1);
  if (deskId <= 0) throw new Error('bare.json: missing desk plane');
  const stickLow = Math.min(...CANDLESTICK.map(([, low]) => low));
  const stickTop = Math.max(...CANDLESTICK.map(([, , top]) => top));

  const finishBranches = bare.finishes.map((f, i) => {
    if (!f || f.alpha === undefined || f.ior === undefined) return '';
    if (f.share !== undefined) {
      return `if(fin==${i}){`
        + `outCol=woodFinish(albedo,n,l,halfVec,nl,nv,vh,d2,strikes,${glslFloat(f.alpha)},${glslFloat(f.ior)},${glslFloat(f.share)},${glslFloat(f.along)},${glslFloat(f.across)},${glslFloat(f.gain)});`
        + `outCol+=shojiMirror(at,lamp,bright,${glslFloat(f.alpha)},${glslFloat(f.ior)},${glslFloat(f.share)});`
        + '}';
    }
    return `if(fin==${i})outCol=plainFinish(outCol,n,halfVec,nl,nv,vh,d2,strikes,${glslFloat(f.alpha)},${glslFloat(f.ior)});`;
  }).filter(Boolean).join('\n  else ');

  return `
precision highp float;
precision highp int;
varying vec2 vCam;
varying vec2 vUv;
uniform sampler2D uPlane,uAlbedo,uUnder;
uniform vec4 uHand,uSheet,uRead[${READ_BOXES}];
uniform vec3 uRoomRef;
uniform float uFade;
const float PI=3.141592653589793;
const vec3 TARGET_AT=${glslVec3(TARGET)},VIEW_DIR=${glslVec3(VIEW_DIR)},EYE_DIR=${glslVec3(EYE_DIR)},RIGHT_DIR=${glslVec3(RIGHT_DIR)},UP_DIR=${glslVec3(UP_DIR)};
const vec3 HAND_COLOR=${glslVec3(HAND_COLOR)};
const float LAMP_SPREAD=${glslFloat(ROOM.lamp.spread)},HAND_FLAME=${glslFloat(ROOM.hand.flame)},FLAME_WIDENS=${glslFloat(FLAME_WIDENS)};
const float PAPER_Y=${glslFloat(PAPER_Y)},WINDOW_Z=${glslFloat(SHOIN.window.z)};
const vec2 BODY_HALF=${glslVec2([BOX_WALLS.body.halfW, BOX_WALLS.body.halfH])},LID_HALF=${glslVec2([BOX_WALLS.lid.halfW, BOX_WALLS.lid.halfH])};
const float BODY_FOOT=${glslFloat(BOX_WALLS.body.foot)},BODY_TOP=${glslFloat(BOX_WALLS.body.top)},LID_FOOT=${glslFloat(BOX_WALLS.lid.foot)},LID_TOP=${glslFloat(BOX_WALLS.lid.top)};
const vec2 CANDLE_FOOT=${glslVec2([ROOM.candle.at[0], ROOM.candle.at[2]])};
const float CANDLE_STAND=${glslFloat(SHOIN.stand)},CANDLE_SOFT_MIN=${glslFloat(CANDLE_SOFT_MIN)},STICK_LOW=${glslFloat(stickLow)},STICK_TOP=${glslFloat(stickTop)};
const int STICK_COUNT=${CANDLESTICK.length};
const vec3 STICKS[${CANDLESTICK.length}]=vec3[${CANDLESTICK.length}](${CANDLESTICK.map(glslVec3).join(',')});
const int DESK_ID=${deskId},PLANE_COUNT=${bare.planes.length};
const vec4 PLANES[${bare.planes.length}]=vec4[${bare.planes.length}](${bare.planes.map(glslVec4).join(',')});
const int FINISH[${bare.finish.length}]=int[${bare.finish.length}](${bare.finish.join(',')});
const int LATTICE_STEPS=${LATTICE.steps};
const float LATTICE_THICK=${glslFloat(LATTICE.thick)},LATTICE_CLEAR=${glslFloat(LATTICE.clear)};
const float SHOJI_Z=${glslFloat(bare.shoji.z)},SHOJI_RIGHT=${glslFloat(bare.shoji.right)},SHOJI_FOOT=${glslFloat(bare.shoji.foot)},MIRROR_BLUR_MIN=${glslFloat(MIRROR_BLUR_MIN)};
const vec3 SHOJI_COLOR=${glslVec3(bare.shoji.color)};
const float HEIGHT_MIN=${glslFloat(HEIGHT_MIN)},GAMMA_INV=${glslFloat(GAMMA_INV)};
${DEVELOP_GLSL}
${SHUT_OUT_GLSL}
${READ_HOLD_GLSL}
float falls(float d2,float bright){return bright/(1.+d2/LAMP_SPREAD);}
// Exact dielectric Fresnel: Schlick undercounts the lacquered desk by ~20% at the 56-degree home view (ADR 0054).
float fresnel(float c,float ior){
  float g=sqrt(max(ior*ior-1.+c*c,0.));
  float a=(g-c)/(g+c),b=(c*(g+c)-1.)/(c*(g-c)+1.);
  return .5*a*a*(1.+b*b);
}
float ggxMask(float x,float alpha2){return 2.*x/(x+sqrt(alpha2+(1.-alpha2)*x*x));}
float fibreLean(vec3 v,float along,float across){
  float vy=max(v.y,1e-3);
  vec2 av=vec2(along*v.x,across*v.z);
  return (sqrt(1.+dot(av,av)/(vy*vy))-1.)*.5;
}
// Inverse of kyotoDeveloped (three-pack.js DEVELOP_GLSL) per channel, taking the room's night picture back to linear light before adding the hand candle.
vec3 kyotoUndeveloped(vec3 c){
  float bend=uProbeCurve.x,scale=uProbeCurve.y,shoulder=uProbeCurve.z;
  float denom=1.+shoulder*bend,foot=bend/denom,slope=1./(denom*denom);
  vec3 low=c/(1.-shoulder*min(c,foot));
  vec3 high=bend+scale*(exp((max(c,foot)-foot)/(slope*scale))-1.);
  return mix(high,low,step(c,vec3(foot)));
}
vec3 encoded(vec3 c){return pow(clamp(c,0.,1.),vec3(GAMMA_INV));}
vec3 shownDiff(vec3 under,vec3 add){
  vec3 was=kyotoUndeveloped(under);
  // kyotoDeveloped(was), without working it out: channel by channel it is the picture again, and so is its brightest.
  float most=max(max(was.r,was.g),max(was.b,1e-6));
  vec3 before=mix(under,was*(max(under.r,max(under.g,under.b))/most),uProbeCurve.w);
  return max(encoded(kyotoDeveloped(was+add))-encoded(before),0.);
}
float boxPart(vec3 at,vec3 to,vec2 hs,float foot,float top){
  if(at.y>=top||to.y<=0.)return 0.;
  float h1=max(top-at.y,HEIGHT_MIN),h0=min(max(foot-at.y,HEIGHT_MIN),h1);
  return shutOut(at.xz,vec2(0.),hs,h0,h1,to.xz/to.y,HAND_FLAME/to.y);
}
// Box shadow: ground-shadow.js shutOut with heights counted from the lit point; points above the box are never shaded.
float boxShadow(vec3 at,vec3 to){
  return max(boxPart(at,to,BODY_HALF,BODY_FOOT,BODY_TOP),boxPart(at,to,LID_HALF,LID_FOOT,LID_TOP));
}
// Candlestick shadow: upright rounds from room.js CANDLESTICK where the ray passes nearest the candlestick's axis.
float candlestickShadow(vec3 at,vec3 to){
  vec2 flatTo=to.xz;
  float k=clamp(dot(CANDLE_FOOT-at.xz,flatTo)/max(dot(flatTo,flatTo),1e-3),0.,1.);
  if(k<=0.||k>=1.)return 0.;
  float soft=max(HAND_FLAME*k,CANDLE_SOFT_MIN);
  float off=length(at.xz+flatTo*k-CANDLE_FOOT);
  if(off>=CANDLE_STAND+soft)return 0.;
  float high=(at.y+to.y*k-PAPER_Y)/CANDLE_STAND;
  if(high<STICK_LOW||high>STICK_TOP)return 0.;
  float shade=0.;
  for(int i=0;i<STICK_COUNT;i++){
    vec3 s=STICKS[i];
    if(high>=s.y&&high<=s.z){
      float r=s.x*CANDLE_STAND;
      shade=max(shade,clamp((r+soft-off)/(2.*soft),0.,1.)*min(1.,r/soft));
    }
  }
  return shade;
}
// Signed distance along VIEW_DIR from q to the room surface in the plane map (< 0 when q is behind it; 0 at empty index).
float surfaceDist(vec3 q,ivec2 planeSize){
  vec3 d=q-(TARGET_AT+UP_DIR*uRoomRef.z);
  vec2 uv=vec2(dot(d,RIGHT_DIR)/uRoomRef.x+.5,.5-dot(d,UP_DIR)/uRoomRef.y);
  ivec2 p=clamp(ivec2(floor(uv*vec2(planeSize))),ivec2(0),planeSize-1);
  int k=int(texelFetch(uPlane,p,0).r*255.+.5);
  if(k<=0||k>=PLANE_COUNT)return 0.;
  vec4 pl=PLANES[k];
  return (pl.w-dot(pl.xyz,q))/dot(pl.xyz,VIEW_DIR);
}
// Shoji lattice shadow: walked out to the sill's front over the plane map; skipped on the desk and anything in front of the sill.
float latticeShadow(int id,vec3 at,vec3 to,ivec2 planeSize){
  if(id==DESK_ID||at.z>=WINDOW_Z-LATTICE_CLEAR||to.z<=0.)return 0.;
  float end=clamp((WINDOW_Z-at.z)/max(to.z,1e-3),0.,1.);
  for(int i=0;i<LATTICE_STEPS;i++){
    float t=surfaceDist(at+to*(end*(float(i)+.5)/float(LATTICE_STEPS)),planeSize);
    if(t<-LATTICE_CLEAR&&t>-LATTICE_THICK)return 1.;
  }
  return 0.;
}
float coatSpec(vec3 n,vec3 halfVec,float nl,float nv,float vh,float d2,float alpha,float ior){
  float alpha2=alpha*alpha,wide=alpha2+FLAME_WIDENS*HAND_FLAME*HAND_FLAME/d2;
  float nh=dot(n,halfVec),denom=nh*nh*(wide-1.)+1.;
  return wide/(PI*denom*denom)*fresnel(vh,ior)*ggxMask(nv,alpha2)*ggxMask(max(nl,1e-3),alpha2)/(4.*nv);
}
vec3 plainFinish(vec3 diffuse,vec3 n,vec3 halfVec,float nl,float nv,float vh,float d2,float strikes,float alpha,float ior){
  if(nl<=0.)return diffuse;
  return diffuse+PI*strikes*vec3(coatSpec(n,halfVec,nl,nv,vh,d2,alpha,ior));
}
vec3 woodFinish(vec3 albedo,vec3 n,vec3 l,vec3 halfVec,float nl,float nv,float vh,float d2,float strikes,float alpha,float ior,float share,float along,float across,float gain){
  if(nl<=0.)return vec3(0.);
  float through=(1.-fresnel(nl,ior))*(1.-fresnel(nv,ior))/(ior*ior);
  vec3 matte=albedo*(strikes*nl*(1.-share)*through);
  float coat=coatSpec(n,halfVec,nl,nv,vh,d2,alpha,ior);
  float nh=dot(n,halfVec),hx=halfVec.x/along,hz=halfVec.z/across,d=hx*hx+hz*hz+nh*nh;
  float fibres=1./(PI*along*across*d*d)/(1.+fibreLean(EYE_DIR,along,across)+fibreLean(l,along,across))/(4.*nv);
  vec3 shine=vec3((1.-share)*coat)+share*min(gain*albedo,vec3(1.))*fibres;
  return matte+PI*strikes*shine;
}
// The lit shoji reflected in the desk's lacquer film (hand_model.py mirror).
vec3 shojiMirror(vec3 at,vec3 lamp,float bright,float alpha,float ior,float share){
  vec3 back=EYE_DIR*vec3(-1.,1.,-1.);
  float k=(SHOJI_Z-at.z)/back.z;
  vec3 q=at+back*k,toLeaf=lamp-q;
  float e2=max(dot(toLeaf,toLeaf),1e-4),blur=max(alpha*2.*k,MIRROR_BLUR_MIN);
  float edge=smoothstep(-1.,1.,(SHOJI_RIGHT-q.x)/blur)*smoothstep(-1.,1.,(q.y-SHOJI_FOOT)/blur);
  float glow=falls(e2,bright)*max(toLeaf.z,0.)*inversesqrt(e2)*edge*fresnel(EYE_DIR.y,ior)*(1.-share);
  return glow*SHOJI_COLOR;
}
vec3 applyFinish(int fin,vec3 albedo,vec3 at,vec3 n,vec3 l,vec3 halfVec,float nl,float nv,float vh,float d2,float strikes,vec3 lamp,float bright){
  vec3 outCol=albedo*(strikes*nl);
  ${finishBranches}
  return outCol;
}
void main(){
  if(uHand.w<=0.||uFade<=0.)discard;
  if(vUv.x<0.||vUv.x>=1.||vUv.y<0.||vUv.y>=1.)discard;
  ivec2 planeSize=textureSize(uPlane,0);
  ivec2 texel=clamp(ivec2(floor(vUv*vec2(planeSize))),ivec2(0),planeSize-1);
  int id=int(texelFetch(uPlane,texel,0).r*255.+.5);
  if(id<=0||id>=PLANE_COUNT)discard;
  vec4 pl=PLANES[id];
  vec3 n=pl.xyz,ray=TARGET_AT+vCam.x*RIGHT_DIR+vCam.y*UP_DIR;
  vec3 at=ray+((pl.w-dot(n,ray))/dot(n,VIEW_DIR))*VIEW_DIR;
  vec2 css=vec2(gl_FragCoord.x,uSheet.y-gl_FragCoord.y)*uSheet.x;
  float bright=uHand.w*readHold(css);
  vec3 to=uHand.xyz-at;
  float d2=max(dot(to,to),1e-4);
  vec3 l=to*inversesqrt(d2);
  float nl=max(dot(n,l),0.),nv=max(dot(n,EYE_DIR),1e-3);
  float seen=1.;
  if(nl>0.){
    seen*=1.-boxShadow(at,to);
    if(seen>0.)seen*=1.-candlestickShadow(at,to);
    if(seen>0.)seen*=1.-latticeShadow(id,at,to,planeSize);
  }
  float strikes=nl>0.?falls(d2,bright)*seen:0.;
  vec3 hSum=l+EYE_DIR,halfVec=dot(hSum,hSum)>1e-6?normalize(hSum):n;
  float vh=max(dot(halfVec,EYE_DIR),0.);
  vec3 albedo=texture(uAlbedo,vUv).rgb;
  vec3 add=applyFinish(FINISH[id],albedo,at,n,l,halfVec,nl,nv,vh,d2,strikes,uHand.xyz,bright)*HAND_COLOR;
  vec3 under=texture(uUnder,vUv).rgb;
  gl_FragColor=vec4(shownDiff(under,add)*uFade,0.);
}`;
}
