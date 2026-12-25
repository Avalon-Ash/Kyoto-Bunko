// Cabinet close-up: pure view maths for zoom and pan (UI renewal P1).
// The camera is orthographic, so zooming shrinks the view box and panning moves its
// centre on the camera plane. zoom=1 with no pan is exactly the home framing.
// Pan (cx, cy) is in camera-plane units from the home view's centre; y points up, like ortho's bottom/top.

export const PIXEL_CAP=2.2e6;

/** Half extents of the home view on a stage of this very shape, in camera-plane units; a wider or a taller stage shows more on that side. */
export const BASE_HALF = Object.freeze({w: 556, h: 398});

/** The home view's half width when the close-ups were judged (the gold seen from near, the lid under a double tap). A wider home view has to be zoomed further to come as near. */
const JUDGED_HALF_W = 475, FURTHER = BASE_HALF.w / JUDGED_HALF_W;
/** The closest look, and one press of a key; a double tap is two presses, so both land where they did in that view. */
export const ZOOM_MIN=1,ZOOM_MAX=3*FURTHER,ZOOM_STEP=1.4*Math.sqrt(FURTHER);
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

/** How far above the camera's target the home view is centred, in camera-plane units: the box sits low in the frame, so the window behind it shows (plate/room.js SHOIN). */
export const HOME_RISE = 52;

/** The stage's shapes the room's pictures are made for (plate/static-layout.js ROOM_REF), width over height: from a tall phone to a phone on its side, whose header leaves a stage of 2.9.
 * Wider than about 3.2 (a 280 px high strip of a browser window) the picture's edge shows at the sides, over the backdrop's plain ground: LEAST_HALF_H will not let the view narrow more. */
export const ROOM_ASPECT = Object.freeze({min: .45, max: 3});
/** The least of the home view's half height that still holds the box (its near corner is the lowest) under HOME_RISE. */
export const LEAST_HALF_H = 372;

/** A stage wider than ROOM_ASPECT.max sees no more to the sides than the picture of the room has, so long as the box still fits its height. */
export function baseHalf(aspect){
  const halfW=Math.max(BASE_HALF.w,BASE_HALF.h*aspect),widest=Math.max(BASE_HALF.h*ROOM_ASPECT.max,LEAST_HALF_H*aspect);
  const shown=Math.min(halfW,widest);return {halfW:shown,halfH:shown/aspect};
}
export function clampZoom(zoom){return clamp(zoom,ZOOM_MIN,ZOOM_MAX);}
/** Above this the cabinet is "in hand": one finger pans instead of switching cabinets. */
export function isZoomed(zoom){return zoom>1.02;}

export function viewBox(aspect,zoom=1,cx=0,cy=0){
  const b=baseHalf(aspect),halfW=b.halfW/zoom,halfH=b.halfH/zoom;
  return {left:cx-halfW,right:cx+halfW,bottom:HOME_RISE+cy-halfH,top:HOME_RISE+cy+halfH,halfW,halfH};
}
/** The zoomed view never leaves the home view, so the cabinet cannot be lost. */
export function panLimit(aspect,zoom){const b=baseHalf(aspect),k=Math.max(0,1-1/zoom);return {x:b.halfW*k,y:b.halfH*k};}
export function clampPan(aspect,zoom,cx,cy){const l=panLimit(aspect,zoom);return [clamp(cx,-l.x,l.x),clamp(cy,-l.y,l.y)];}
/** Past the limit the pan resists softly instead of stopping dead. */
export function rubberBand(value,limit,dimension){
  const over=Math.abs(value)-limit;
  if(over<=0||dimension<=0)return value;
  return Math.sign(value)*(limit+(1-1/(over*.55/dimension+1))*dimension);
}
/** Screen fraction (0..1, y down) → camera-plane point. */
export function planePoint(aspect,zoom,cx,cy,fx,fy){const v=viewBox(aspect,zoom,cx,cy);return [v.left+fx*2*v.halfW,v.top-fy*2*v.halfH];}
/** How far under the middle of the stage the home view shows the camera's target, the middle of the box: a share of half its height. The keys' zoom keeps it there. */
export function boxDrop(aspect){return HOME_RISE/baseHalf(aspect).halfH;}
/** The same place as a screen fraction. */
export function boxFraction(aspect){return [.5,.5+boxDrop(aspect)/2];}
/** The hand's place, counted from the middle of the box (0, 0: at rest; a stage's half to each side, y down), as clip coordinates (y up) for groundPoint. @returns {[number, number]} */
export function handOnScreen(aspect,px,py){return [px,-(py+boxDrop(aspect))];}
/** Centre that keeps a camera-plane point under the same screen fraction at a new zoom. */
export function anchorPan(aspect,zoom,point,fx,fy){const b=baseHalf(aspect);return [point[0]-(fx*2-1)*b.halfW/zoom,point[1]-HOME_RISE-(1-fy*2)*b.halfH/zoom];}
/** Screen-pixel drag → camera-plane delta at the current zoom. */
export function dragPan(aspect,zoom,dxPx,dyPx,widthPx,heightPx){const v=viewBox(aspect,zoom);return [-dxPx/widthPx*2*v.halfW,dyPx/heightPx*2*v.halfH];}
/** A close-up earns more pixels, within a canvas budget a phone can hold. */
export function renderDpr(deviceDpr,zoom,cssW,cssH){
  const device=deviceDpr||1,base=Math.min(device,1.5);
  if(zoom<=1.2||cssW<=0||cssH<=0)return base;
  return Math.max(base,Math.min(device,2,Math.sqrt(PIXEL_CAP/(cssW*cssH))));
}
export const DOUBLE_TAP_MS=320;
export function isDoubleTap(previous,tap){return Boolean(previous&&tap&&tap.time-previous.time>=0&&tap.time-previous.time<=DOUBLE_TAP_MS&&Math.hypot(tap.x-previous.x,tap.y-previous.y)<=28);}
