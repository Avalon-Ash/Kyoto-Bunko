// The shadow the box lays on the paper it stands on, worked out per pixel from the box's own size and the room's light (room.js), so it
// follows the lid as it opens and is the same by day, by night and in the still pictures (docs/adr/0051). Pure data: no three.js here.
import {BOX_WALLS, PAPER_Y} from './box.js';
import {LID_GLSL, SUN_GLSL, DEVELOP_GLSL, glslFloat} from './three-pack.js';
import {DAYLIGHT, ROOM, SHOIN, candlestickOnSheet} from './room.js';
import {EYE, TARGET} from './camera.js';
import {normalize, subtract} from '../geometry.js';

/** How many boxes of words the hand's light holds back from: the caption with its controls, and the era panel (study.js readOverMist). */
export const READ_BOXES = 2;

/** Half size of the paper the box's shadow is worked out on: past the widest page. */
export const PAPER_REACH = [1400, 1100];
/** The daylight's picture of the box (daylightShade): texels over PAPER_REACH, and the upright strips each light is taken in. */
const DAYLIGHT_SHADE = {width: 128, height: 100, strips: 24};
const {halfW: LID_X, halfH: LID_Z, top: LID_TOP} = BOX_WALLS.lid;
/** What a light of DAYLIGHT sends to a point of the paper, and how much of that the shut box keeps from it, in one measure for all of them. */
function sent({plane, at, from, to, foot, head}, px, pz) {
  const {strips} = DAYLIGHT_SHADE, tall = LID_TOP - PAPER_Y, away = at - (plane === 'z' ? pz : px);
  let all = 0, hidden = 0;
  for (let k = 0; k < strips; k++) {
    // Strip by strip, the light up to a height is known (cosine at the paper times cosine at the light over the distance squared), and so is how high the box hides it.
    const along = from + (k + .5) / strips * (to - from) - (plane === 'z' ? px : pz), [dx, dz] = plane === 'z' ? [along, away] : [away, along];
    const flat = dx * dx + dz * dz, low = 1 / (flat + foot * foot), over = 1 / (flat + head * head);
    all += low - over;
    const x = [(-LID_X - px) / dx, (LID_X - px) / dx], y = [(-LID_Z - pz) / dz, (LID_Z - pz) / dz];
    const near = Math.max(Math.min(...x), Math.min(...y), 0), far = Math.min(Math.max(...x), Math.max(...y));
    if (near < far) hidden += low - Math.min(low, Math.max(over, 1 / (flat + (tall / near) ** 2))); // from there up the ray is over the lid
  }
  return {all: all * Math.abs(away) * (to - from) / strips, hidden: hidden / all};
}
/**
 * Texel by texel, a row a z, four numbers: what the open window sends there and what the low shoji beside it sends, each over what the high shoji does (1: as at the
 * middle of the sheet, where their shares are taken), then how much of the first and of the second the shut box keeps off. They are wide and near, so their shadows are no lines.
 */
export function daylightShade() {
  const {width, height} = DAYLIGHT_SHADE, data = new Float32Array(width * height * 4), over = (light, x, z) => sent(light, x, z).all / sent(DAYLIGHT.high, x, z).all;
  const middle = [DAYLIGHT.open, DAYLIGHT.low].map(light => over(light, SHOIN.sheet.at[0], SHOIN.sheet.at[1]));
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    let px = ((i + .5) / width * 2 - 1) * PAPER_REACH[0], pz = ((j + .5) / height * 2 - 1) * PAPER_REACH[1];
    if (pz <= SHOIN.window.z) continue; // past the window
    if (Math.abs(px) < LID_X && Math.abs(pz) < LID_Z) { // under the box: as at its nearest side, for the texels next to it
      if (LID_X - Math.abs(px) < LID_Z - Math.abs(pz)) px = Math.sign(px) * LID_X; else pz = Math.sign(pz) * LID_Z;
    }
    const high = sent(DAYLIGHT.high, px, pz).all, open = sent(DAYLIGHT.open, px, pz), low = sent(DAYLIGHT.low, px, pz);
    data.set([open.all / high / middle[0], low.all / high / middle[1], open.hidden, low.hidden], (j * width + i) * 4);
  }
  return {data, width, height};
}

/** How far from the middle of a light a shadow's edge runs, in spreads of the light, for shutOut's smoothstep to come nearest the edge a whole rectangle draws. */
const EDGE_SPREADS = 2.1;
/**
 * The high shoji as shutOut takes a light, seen from where its shadow falls, at the box's right: `slope`, how far aside its middle lies over how high, and `soft`,
 * how far it spreads round that, across and along. It is worked out as the box stands there and then, so it follows the lid as it opens.
 */
export const HIGH_SHOJI = (() => {
  const {at, from, to, foot, head} = DAYLIGHT.high, n = 40, slopes = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const dx = at - LID_X, y = foot + (i + .5) / n * (head - foot), z = from + (j + .5) / n * (to - from);
    slopes.push([dx / y, z / y, y / (dx * dx + y * y + z * z) ** 2]);
  }
  const mean = of => slopes.reduce((sum, s) => sum + of(s) * s[2], 0) / slopes.reduce((sum, s) => sum + s[2], 0);
  const slope = [mean(s => s[0]), mean(s => s[1])];
  return {slope, soft: slope.map((m, k) => EDGE_SPREADS * Math.sqrt(mean(s => (s[k] - m) ** 2)))};
})();

/** A part of the box as the arguments shutOut and hidden take: half size, then its foot and top over the paper. */
const slab = ({halfW, halfH, top, foot}, lift = '') => `vec2(${glslFloat(halfW)},${glslFloat(halfH)}),${glslFloat(foot - PAPER_Y)}${lift},${glslFloat(top - PAPER_Y)}${lift}`;
/** Linear colour of the visitor's hand lamp (from ROOM.lamp.color), shared with the room hand-candle layer (room-hand.js). */
export const HAND_COLOR = [1, 3, 5].map(i => (parseInt(ROOM.lamp.color.slice(i, i + 2), 16) / 255) ** 2.2);
const vec2Glsl = v => `vec2(${v.map(n => glslFloat(Number(n.toFixed(4)))).join()})`, vec3Glsl = v => `vec3(${v.map(n => glslFloat(Number(n.toFixed(4)))).join()})`;
/** Box-shadow occlusion for a soft light, shared with the room hand-candle layer (room-hand.js). */
export const SHUT_OUT_GLSL = `float shutOut(vec2 g,vec2 c,vec2 hs,float h0,float h1,vec2 slope,vec2 soft){
  vec2 d=g-c,end=d+slope*h1,wide=hs+soft*h1;
  if(any(greaterThan(min(d,end),wide))||any(lessThan(max(d,end),-wide)))return 0.;
  vec4 p=vec4(hs-d,hs+d)/soft.xyxy,q=vec4(-slope,slope)/soft.xyxy;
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
float shutOut(vec2 g,vec2 c,vec2 hs,float h0,float h1,vec2 slope,float soft){return shutOut(g,c,hs,h0,h1,slope,vec2(soft));}`;
/** How much of the hand's lamp is kept behind the stage's text boxes (uRead), shared with the room hand-candle layer (room-hand.js). */
export const READ_HOLD_GLSL = `float readHold(vec2 css){
  float hold=1.;
  for(int i=0;i<${READ_BOXES};i++)hold*=mix(${glslFloat(ROOM.hand.read)},1.,smoothstep(0.,${glslFloat(ROOM.hand.clear)},length(max(max(uRead[i].xy-css,css-uRead[i].zw),0.))));
  return hold;
}`;
/**
 * What a layer over the page's own picture sends it: `add`, encoded, and how much of the picture it covers. On a screen of other colours than sRGB the browser converts the
 * canvas, divides by the alpha to do so, and drops what has none; so light that covers nothing still covers one step of 8 bits, wherever it is a step of colour itself (docs/adr/0054).
 */
export const ONTO_PAGE_GLSL = `vec4 ontoPage(vec3 add,float covers){
  return vec4(add,max(covers,min(${glslFloat(1 / 255)},max(add.r,max(add.g,add.b)))));
}`;
const TOP_SHUT = `vec2(0.),${slab(BOX_WALLS.lid)}`; // the hand is over the paper only while the lid is on
/** How far a point of the sheet's level is from what the candlestick hides of it (0: at its outline), as the least of its strokes' distances. */
const CANDLESTICK = candlestickOnSheet(normalize(subtract(TARGET, EYE))).map(({r, from, to}) => `off=min(off,toStroke(at.xz,${vec2Glsl(from)},${vec2Glsl(to)})-${glslFloat(r)});`).join('');
const LID_HALF = `vec2(${glslFloat(BOX_WALLS.lid.halfW)},${glslFloat(BOX_WALLS.lid.halfH)})`;
const BODY = `vec2(0.),${slab(BOX_WALLS.body)}`, TOP = `back,${slab(BOX_WALLS.lid, '+up')}`;
const BODY_TOP = `vec2(0.),vec2(${glslFloat(BOX_WALLS.body.halfW)},${glslFloat(BOX_WALLS.body.halfH)}),${glslFloat(BOX_WALLS.body.top - PAPER_Y)}`, TOP_UNDER = `back,vec2(${glslFloat(BOX_WALLS.lid.halfW)},${glslFloat(BOX_WALLS.lid.halfH)}),${glslFloat(BOX_WALLS.lid.foot - PAPER_Y)}+up`;

export const GROUND_SHADOW_VERT_GLSL = `
varying vec2 vPaper;
void main(){vPaper=position.xz;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;

/**
 * uShadeSky: the share of the paper's light that comes from out of doors, colour by colour (all of it by day), with nothing in the way; uShadeFrom: where the candle's flame is just now (by night),
 * uShadeKey: its share, the rest while it burns full. uDaylightShade: daylightShade().
 *
 * shutOut: how much of the light a box (half size `hs`, from h0 to h1 over the paper, middle at c) keeps from the point g. A ray from g
 * passes height h at g + slope h; inside the box it clears each of the four sides by p w + q of the light's half size, w = 1/h. The clearest
 * height is the highest point of the lowest of those four lines: at an end of the box, or where a rising and a falling one cross.
 * sides, under: how much of all round a box's upright faces that look at g hide, and its underside (Lambert's formula).
 * Most of the paper is out of the box's reach, and is let go before the sums: a ray that is past the box, wide as the light is, before it is as high; and all round,
 * where the whole box takes under a thousandth of the light.
 */
export const GROUND_SHADOW_FRAG_GLSL = `
precision highp float;
varying vec2 vPaper;
uniform float uOpening;
uniform vec3 uShadeSky, uShadeKey;
uniform sampler2D uDaylightShade;
uniform vec4 uShadeFrom;
// The hand's lamp on the sheet and the desk: uHand, where it is and how bright (0: none); the sheet's fibres as a height and its watermark, both
// lying on the sheet; uSheet: CSS pixels a device pixel, the canvas's height in device pixels, and the size of the watermark's tile in plate units.
uniform vec4 uHand, uSheet, uRead[${READ_BOXES}]; // uRead: left, top, right, bottom in CSS pixels
uniform sampler2D uFibre, uMark;
uniform vec3 uSheetColor, uDeskColor; // linear; uDeskColor turns 0 once the room hand-candle layer is shown
const vec3 HAND_COLOR=${vec3Glsl(HAND_COLOR)};
const vec2 SHEET_AT=${vec2Glsl(SHOIN.sheet.at)},SHEET_HALF=${vec2Glsl(SHOIN.sheet.half)};
const float PAPER_DIM=.012; // about what the sheet sends back where no light but the moon and the candle's far side falls, linear
${LID_GLSL}${SUN_GLSL}${DEVELOP_GLSL}
uniform vec3 uPaperLight, uDeskLight; // what the sheet, and the desk before it, send on out of the sun, as the picture is exposed
uniform vec3 uSunDesk, uDeskMatt; // how much more of it the sun adds on the desk (uSunPaper: on the sheet); how much of it the wood itself sends: the rest it mirrors, past the box
const float TORN=9.; // how far the sheet's torn edge lies either side of the straight line, at most (bake-room.py PULL, 5 mm); the desk's shadow begins short of that, so that no paper takes it
const float FALL_LEAST=.3; // the fit of the sheet's light is not followed further down than this
uniform vec3 uFromWindow, uFromLow, uFromRound; // of the light from out of doors, the share through the open window, through the low shoji beside it and from all round; the rest is the high shoji's
uniform float uPaperFall[5]; // how that light goes over the sheet, 1 at its middle (bake-box-room.py sheet_fall)
const float ROUND_REACH=3.1; // in heights of the box: from there it hides under half of (1/(1+3.1*3.1))^2 of all round
const float SUN_SOFT=.0047; // the sun's half size, as the tangent of the angle it is seen under
uniform highp sampler2DShadow uSunCast; uniform mat4 uSunCastAt; // the sun's own shadow map, with the pieces that stand on the lid in it, and the way into it
/** How much of the sun gets past the pieces to a point of the paper. The paper lies behind all that is in the map, further off than it reaches. */
float pastPieces(vec3 at){
  vec3 p=(uSunCastAt*vec4(at,1.)).xyz;p.z=min(p.z,1.);
  if(p.xy!=clamp(p.xy,0.,1.))return 1.;
  float wide=SUN_SOFT*${glslFloat(BOX_WALLS.lid.top - PAPER_Y)}/uSunAt.y;vec2 x=uSunCastAt[0].xy*wide,z=uSunCastAt[2].xy*wide;
  return .2*(texture(uSunCast,p)+texture(uSunCast,vec3(p.xy+x,p.z))+texture(uSunCast,vec3(p.xy-x,p.z))+texture(uSunCast,vec3(p.xy+z,p.z))+texture(uSunCast,vec3(p.xy-z,p.z)));
}
${SHUT_OUT_GLSL}
${READ_HOLD_GLSL}
${ONTO_PAGE_GLSL}
float edgeOf(vec3 a,vec3 b){
  vec3 u=normalize(a),v=normalize(b),n=cross(u,v);
  return acos(clamp(dot(u,v),-1.,1.))*n.y/max(length(n),1e-5);
}
float sides(vec2 g,vec2 c,vec2 hs,float h0,float h1){
  vec2 d=c-g;float o=0.;
  vec2 lo=d-hs,hi=d+hs;
  vec3 a=vec3(lo.x,h0,lo.y),b=vec3(hi.x,h0,lo.y),e=vec3(hi.x,h0,hi.y),f=vec3(lo.x,h0,hi.y),up=vec3(0.,h1-h0,0.);
  if(lo.y>0.)o+=abs(edgeOf(a,b)+edgeOf(b,b+up)+edgeOf(b+up,a+up)+edgeOf(a+up,a));
  if(hi.y<0.)o+=abs(edgeOf(e,f)+edgeOf(f,f+up)+edgeOf(f+up,e+up)+edgeOf(e+up,e));
  if(lo.x>0.)o+=abs(edgeOf(f,a)+edgeOf(a,a+up)+edgeOf(a+up,f+up)+edgeOf(f+up,f));
  if(hi.x<0.)o+=abs(edgeOf(b,e)+edgeOf(e,e+up)+edgeOf(e+up,b+up)+edgeOf(b+up,b));
  return o/6.2832;
}
float under(vec2 g,vec2 c,vec2 hs,float h){
  vec4 r=vec4(c-g-hs,c-g+hs);vec3 a=vec3(r.x,h,r.y),b=vec3(r.z,h,r.y),e=vec3(r.z,h,r.w),f=vec3(r.x,h,r.w);
  return abs(edgeOf(a,b)+edgeOf(b,e)+edgeOf(e,f)+edgeOf(f,a))/6.2832;
}
float inSheet(vec2 p){vec2 inside=SHEET_HALF-abs(p-SHEET_AT);return min(inside.x,inside.y);} // how far from its edge, which is torn a few units either side of the straight line
float toStroke(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));}
// Relief from a height picture (Codrops 2026-08-19, Relighting Images with Depth Maps): the slope from four taps, a normal, Lambert's law.
vec3 handLight(vec3 at){
  // What the page shows past the window's plane stands up (the sill, the shoji) or is the garden: the lamp does not reach it.
  vec2 markAt=(at.xz-SHEET_AT+SHEET_HALF)/uSheet.zw,markX=dFdx(markAt),markY=dFdy(markAt);float across=length(dFdx(at.xz)); // before any way out: a derivative taken after one has every pixel run it all
  float reach=smoothstep(${glslFloat(SHOIN.window.z)},${glslFloat(SHOIN.window.z + 6)},at.z),sheet=smoothstep(0.,6.,inSheet(at.xz));
  if(reach<=0.||(sheet<=0.&&uDeskColor.r<=0.))return vec3(0.); // the room's own layer lights what lies there (room-hand.js)
  float off=1e4;${CANDLESTICK}
  reach*=smoothstep(-.5,1.5,off); // the candlestick stands before it, and is in the picture
  vec2 css=vec2(gl_FragCoord.x,uSheet.y-gl_FragCoord.y)*uSheet.x,size=vec2(textureSize(uFibre,0)),texel=1./size;
  float texels=size.x/${glslFloat(SHOIN.sheet.fibre)};
  vec2 uv=at.xz*texels*texel;
  // Over a pixel of the page where that is coarser than the fibres' own, so they do not shimmer on a small screen.
  float apart=max(1.2,across*texels),lod=log2(apart/1.2);vec2 e=apart*texel;
  vec2 lean=.5*vec2(textureLod(uFibre,uv+vec2(e.x,0.),lod).r-textureLod(uFibre,uv-vec2(e.x,0.),lod).r,textureLod(uFibre,uv+vec2(0.,e.y),lod).r-textureLod(uFibre,uv-vec2(0.,e.y),lod).r)*${glslFloat(ROOM.hand.tooth)}*sheet;
  vec3 n=normalize(vec3(-lean.x,1.,-lean.y)),to=uHand.xyz-at;
  float d2=dot(to,to),lit=max(dot(n,to),0.)*inversesqrt(d2)/(1.+d2/${glslFloat(ROOM.lamp.spread)});
  vec2 away=to.xz/to.y;float soft=${glslFloat(ROOM.hand.flame)}/to.y;
  lit*=1.-max(shutOut(at.xz,${BODY},away,soft),shutOut(at.xz,${TOP_SHUT},away,soft));
  lit*=readHold(css);
  return HAND_COLOR*mix(uDeskColor,uSheetColor,sheet)*reach*lit*uHand.w*(1.+${glslFloat(ROOM.hand.mark)}*sheet*textureGrad(uMark,markAt,markX,markY).a);
}
void main(){
  // The box stands half a unit over the paper as drawn: through that crack the paper shows as it is beside the box, not the dark under it.
  const vec2 BODY_HALF=${vec2Glsl([BOX_WALLS.body.halfW, BOX_WALLS.body.halfH])};
  vec2 g=vPaper,within=BODY_HALF-abs(g);
  if(within.x>0.&&within.y>0.)g=within.x<within.y?vec2(sign(g.x)*BODY_HALF.x,g.y):vec2(g.x,sign(g.y)*BODY_HALF.y);
  vec3 at=vec3(g.x,${glslFloat(PAPER_Y)},g.y),to=uShadeFrom.xyz-at;
  vec2 slope=to.xz/to.y;
  // The light of something near falls off over the paper: by the square of the distance, and by how flat it strikes. 1 under the box's middle.
  vec3 middle=vec3(uShadeFrom.x,to.y,uShadeFrom.z);
  vec3 key=uShadeKey*pow(dot(middle,middle)/dot(to,to),1.5);
  float up=LID_OPEN_LIFT*uOpening;
  vec2 back=vec2(0.,-LID_OPEN_SLIDE*uOpening);
  // Of the light from out of doors. A low box hides less of all round the further off it stands than its size there: most of that comes from higher up.
  const vec2 lean=${vec2Glsl(HIGH_SHOJI.slope)},broad=${vec2Glsl(HIGH_SHOJI.soft)};
  vec4 day=texture(uDaylightShade,g/${vec2Glsl(PAPER_REACH.map(v => 2 * v))}+.5);
  float shoji=max(shutOut(g,${BODY},lean,broad),shutOut(g,${TOP},lean,broad)),round=0.;
  float clear=min(length(max(abs(g)-${LID_HALF},0.)),length(max(abs(g-back)-${LID_HALF},0.))); // of the body and of the lid, wherever that has slid to
  if(clear<ROUND_REACH*(${glslFloat(BOX_WALLS.lid.top - PAPER_Y)}+up))round=min(sides(g,${BODY})+sides(g,${TOP})+max(under(g,${TOP_UNDER})-under(g,${BODY_TOP}),0.),1.);
  vec2 q=clamp((g-SHEET_AT)/SHEET_HALF,-1.,1.);
  vec3 sky=uShadeSky*max(1.+uPaperFall[0]*q.x+uPaperFall[1]*q.y+uPaperFall[2]*q.x*q.x+uPaperFall[3]*q.x*q.y+uPaperFall[4]*q.y*q.y,FALL_LEAST);
  float sheet=smoothstep(-.8*TORN,-.2*TORN,inSheet(g));
  // Each light by how strong it is here: near the window its light counts for more. What comes from all round is taken to go as the high shoji's does.
  vec3 window=uFromWindow*day.r,low=uFromLow*day.g,high=1.-uFromWindow-uFromLow-uFromRound;
  vec3 hidden=(window*day.b+low*day.a+high*shoji+uFromRound*min(2.*round*round,1.))/(window+low+high+uFromRound);
  vec3 left=sky*(1.-hidden*mix(uDeskMatt,vec3(1.),sheet)),bare=sky;
  if(uShadeKey.r>0.){
    float soft=${glslFloat(ROOM.candle.flame)}/to.y;
    left+=key*(1.-max(shutOut(g,${BODY},slope,soft),shutOut(g,${TOP},slope,soft)));bare+=key;
  }
  float beam=uSunPaper.g>0.?kyotoSunBeam(at):0.,pixel=length(dFdx(vPaper));
  if(beam>0.){ // a pixel's width at least, or the edge is a stair
    vec3 sun=mix(uSunDesk,uSunPaper,sheet)*beam;vec2 away=uSunAt.xz/uSunAt.y;float edge=max(SUN_SOFT,pixel/${glslFloat(-PAPER_Y)});
    left+=sun*min(1.-max(shutOut(g,${BODY},away,edge),shutOut(g,${TOP},away,edge)),pastPieces(at));bare+=sun;
  }
  // The page lays this over its paper in encoded colour and the picture bends where it is bright (kyotoDeveloped), so the shares are taken of what is shown, colour by
  // colour: the colour that keeps least is what is covered, and the others' more (keeps) is added.
  vec3 sends=mix(uDeskLight,uPaperLight,sheet),open=pow(kyotoDeveloped(sends*bare),vec3(.4545)),shade=pow(kyotoDeveloped(sends*left),vec3(.4545)),share=shade/open;
  float least=min(share.r,min(share.g,share.b));vec3 keeps=shade-least*open;
  // The hand's lamp is added to the paper, encoded over the dim paper it falls on.
  vec3 hand=uHand.w>0.?pow(handLight(at)+PAPER_DIM,vec3(.4545))-pow(vec3(PAPER_DIM),vec3(.4545)):vec3(0.);
  gl_FragColor=ontoPage(hand+keeps,1.-least);
}`;
