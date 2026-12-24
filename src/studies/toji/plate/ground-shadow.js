// The shadow the box lays on the paper it stands on, worked out per pixel from the box's own size and the room's light (room.js), so it
// follows the lid as it opens and is the same by day, by night and in the still pictures (docs/adr/0051). Pure data: no three.js here.
import {BOX_WALLS} from './box.js';
import {LID_GLSL, glslFloat} from './three-pack.js';

/** The paper lies just under the box's foot. */
export const PAPER_Y = BOX_WALLS.body.foot - .5;

/** A part of the box as the arguments shutOut and hidden take: half size, then its foot and top over the paper. */
const slab = ({halfW, halfH, top, foot}, lift = '') => `vec2(${glslFloat(halfW)},${glslFloat(halfH)}),${glslFloat(foot - PAPER_Y)}${lift},${glslFloat(top - PAPER_Y)}${lift}`;
const BODY = `vec2(0.),${slab(BOX_WALLS.body)}`, TOP = `back,${slab(BOX_WALLS.lid, '+up')}`;

export const GROUND_SHADOW_VERT_GLSL = `
varying vec2 vPaper;
void main(){vPaper=position.xz;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;

/**
 * uShadeFrom: toward the light (w 0) or where it is (w 1). uShadeSky: the share of the paper's light that comes from all round, with nothing
 * in the way; the rest is the light's. uShadeSoft: the light's half size, as the tangent of the angle it is seen under (w 0) or in plate units (w 1).
 *
 * shutOut: how much of the light a box (half size `hs`, from h0 to h1 over the paper, middle at c) keeps from the point g. A ray from g
 * passes height h at g + slope h; inside the box it clears each of the four sides by p w + q of the light's half size, w = 1/h. The clearest
 * height is the highest point of the lowest of those four lines: at an end of the box, or where a rising and a falling one cross.
 * hidden: how much of the sky it hides (Lambert's formula, over the box's faces that look at g).
 */
export const GROUND_SHADOW_FRAG_GLSL = `
precision highp float;
varying vec2 vPaper;
uniform float uOpening, uShadeSky, uShadeSoft;
uniform vec4 uShadeFrom;
${LID_GLSL}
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
void main(){
  vec3 at=vec3(vPaper.x,${glslFloat(PAPER_Y)},vPaper.y),to=uShadeFrom.xyz-at*uShadeFrom.w;
  vec2 slope=to.xz/to.y;
  float soft=uShadeSoft/mix(1.,to.y,uShadeFrom.w);
  // The light of something near falls off over the paper: by the square of the distance, and by how flat it strikes. 1 under the box's middle.
  vec3 middle=vec3(uShadeFrom.x,to.y,uShadeFrom.z);
  float key=(1.-uShadeSky)*mix(1.,pow(dot(middle,middle)/dot(to,to),1.5),uShadeFrom.w);
  float up=LID_OPEN_LIFT*uOpening;
  vec2 back=vec2(0.,-LID_OPEN_SLIDE*uOpening);
  float shut=max(shutOut(vPaper,${BODY},slope,soft),shutOut(vPaper,${TOP},slope,soft));
  float sky=min(hidden(vPaper,${BODY})+hidden(vPaper,${TOP}),1.);
  float left=(uShadeSky*(1.-sky)+key*(1.-shut))/(uShadeSky+key);
  // The page lays this over its paper in encoded colour, so the share of light that is left is encoded too.
  gl_FragColor=vec4(0.,0.,0.,1.-pow(left,.4545));
}`;
