// The shadow the box lays on the paper it stands on, worked out per pixel from the box's own size and the room's light (room.js), so it
// follows the lid as it opens and is the same by day, by night and in the still pictures (docs/adr/0051). Pure data: no three.js here.
import {BOX_WALLS, PAPER_Y} from './box.js';
import {LID_GLSL, SUN_GLSL, DEVELOP_GLSL, glslFloat} from './three-pack.js';
import {ROOM, SHOIN, candlestickOnSheet} from './room.js';
import {EYE, TARGET} from './camera.js';
import {normalize, subtract} from '../geometry.js';

/** How many boxes of words the hand's light holds back from: the caption with its controls, and the era panel (study.js readOverMist). */
export const READ_BOXES = 2;

/** A part of the box as the arguments shutOut and hidden take: half size, then its foot and top over the paper. */
const slab = ({halfW, halfH, top, foot}, lift = '') => `vec2(${glslFloat(halfW)},${glslFloat(halfH)}),${glslFloat(foot - PAPER_Y)}${lift},${glslFloat(top - PAPER_Y)}${lift}`;
const HAND_COLOR = [1, 3, 5].map(i => (parseInt(ROOM.lamp.color.slice(i, i + 2), 16) / 255) ** 2.2);
const vec2Glsl = v => `vec2(${v.map(n => glslFloat(Number(n.toFixed(4)))).join()})`, vec3Glsl = v => `vec3(${v.map(n => glslFloat(Number(n.toFixed(4)))).join()})`;
const TOP_SHUT = `vec2(0.),${slab(BOX_WALLS.lid)}`; // the hand is over the paper only while the lid is on
/** How far a point of the sheet's level is from what the candlestick hides of it (0: at its outline), as the least of its strokes' distances. */
const CANDLESTICK = candlestickOnSheet(normalize(subtract(TARGET, EYE))).map(({r, from, to}) => `off=min(off,toStroke(at.xz,${vec2Glsl(from)},${vec2Glsl(to)})-${glslFloat(r)});`).join('');
const BODY = `vec2(0.),${slab(BOX_WALLS.body)}`, TOP = `back,${slab(BOX_WALLS.lid, '+up')}`;

export const GROUND_SHADOW_VERT_GLSL = `
varying vec2 vPaper;
void main(){vPaper=position.xz;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;

/**
 * uShadeFrom: toward the light (w 0) or where it is (w 1). uShadeSky: the share of the paper's light that comes from all round, with nothing
 * in the way; uShadeKey: the light's, the rest of it while it burns full. uShadeSoft: the light's half size, as the tangent of the angle it
 * is seen under (w 0) or in plate units (w 1).
 *
 * shutOut: how much of the light a box (half size `hs`, from h0 to h1 over the paper, middle at c) keeps from the point g. A ray from g
 * passes height h at g + slope h; inside the box it clears each of the four sides by p w + q of the light's half size, w = 1/h. The clearest
 * height is the highest point of the lowest of those four lines: at an end of the box, or where a rising and a falling one cross.
 * hidden: how much of the sky it hides (Lambert's formula, over the box's faces that look at g).
 */
export const GROUND_SHADOW_FRAG_GLSL = `
precision highp float;
varying vec2 vPaper;
uniform float uOpening, uShadeSky, uShadeKey, uShadeSoft;
uniform vec4 uShadeFrom;
// The hand's lamp on the sheet and the desk: uHand, where it is and how bright (0: none); the sheet's fibres as a height and its watermark, both
// lying on the sheet; uSheet: CSS pixels a device pixel, the canvas's height in device pixels, and the size of the watermark's tile in plate units.
uniform vec4 uHand, uSheet, uRead[${READ_BOXES}]; // uRead: left, top, right, bottom in CSS pixels
uniform sampler2D uFibre, uMark;
uniform vec3 uSheetColor; // linear
const vec3 HAND_COLOR=${vec3Glsl(HAND_COLOR)},DESK_COLOR=${vec3Glsl(SHOIN.desk)};
const vec2 SHEET_AT=${vec2Glsl(SHOIN.sheet.at)},SHEET_HALF=${vec2Glsl(SHOIN.sheet.half)};
const float PAPER_DIM=.012; // about what the sheet sends back where no light but the moon and the candle's far side falls, linear
${LID_GLSL}${SUN_GLSL}${DEVELOP_GLSL}
uniform vec3 uPaperLight; // what the sheet sends on out of the sun, as the picture is exposed
const float SUN_SOFT=.0047; // the sun's half size, as uShadeSoft
float shutOut(vec2 g,vec2 c,vec2 hs,float h0,float h1,vec2 slope,float soft){
  vec2 d=g-c;
  vec4 p=vec4(hs-d,hs+d)/soft,q=vec4(-slope,slope)/soft;
  float w0=1./h1,w1=1./max(h0,.01),t=1e5;
  for(int i=0;i<4;i++){
    t=min(t,p[i]*(p[i]>0.?w1:w0)+q[i]);
    if(p[i]>0.)for(int j=0;j<4;j++)if(p[j]<0.){
      float w=(q[j]-q[i])/(p[i]-p[j]);
      if(w>w0&&w<w1)t=min(t,p[i]*w+q[i]);
    }
  }
  return smoothstep(-1.,1.,t);
}
float edgeOf(vec3 a,vec3 b){
  vec3 u=normalize(a),v=normalize(b),n=cross(u,v);
  return acos(clamp(dot(u,v),-1.,1.))*n.y/max(length(n),1e-5);
}
float hidden(vec2 g,vec2 c,vec2 hs,float h0,float h1){
  vec2 d=c-g;float o=0.;
  if(h0<1.&&all(lessThan(abs(d),hs)))return 1.; // under a box that stands on the paper: seen when the hand tips it
  vec2 lo=d-hs,hi=d+hs;
  vec3 a=vec3(lo.x,h0,lo.y),b=vec3(hi.x,h0,lo.y),e=vec3(hi.x,h0,hi.y),f=vec3(lo.x,h0,hi.y),up=vec3(0.,h1-h0,0.);
  if(lo.y>0.)o+=abs(edgeOf(a,b)+edgeOf(b,b+up)+edgeOf(b+up,a+up)+edgeOf(a+up,a));
  if(hi.y<0.)o+=abs(edgeOf(e,f)+edgeOf(f,f+up)+edgeOf(f+up,e+up)+edgeOf(e+up,e));
  if(lo.x>0.)o+=abs(edgeOf(f,a)+edgeOf(a,a+up)+edgeOf(a+up,f+up)+edgeOf(f+up,f));
  if(hi.x<0.)o+=abs(edgeOf(b,e)+edgeOf(e,e+up)+edgeOf(e+up,b+up)+edgeOf(b+up,b));
  if(h0>.6)o+=abs(edgeOf(a,b)+edgeOf(b,e)+edgeOf(e,f)+edgeOf(f,a)); // its underside
  o/=6.2832;
  return 2.*o*o; // the sky is brightest overhead (ROOM.sky), so a low wall hides less of it the further off it stands; half of it still at its foot
}
float toStroke(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));}
// Relief from a height picture (Codrops 2026-08-19, Relighting Images with Depth Maps): the slope from four taps, a normal, Lambert's law.
vec3 handLight(vec3 at){
  // What the page shows past the window's plane stands up (the sill, the shoji) or is the garden: the lamp does not reach it.
  float reach=smoothstep(${glslFloat(SHOIN.window.z)},${glslFloat(SHOIN.window.z + 6)},at.z);
  vec2 inside=SHEET_HALF-abs(at.xz-SHEET_AT);
  float sheet=smoothstep(0.,6.,min(inside.x,inside.y)); // its torn edge
  float off=1e4;${CANDLESTICK}
  reach*=smoothstep(-.5,1.5,off); // the candlestick stands before it, and is in the picture
  vec2 css=vec2(gl_FragCoord.x,uSheet.y-gl_FragCoord.y)*uSheet.x,size=vec2(textureSize(uFibre,0)),texel=1./size;
  float texels=size.x/${glslFloat(SHOIN.sheet.fibre)};
  vec2 uv=at.xz*texels*texel;
  // Over a pixel of the page where that is coarser than the fibres' own, so they do not shimmer on a small screen.
  float apart=max(1.2,length(dFdx(at.xz))*texels),lod=log2(apart/1.2);vec2 e=apart*texel;
  vec2 lean=.5*vec2(textureLod(uFibre,uv+vec2(e.x,0.),lod).r-textureLod(uFibre,uv-vec2(e.x,0.),lod).r,textureLod(uFibre,uv+vec2(0.,e.y),lod).r-textureLod(uFibre,uv-vec2(0.,e.y),lod).r)*${glslFloat(ROOM.hand.tooth)}*sheet;
  vec3 n=normalize(vec3(-lean.x,1.,-lean.y)),to=uHand.xyz-at;
  float d2=dot(to,to),lit=max(dot(n,to),0.)*inversesqrt(d2)/(1.+d2/${glslFloat(ROOM.lamp.spread)});
  vec2 away=to.xz/to.y;float soft=${glslFloat(ROOM.hand.flame)}/to.y;
  lit*=1.-max(shutOut(at.xz,${BODY},away,soft),shutOut(at.xz,${TOP_SHUT},away,soft));
  for(int i=0;i<${READ_BOXES};i++)lit*=mix(${glslFloat(ROOM.hand.read)},1.,smoothstep(0.,${glslFloat(ROOM.hand.clear)},length(max(max(uRead[i].xy-css,css-uRead[i].zw),0.))));
  return HAND_COLOR*mix(DESK_COLOR,uSheetColor,sheet)*reach*lit*uHand.w*(1.+${glslFloat(ROOM.hand.mark)}*sheet*texture(uMark,(at.xz-SHEET_AT+SHEET_HALF)/uSheet.zw).a);
}
void main(){
  vec3 at=vec3(vPaper.x,${glslFloat(PAPER_Y)},vPaper.y),to=uShadeFrom.xyz-at*uShadeFrom.w;
  vec2 slope=to.xz/to.y;
  float soft=uShadeSoft/mix(1.,to.y,uShadeFrom.w);
  // The light of something near falls off over the paper: by the square of the distance, and by how flat it strikes. 1 under the box's middle.
  vec3 middle=vec3(uShadeFrom.x,to.y,uShadeFrom.z);
  float key=uShadeKey*mix(1.,pow(dot(middle,middle)/dot(to,to),1.5),uShadeFrom.w);
  float up=LID_OPEN_LIFT*uOpening;
  vec2 back=vec2(0.,-LID_OPEN_SLIDE*uOpening);
  float shut=max(shutOut(vPaper,${BODY},slope,soft),shutOut(vPaper,${TOP},slope,soft));
  float sky=min(hidden(vPaper,${BODY})+hidden(vPaper,${TOP}),1.);
  float left=(uShadeSky*(1.-sky)+key*(1.-shut))/(uShadeSky+key);
  // In the sun the sheet is so bright that the picture bends (kyotoDeveloped): the shares are taken of what is shown, colour by colour: the colour that keeps least is what is covered, and the others' more (keeps) is added. A pixel's width at least, or the edge is a stair.
  vec3 sun=uSunPaper.g>0.?uSunPaper*kyotoSunBeam(at):vec3(0.),keeps=vec3(0.);
  if(sun.g>0.){
    vec2 away=uSunAt.xz/uSunAt.y;float edge=max(SUN_SOFT,length(dFdx(vPaper))/${glslFloat(-PAPER_Y)});
    vec3 lit=left+sun*(1.-max(shutOut(vPaper,${BODY},away,edge),shutOut(vPaper,${TOP},away,edge)));
    vec3 open=pow(kyotoDeveloped(uPaperLight*(1.+sun)),vec3(.4545)),shade=pow(kyotoDeveloped(uPaperLight*lit),vec3(.4545)),share=shade/open;
    float least=min(share.r,min(share.g,share.b));
    keeps=shade-least*open;left=pow(least,2.2);
  }
  // The page lays this over its paper in encoded colour, so the share of light that is left is encoded too.
  // The hand's lamp is added to the paper, encoded over the dim paper it falls on.
  vec3 hand=uHand.w>0.?pow(handLight(at)+PAPER_DIM,vec3(.4545))-pow(vec3(PAPER_DIM),vec3(.4545)):vec3(0.);
  gl_FragColor=vec4(hand+keeps,1.-pow(left,.4545));
}`;
