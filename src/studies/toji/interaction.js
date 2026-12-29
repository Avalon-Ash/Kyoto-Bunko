export const OPEN_DURATION=1150;
export function progressToward(current,target,elapsed,reduced){
  if(reduced)return target;
  const step=Math.max(0,elapsed)/OPEN_DURATION;
  return target>current?Math.min(target,current+step):Math.max(target,current-step);
}
/** A press that travels further than this (px) is a drag, not a tap; study.js marks a gesture as moved by the same number. */
export const TAP_SLOP_PX=8;
/** A press held longer than this (ms) is not a tap. */
export const TAP_MAX_MS=700;
export function isTap(start,end){
  return Boolean(start&&end&&!start.moved&&start.id===end.id&&Math.hypot(end.x-start.x,end.y-start.y)<=TAP_SLOP_PX&&end.time>=start.time&&end.time-start.time<TAP_MAX_MS);
}
/** Half the lid's width and depth (world units): the bounds of onLid; study.js keeps its light trail a little inside them. */
import {LID} from './plate/lid.js';
/** The lid top's half size: taps and the light trail stop at its edge (lid.js, docs/adr/0029). */
export const LID_HALF_X=LID.rim.halfW,LID_HALF_Z=LID.rim.halfH;
export function onLid(x,z){return Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=LID_HALF_X&&Math.abs(z)<=LID_HALF_Z;}

// The standalone study retains its quick-swipe collection rail: a quick, mostly level flick (at most SWIPE_MAX_MS long,
// at least SWIPE_MIN_PX across and under SWIPE_MAX_RISE_PX up or down).
export const SWIPE_MAX_MS=700,SWIPE_MIN_PX=50,SWIPE_MAX_RISE_PX=30;
export function swipeDirection(start,end){
  if(!start||!end||start.id!==end.id||end.time-start.time<0||end.time-start.time>SWIPE_MAX_MS)return 0;
  const dx=end.x-start.x,dy=end.y-start.y;
  return Math.abs(dx)>=SWIPE_MIN_PX&&Math.abs(dy)<SWIPE_MAX_RISE_PX?-Math.sign(dx):0;
}

// The home cabinet sits on an unseen track. A finger on it always moves the light; the box itself
// trails the finger at DRAG_FOLLOW after a small dead zone, so a caress only sways it.
// A level drag switches when the projected centre reaches the side zone (switchDistance).
export const DRAG_DEAD=14,DRAG_FOLLOW=.6,SWITCH_SHARE=.14,SWITCH_MAX=200;
export function switchDistance(width){return Math.min(SWITCH_MAX,width*SWITCH_SHARE);}
/** Finger travel in px → how far the box centre has moved from rest. */
export function cabinetOffset(dx,width){
  const travel=(Math.abs(dx)-DRAG_DEAD)*DRAG_FOLLOW;
  return travel<=0?0:Math.sign(dx)*Math.min(travel,width*.85);
}
// Estimate release velocity over the last tenth of a second. Ignore timestamp
// jitter, a hold at the end of a drag, and a flick back towards the centre.
const SAMPLE_MS=100, MIN_SAMPLE_MS=16, LOOKAHEAD_MS=220;
export function sampleDrag(samples,x,time){
  while(samples.length&&time-samples[0].time>SAMPLE_MS)samples.shift();
  samples.push({x,time});
}
export function cabinetDragDirection(start,end,width,samples=[]){
  if(!start||!end||start.id!==end.id||!(width>0))return 0;
  const dx=end.x-start.x,offset=cabinetOffset(dx,width);
  if(!offset||Math.abs(dx)<Math.abs(end.y-start.y))return 0;
  const first=samples.find(p=>end.time-p.time<=SAMPLE_MS);
  const elapsed=first?end.time-first.time:0;
  const velocity=elapsed>=MIN_SAMPLE_MS?(end.x-first.x)/elapsed*DRAG_FOLLOW:0;
  const projected=offset*velocity>0?offset+velocity*LOOKAHEAD_MS:offset;
  return Math.abs(projected)>=switchDistance(width)?-Math.sign(offset):0;
}

/** How long nothing has to be done on the page before the scene is left to itself, and how long after a hand held the light (ms): it may only have gone to the edge of the page. */
export const IDLE_RESUME_DELAY=1800,HAND_RESUME_DELAY=12000;
/** Whether nobody does anything with a scene that moves: it need not be drawn at a monitor's full rate. */
export function sceneLeftAlone({embedded,reduced,visible,hidden,failed,bookState,dragging,idleFor}){
  return Boolean(embedded&&!reduced&&visible&&!hidden&&!failed&&bookState==='closed'&&!dragging&&idleFor>=IDLE_RESUME_DELAY);
}
/** Whether the light may wander by itself. handHere: a pointer rests on the scene, and the light is where it is; handGoneFor: ms since a hand last placed it.
 * @param {Parameters<typeof sceneLeftAlone>[0] & {handHere: boolean, handGoneFor: number}} scene */
export function idlePlaybackAllowed(scene){
  return sceneLeftAlone(scene)&&!scene.handHere&&scene.handGoneFor>=HAND_RESUME_DELAY;
}

/**
 * A whole number from 0 to 9999 in Chinese numerals, for text set vertically (Arabic digits lie on their side there).
 * zh: 一百零五, 一百一十, 三百八十七; ja: 百五, 百十, 三百八十七. 0 is 〇.
 */
export function kanjiNumber(value,language='zh'){
  const n=Math.max(0,Math.min(9999,Math.round(Number(value)||0)));
  if(n===0)return '〇';
  const D='〇一二三四五六七八九',U=['','十','百','千'],ja=language==='ja';
  let out='',gap=false;
  for(let i=3;i>=0;i--){
    const d=Math.floor(n/10**i)%10;
    if(!d){gap=out!=='';continue;}
    if(gap&&!ja)out+='零';
    gap=false;
    // 十 alone for 10..19 (both languages); in Japanese 百 and 千 also stand without 一.
    const bare=d===1&&i>0&&(ja||(i===1&&out===''));
    out+=(bare?'':D[d])+U[i];
  }
  return out;
}
