import {groundPoint, trailIntensity, project} from './geometry.js';
import {ROLL_OUTLINE} from './plate/box.js';
import {createRenderer, cameraMatrix} from './renderer.js';
import {translate} from '../../data/i18n';
import {progressToward,isTap,onLid,TAP_SLOP_PX,LID_HALF_X,LID_HALF_Z,cabinetDragDirection,sampleDrag,cabinetOffset,switchDistance,idlePlaybackAllowed,sceneLeftAlone,kanjiNumber} from './interaction.js';
import {CABINETS,DEFAULT_CABINET,cabinetFor,adjacentCabinet} from './collection';
import {LANDMARK_STUDIES} from './landmarks.js';
import {viewBox,boxDrop,boxFraction,handOnScreen,clampPan,clampZoom,isZoomed,rubberBand,panLimit,planePoint,anchorPan,dragPan,isDoubleTap,DOUBLE_TAP_MS,ZOOM_STEP} from './view.js';
import {mountBackdrop} from './backdrop.js';
import {roomPicture,roomFlame} from './plate/room-picture.js';
import {WARD_ART} from './ward-art.js';
import {stepDamped} from './plate/spring.js';
import {FEEL} from './feel.js';
import {createSound} from './sound.js';
import {currentSeason,setSeason,setSky} from './plate/season.js';
import {skyMoment,skyAt} from './plate/room-sky.js';
import {seasonOfMonth} from '../../data/events/seasons';
import {tokyoToday} from '../../lib/seasonal-query';
import {candleCatch} from './plate/room.js';
import {AGE_DEFAULT, ageFromSearch, yearsFromAge, hatsuneAge} from './plate/age.js';

// Cabinet timings, distances and feel coefficients: feel.js (one table, read by the expressions below).
/** How often the page looks at the clock for the next pictured Sun or Moon (room-sky.js); the slots last an hour and more. */
const SKY_CHECK_MS=60_000;

/**
 * The cabinet itself: canvas, light, zoom, cabinet changes and the lid. It owns no buttons and no page chrome.
 * The React home drives it through options and the returned controller; the standalone study page wraps it
 * with its own controls (study-chrome.js) through the same controller and onState.
 * @typedef {{language: import('../../types').Lang, night: boolean, paused: boolean, still: boolean, systemReduced: boolean,
 * flat: boolean, failed: boolean, demo: boolean, ground: number, bookState: string, cabinet: typeof CABINETS[number],
 * season: import('../../data/events/seasons').Season|null, seasonStatus: 'idle'|'changing'|'failed'}} BunkoState
 * season: the visitor's choice, null for the season Kyoto is in today. seasonStatus: 'changing' until its plate is on show; 'failed':
 * it did not come, and season is again the choice that is on show.
 */
/**
 * The middle handscroll in the open box, on screen (client px): its axis from the paper's left end to its right end, and the
 * half width of its outline across the axis. The volume unrolls from here (docs/adr/0033). picture: the roll as the box just drew
 * it, cut out and turned level, centred on the axis's middle; its style size is its size on screen.
 * @typedef {{axis: [[number, number], [number, number]], halfWidth: number, picture: HTMLCanvasElement}} RollOnScreen
 */
/**
 * @param {HTMLElement} root element that already holds BUNKO_STAGE
 * @param {{language?: import('../../types').Lang, wardId?: string, night?: boolean, paused?: boolean, garden?: boolean, embedded?: boolean, season?: import('../../data/events/seasons').Season|null,
 * controls?: ()=>Iterable<Element>, onArrive?: (part: 'room'|'engine'|'box')=>void, seen?: Promise<void>, onWardChange?: (ward: string)=>void, onOpenVolume?: (ward: string, roll: RollOnScreen|null)=>void, onState?: (state: BunkoState)=>void}} options
 * garden: the garden outside the window may be heard, from the first press on the page.
 * controls: the page's own controls standing over the stage beside the ward caption; the hand's lamp holds back from them (readOverMist).
 * onArrive: a part of the first view has come, or will not: the room, what draws the box, the box as it will stay. Each is said once.
 * seen: resolves when the visitor can see the stage; the candle is lit then. Without it, at once.
 * onOpenVolume: called once the lid is open, with where the middle roll lies on screen (null when there is no live plate:
 * reduced motion, a still picture or a failed renderer); without it the lid simply stays open until closed again.
 */
export function mountBunko(root,options={}){
/** @param {string} id @returns {HTMLElement} */
const $=id=>/** @type {HTMLElement} */(root.querySelector(`[id="${id}"]`));
let destroyed=false;
const events=new AbortController();
const listen=(target,type,handler,settings={})=>target.addEventListener(type,handler,{...(typeof settings==='boolean'?{capture:settings}:settings),signal:events.signal});
const canvas=/** @type {HTMLCanvasElement} */($('scene'));
let language=options.language??'zh',night=options.night??true,flat=false,paused=options.paused??false,hover=false,visible=true,failed=false;
const media=matchMedia('(prefers-reduced-motion: reduce)');
const still=()=>paused||media.matches;
// Sounds follow the motion: reduced motion skips the moves they meet, so it is silent too.
const sound=createSound();
const cue=(/** @type {keyof typeof import('./sound.js').CUES} */ name)=>{if(!still())sound.play(name);};
let garden=options.garden??false;
/** The garden is heard while its window is in sight and what is in it may move. */
function syncGarden(){
  const inView=visible&&!document.hidden,heard=garden&&inView&&!still()&&bookState!=='reading';
  sound.heed(inView,heard?{season:seasonNow()??'winter',slot:sky[night?'night':'day']}:null);
}
let frame=0,last=0,/** @type {number} */lift=FEEL.liftRest,px=0,py=0,tx=0,ty=0,demoStart=0;
let trails=[];
let bookState='closed',bookProgress=0,bookTarget=0,gesture=null,returnFocus=null;
let cabinet=cabinetFor(options.wardId??DEFAULT_CABINET),switchAnimation=null,updateMesh;
// The season the visitor chose (null: today's in Kyoto), and the choice on show. They differ while the other season's plate is made ready.
let seasonChoice=options.season??null,seasonOnShow=seasonChoice,/** @type {BunkoState['seasonStatus']} */seasonStatus='idle';
const seasonNow=()=>seasonChoice??seasonOfMonth(Number(tokyoToday(new Date()).slice(5,7)))??null;
// Where the Sun and the Moon stand, decided here and nowhere else: the room behind the box and the box are told.
const skyNow=()=>skyAt(skyMoment(typeof location!=='undefined'?location.search:''));
let sky=skyNow();
// A plate made ready beside the one on show (renderer.js prepare): a season chosen, a cabinet further along the track, or both.
let prepare=null,plateReady=false,/** @type {string|null} */goal=null,/** @type {Animation|null} */seasonPass=null;
if(import.meta.env.DEV)window.__kyotoCabinetIds=CABINETS.map(c=>c.id);
let dragOffset=0,dragAnimation=null,kick=0;
// Close-up: current and target zoom/pan; a pinch or pan writes both, the tick eases current toward target.
let zoom=1,zoomTarget=1,panX=0,panY=0,panTX=0,panTY=0,pinch=null,lastTap=null;
/** @type {ReturnType<typeof setTimeout>|number} */
let lidTimer=0;
function cancelTap(){
  clearTimeout(lidTimer);lidTimer=0;lastTap=null;
}
let lastActivity=-Infinity,idlePhase=0,autoPlaying=false;
let handHere=false,lastHand=-Infinity; // a mouse or pen rests on the scene; when a hand last placed the light
// The lid's age in years while it is shown (null: the age it was made with). Two ways to set it, one switch in the era panel
// (template.ts, bottom right, folded in its word until it is wanted):
//   auto    the original: the demonstration runs it once from a lid fresh from the workshop to the Hatsune set's age (plate/age.js
//           hatsuneAge), and the unattended cabinet breathes between the two. The scale's thumb follows.
//   custom  the age by hand (chain-2 V8): moving the scale, or turning 自動 off, holds an age; the demonstration and the breathing no longer
//           change it. Turning 自動 on hands the age back and runs the demonstration once.
// The scale starts where the plate does (?years, ?age, else AGE_DEFAULT). A URL age past the Hatsune set's (?age=1, ?years=1000)
// stretches the scale to reach it, so the scale and the lid always show the same age (chain-3 P2). A debugging URL: ?age=1 reads as
// about 3100 years (plate/age.js yearsFromAge stops just short of 1), and the demonstration still runs only to the Hatsune set's age.
const HATSUNE_NOW=hatsuneAge();let years=null;
const startYears=Math.round(yearsFromAge(typeof location!=='undefined'?ageFromSearch(location.search):AGE_DEFAULT));
let manualYears=null,eraLanguage=null;
const ERA_TICK_YEARS=100; // one tick on the scale a century
const eraPanel=$('era-panel'),era=$('era'),eraRange=/** @type {HTMLInputElement} */($('era-range')),eraMax=Math.max(HATSUNE_NOW,startYears);
eraRange.max=String(eraMax);eraRange.value=String(startYears);eraRange.style.setProperty('--era-tick',`${ERA_TICK_YEARS/eraMax*100}%`);
const syncEra=()=>{
  if(eraLanguage!==language){
    eraLanguage=language;
    for(const [id,key] of [['era-kicker','bunko_age_kicker'],['era-new','bunko_age_new'],['era-old','bunko_age_old'],['era-auto','bunko_age_auto']])$(id).textContent=translate(key,language);
    eraRange.setAttribute('aria-label',translate('bunko_age',language));
  }
  const shown=Math.round(years??startYears),manual=manualYears!==null,text=`${kanjiNumber(shown,language)}年`;
  if(era.textContent!==text){era.textContent=text;eraRange.setAttribute('aria-valuetext',text);}
  if(eraRange.value!==String(shown))eraRange.value=String(shown);
  const mode=manual?'custom':'auto';
  if(eraPanel.dataset.mode!==mode){eraPanel.dataset.mode=mode;$('era-auto').setAttribute('aria-pressed',String(!manual));}
};syncEra();
/** The demonstration ends: by itself after demoDurationSec, or when the age slider takes over. */
function endDemo(){demoStart=0;hover=false;tx=ty=0;notify();}
let projection,render,dispose,poke,paintGhost=null;
const backdrop=mountBackdrop($('stage'),{night,motion:!still(),wardId:cabinet.id,season:seasonNow(),sky,picture:roomPicture,flame:roomFlame,onSettled:()=>schedule()});
// The cabinets either side of this one stand on the same track. Each is a still picture of that cabinet at rest,
// drawn by the same renderer and kept until the cabinet changes; it travels with the box and becomes the box.
// (With the still picture of plate/static-plate.js the neighbours simply carry their own pictures.)
const ghosts=options.embedded?[-1,1].map(side=>{
  const ghost=document.createElement('canvas');ghost.className='neighbour';ghost.setAttribute('aria-hidden','true');ghost.dataset.side=String(side);
  canvas.before(ghost);return ghost;
}):[];
let ghostAnimations=[],/** @type {Animation[]} */fadeAnimations=[],ghostsStale=true,/** @type {ReturnType<typeof setTimeout>|number} */ghostTimer=0,drawNeighbour=null;
const spacing=()=>canvas.clientWidth*FEEL.trackSpacingRatio;
const neighbourOpacity=(ghost,x)=>ghost.dataset.ward?Math.min(FEEL.neighbourOpacity,Math.abs(x)/FEEL.neighbourFadePx):0;
/**
 * How much of a picture's right edge fades out (px) when it stands `x` px along from the stage. The box's shadow by candlelight runs on past its picture, and
 * where the picture ends shows as soon as it stands left of the stage's edge. The fade grows out of that edge, so nothing jumps as a box comes to rest, and stops at the box.
 */
function edgeFade(x){
  if(x>=0||!projection)return 0;
  const boxRight=Math.max(...[-1,1].flatMap(sx=>[-1,1].map(sz=>project(projection,[sx*LID_HALF_X,0,sz*LID_HALF_Z])[0])));
  return Math.min(-x,Math.max(0,(1-boxRight)/2*canvas.clientWidth));
}
/** @param {HTMLElement} picture @param {number} x */
function fadeEdge(picture,x){
  const width=edgeFade(x);
  picture.toggleAttribute('data-edge-fades',width>0);
  if(width)picture.style.setProperty('--edge-fade',`${width}px`);else picture.style.removeProperty('--edge-fade');
}
/** Puts the box and its neighbours at `offset` px along the track. */
function placeTrack(offset){
  for(const a of [...ghostAnimations,...fadeAnimations])a.cancel();ghostAnimations=[];fadeAnimations=[];
  canvas.style.transform=offset?`translateX(${offset}px)`:'';fadeEdge(canvas,offset);
  for(const ghost of ghosts){
    ghost.style.transform=`translateX(${Number(ghost.dataset.side)*spacing()+offset}px)`;
    ghost.style.opacity=String(neighbourOpacity(ghost,offset));fadeEdge(ghost,Number(ghost.dataset.side)*spacing()+offset);
  }
}
/** Points along a slide at which the fade of the edges is worked out. */
const FADE_SAMPLES=16;
/** Moves the whole track from one offset to another; resolves with the box's own animation. */
function slide(from,to,duration,rebound=false){
  // Sample one spring for the whole track. Seven radians leave <1% amplitude.
  const travel=[from];
  if(rebound){
    const sampleHz=60,seconds=duration/1000,omega=7/seconds;
    const steps=Math.ceil(seconds*sampleHz),s={x:from,v:0};
    for(let i=1;i<steps;i++)travel.push(stepDamped(s,to,omega,FEEL.returnDamping,seconds/steps).x);
  }
  travel.push(to);
  // The fade follows the distance only so far: a straight slide is sampled for it.
  const path=rebound?travel:Array.from({length:FADE_SAMPLES+1},(_,i)=>from+(to-from)*i/FADE_SAMPLES);
  const gap=spacing(),/** @type {KeyframeAnimationOptions} */timing={duration,easing:rebound?'linear':'cubic-bezier(.3,.7,.2,1)',fill:'forwards'};
  for(const a of [...ghostAnimations,...fadeAnimations])a.cancel();
  // Apart from the movement: a browser moves a picture by the graphics card alone only while nothing else is in the same animation.
  fadeAnimations=[canvas,...ghosts].flatMap(picture=>{
    const at=Number(picture.dataset.side??0)*gap,widths=path.map(x=>edgeFade(at+x));
    if(typeof picture.animate!=='function'||!widths.some(Boolean))return [];
    picture.toggleAttribute('data-edge-fades',true);
    const fade=picture.animate(widths.map(width=>({'--edge-fade':`${width}px`})),timing);
    fade.finished.then(()=>{if(fadeAnimations.includes(fade)){fade.cancel();fadeEdge(picture,at+to);}},()=>{});
    return [fade];
  });
  ghostAnimations=ghosts.filter(ghost=>typeof ghost.animate==='function').map(ghost=>{
    const at=Number(ghost.dataset.side)*gap;
    return ghost.animate(travel.map(x=>({transform:'translateX('+(at+x)+'px)',opacity:neighbourOpacity(ghost,x)})),timing);
  });
  return canvas.animate(travel.map(x=>({transform:'translateX('+x+'px)'})),timing);
}
function snapshotNeighbours(){
  if(seasonStatus==='changing')return; // theirs are still last season's
  ghostsStale=false;
  if(!ghosts.length||!drawNeighbour||failed||!canvas.width)return;
  const own=cabinet.id;
  if(paintGhost){
    let still=false;
    for(const ghost of ghosts){const ward=adjacentCabinet(own,Number(ghost.dataset.side)).id;if(paintGhost(ghost,ward)){still=true;ghost.dataset.ward=ward;ghost.dataset.plate='true';}}
    if(still)return;
  }
  // A neighbour is drawn only once the renderer has built and compiled it in the background; until then the pictures stay
  // stale (the renderer calls back when one is ready) and a switch fades instead of sliding (changeCabinet).
  let drawn=0;
  for(const ghost of ghosts){
    const ward=adjacentCabinet(own,Number(ghost.dataset.side)).id,ctx=ghost.getContext('2d');
    if(!ctx)continue;
    if(!drawNeighbour(ward,{time:performance.now(),moving:false,still:true,flat,night,ground,lift:FEEL.liftStill,opening:0,px:0,py:0,zoom:1,panX:0,panY:0,trails:[],presence:0,years})){ghostsStale=true;continue;}
    // Same task as the draw: the WebGL canvas still holds the frame.
    ghost.width=canvas.width;ghost.height=canvas.height;ctx.drawImage(canvas,0,0);ghost.dataset.ward=ward;ghost.dataset.plate='true';drawn++;
  }
  if(drawn)render?.(performance.now(),false);
}
/** The neighbours' pictures are out of date (another cabinet, another light, another size): hide them and redraw soon. */
function queueSnapshot(){
  ghostsStale=true;for(const ghost of ghosts)delete ghost.dataset.ward;
  clearTimeout(ghostTimer);
  ghostTimer=setTimeout(()=>{if(!destroyed&&ghostsStale&&bookState==='closed'&&!gesture)snapshotNeighbours();},FEEL.settleMs);
}
// The unseen track made faintly visible: one cut-gold tick per cabinet, and a light that travels with the box.
const track=$('track'),trackLight=document.createElement('b');
const ticks=CABINETS.map((_,i)=>{const tick=document.createElement('i');tick.style.left=`calc(var(--step)*${i+.5})`;track?.append(tick);return tick;});
track?.append(trackLight);
let armed=0;
/** offset: how far the box has been pulled from rest, px. Past the switch distance the next cabinet's tick answers. */
function syncTrack(offset=0){
  if(!track)return;
  const index=CABINETS.indexOf(cabinet),reach=switchDistance(canvas.clientWidth)||1,pull=Math.max(-FEEL.trackPullMax,Math.min(FEEL.trackPullMax,offset/reach));
  const next=offset&&Math.abs(offset)>=reach?-Math.sign(offset):0,target=(index+next+CABINETS.length)%CABINETS.length;
  ticks.forEach((tick,i)=>{tick.dataset.current=String(i===index);tick.dataset.armed=String(Boolean(next)&&i===target);});
  track.style.setProperty('--at',(index-pull).toFixed(3));track.dataset.dragging=String(Boolean(offset));
  if(next===armed)return;
  armed=next;canvas.dataset.armed=String(next);
  // Crossing the threshold is felt: the box checks for an instant and, where the device can, the hand feels a tick.
  canvas.style.scale=next&&!still()?String(FEEL.armedScale):'';
  if(next&&!still())navigator.vibrate?.(FEEL.armedVibrateMs);
  if(next)cue('armed');
}
function syncNight(){root.classList.toggle('night',night);}
// The candle is lit when the night begins: on arrival once the box is there to be seen, and whenever the page turns to night.
/** When it was lit (performance.now()); Infinity: not yet, the box's picture is still to come or not to be seen; null: it has been burning. */
let lit=night&&!still()?Infinity:null,seen=!options.seen;
void options.seen?.then(()=>{seen=true;schedule();});
const burnAt=time=>!night||still()||lit===null?1:lit===Infinity?0:candleCatch(time-lit);
/** The light of this frame on what the renderer does not draw: the room, and the still picture. The picture was taken by full candlelight. */
function syncBurn(burn){
  backdrop.setBurn(burn);
  canvas.style.filter=burn<1&&canvas.dataset.renderer!=='three'?`brightness(${(.16+.84*burn**.4545).toFixed(3)})`:'';
  if(burn===1&&lit!==Infinity)lit=null;
}
syncBurn(burnAt(0));
function syncBackdrop(){const stage=$('stage'),w=stage.clientWidth,h=stage.clientHeight;if(w&&h)backdrop.resize(w,h,readOverMist());}
/**
 * Where the stage's words and controls stand at full view, for the hand's lamp to hold back from (plate/ground-shadow.js): the caption with the page's controls beside it as one box (its own width
 * changes with ward and language, theirs does not), and the era panel. The close-up moves both, so it is lifted while they are measured.
 */
function readOverMist(){
  const {zoomed}=canvas.dataset,origin=$('stage').getBoundingClientRect();canvas.dataset.zoomed='false';
  const boxes=[[root.querySelector('.stage-caption'),...options.controls?.()??[]],[eraPanel]].map(group=>{
    const rects=group.map(element=>element.getBoundingClientRect()).filter(rect=>rect.width);
    return {left:Math.min(...rects.map(r=>r.left))-origin.left,right:Math.max(...rects.map(r=>r.right))-origin.left,top:Math.min(...rects.map(r=>r.top))-origin.top,bottom:Math.max(...rects.map(r=>r.bottom))-origin.top};
  }).filter(box=>box.right>box.left);
  if(zoomed===undefined)delete canvas.dataset.zoomed;else canvas.dataset.zoomed=zoomed;
  return boxes;
}
/** @returns {BunkoState} */
const snapshot=()=>({language,night,paused,still:still(),systemReduced:media.matches,flat,failed,demo:Boolean(demoStart),ground,bookState,cabinet,season:seasonChoice,seasonStatus});
const notify=()=>{if(!destroyed)options.onState?.(snapshot());};
function syncCabinet(){
  const name=cabinet.names[language];
  // Which of the eleven it is, is heard and not shown: the arrows and the list say it to the eye.
  const nth=document.createElement('span');nth.className='sr-only';nth.textContent=` · ${String(CABINETS.indexOf(cabinet)+1).padStart(2,'0')} / ${CABINETS.length}`;
  $('cabinet-context').replaceChildren(name,nth);
  $('cabinet-place').textContent=cabinet.landmark.oldName[language];
  $('cabinet-landmark').textContent=LANDMARK_STUDIES[cabinet.id][language];
  $('cabinet-verse').textContent=WARD_ART[cabinet.id].verse[language];
  canvas.setAttribute('aria-label',translate(options.embedded?'bunko_canvas_home':'bunko_canvas_study',language).replace('{name}',name));
  canvas.dataset.ward=cabinet.id;
  syncTrack(dragOffset);
}
/** Makes the chosen season (and the cabinet asked for) ready; tick puts it up once the lid is shut and no hand is on the box. */
async function makeReady(){
  plateReady=false;
  if(!prepare)return;
  try{if(!await prepare(seasonNow(),goal??undefined)||destroyed)return;}
  catch(error){
    if(destroyed)return;
    console.warn('The plate could not be made ready:',error);
    if(seasonChoice!==seasonOnShow){seasonChoice=seasonOnShow;seasonStatus='failed';backdrop.setSeason(seasonNow());syncGarden();notify();}
    if(!goal)return; // a cabinet is opened all the same, built on the spot
  }
  plateReady=true;schedule();
}
/** @param {import('../../data/events/seasons').Season|null} choice */
function chooseSeason(choice){
  if(choice===seasonChoice)return;
  seasonChoice=choice;seasonStatus='changing';notify();
  backdrop.setSeason(seasonNow());syncGarden(); // answer at once; the plate follows when it is ready
  queueSnapshot();
  void makeReady();
}
/** Straight to any cabinet; its plate is built in steps first, so the page does not stall on it. @param {string} id */
function goTo(id){
  goal=null; // the last one asked for counts
  if(bookState==='closed'){
    const near=[-1,1].find(direction=>adjacentCabinet(cabinet.id,direction).id===id);
    if(near){void changeCabinet(near);return;}
  }
  if(bookState==='switching'||bookState==='closed'&&id!==cabinet.id){goal=id;void makeReady();return;}
  options.onWardChange?.(cabinet.id); // it stays, or the lid is already opening
}
/** The plate made ready goes up: another cabinet as a cabinet does, the same one in another season under a veil that is drawn aside. */
function putUpReady(){
  plateReady=false;
  if(goal===cabinet.id){goal=null;options.onWardChange?.(cabinet.id);} // a switch under way brought it
  if(goal){void changeCabinet(CABINETS.findIndex(c=>c.id===goal)>CABINETS.indexOf(cabinet)?1:-1,undefined,0,cabinetFor(goal));return;}
  const veil=lidVeil();
  updateMesh?.();render?.(performance.now(),false);
  settleSeason();queueSnapshot();
  if(!veil)return;
  canvas.after(veil);
  const pass=seasonPass=veil.animate([{maskPosition:'0% 0'},{maskPosition:'100% 0'}],{duration:FEEL.seasonPassMs,easing:'ease-in-out',fill:'forwards'});
  void pass.finished.catch(()=>{}).then(()=>veil.remove());
}
/** The veil lies where the box rests: it is gone as soon as the box moves. */
const endSeasonPass=()=>{seasonPass?.finish();seasonPass=null;};
/** The plate on show is of the season chosen. */
function settleSeason(){
  seasonOnShow=seasonChoice;
  if(seasonStatus==='changing'){seasonStatus='idle';notify();}
}
/** The lid as it is drawn now, to lay over the next one; null when nothing should move. */
function lidVeil(){
  endSeasonPass();
  if(still()||!render||!projection||typeof canvas.animate!=='function')return null;
  const veil=document.createElement('canvas'),ctx=veil.getContext('2d');
  if(!ctx)return null;
  render(performance.now(),false); // the drawing buffer is only readable in the task that drew it
  veil.width=canvas.width;veil.height=canvas.height;ctx.drawImage(canvas,0,0);
  const {backgroundImage,backgroundSize,backgroundPosition,backgroundRepeat}=canvas.style; // the still picture
  // Only the lid changes; the box and its half-clear shadow would show twice.
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>project(projection,[x*LID_HALF_X,0,z*LID_HALF_Z])).map(([x,y])=>`${(x+1)*50}% ${(1-y)*50}%`);
  Object.assign(veil.style,{backgroundImage,backgroundSize,backgroundPosition,backgroundRepeat,clipPath:`polygon(${corners})`});
  veil.className='season-veil';veil.setAttribute('aria-hidden','true');
  return veil;
}
/** @param {number} direction @param {HTMLElement} [focusTarget] @param {number} [fromOffset] @param {typeof CABINETS[number]} [to] the cabinet to change to; without one, the next in that direction */
async function changeCabinet(direction,focusTarget=/** @type {HTMLElement} */(document.activeElement),fromOffset=0,to=undefined){
  if(bookState!=='closed')return;
  goal=null;endSeasonPass();
  resetZoom(true);
  dragAnimation?.cancel();placeTrack(0);dragOffset=0;canvas.dataset.dragging='false';syncTrack(0);
  bookState='switching';demoStart=0;trails=[];gesture=null;hover=handHere=false;lastHand=-Infinity;tx=ty=px=py=0;syncBook();
  const animate=async frames=>{
    if(still())return;
    switchAnimation=canvas.animate(frames,{duration:FEEL.switchFadeMs,easing:'ease-in-out',fill:'forwards'});
    await switchAnimation.finished.catch(()=>{});
  };
  const distance=options.embedded?Math.max(FEEL.switchFadeMinPx,canvas.clientWidth*FEEL.switchFadeWidthRatio):FEEL.switchFadeStudyPx;
  // On the home the whole track slides and the neighbour arrives as itself; elsewhere the box fades out and in.
  if(ghosts.length&&ghostsStale)snapshotNeighbours();
  // The neighbours' pictures not ready (a switch soon after the last one), or a cabinet that is no neighbour: the box fades out and in instead of sliding.
  const together=Boolean(!to&&ghosts.length&&!ghostsStale&&!still()&&render&&typeof canvas.animate==='function');
  if(together){
    const gap=spacing();
    switchAnimation=slide(fromOffset,-direction*gap,FEEL.slideBaseMs+FEEL.slideExtraMs*(1-Math.min(1,Math.abs(fromOffset)/gap)));
    await switchAnimation.finished.catch(()=>{});
  }else await animate([{opacity:1,transform:`translateX(${fromOffset}px)`},{opacity:0,transform:`translateX(${-direction*Math.max(distance,Math.abs(fromOffset))}px)`}]);
  if(destroyed)return;
  cabinet=to??adjacentCabinet(cabinet.id,direction);kick=still()?0:direction;options.onWardChange?.(cabinet.id);updateMesh?.();backdrop.setWard(cabinet.id);
  if(currentSeason()===seasonNow())settleSeason(); // built in the season asked for, ahead of makeReady
  lift=flat?FEEL.liftFlat:still()?FEEL.liftStill:1;
  // Commit the new mesh before its label is revealed, even when a quiet tab defers RAF.
  render?.(performance.now(),false);syncCabinet();schedule();
  switchAnimation?.cancel();
  // The new cabinet is drawn in the box's own canvas in the same task the track snaps back: nothing is seen to jump.
  if(together)placeTrack(0);
  else await animate([{opacity:0,transform:`translateX(${direction*distance}px)`},{opacity:1,transform:'translateX(0)'}]);
  queueSnapshot();
  if(destroyed)return;
  switchAnimation?.cancel();switchAnimation=null;bookState='closed';
  // A deliberate selection starts the new scene immediately; later input still takes control.
  lastActivity=-Infinity;syncBook();schedule();
  // A control that asked for the change was disabled meanwhile; hand its focus back.
  if(focusTarget?.focus&&focusTarget!==canvas&&root.contains(focusTarget))focusTarget.focus({preventScroll:true});
}
function syncLanguage(){
  root.lang=language==='zh'?'zh-Hant':'ja';
  $('loading').textContent=translate(failed?'bunko_failed':'bunko_loading',language);
  $('zoom-reset-label').textContent=translate('bunko_zoom_reset',language);
  syncEra();syncCabinet();notify();
}
/** A volume is unrolling over the page that holds the box (ADR 0033 keeps that page mounted and inert underneath). */
const coveredByVolume=()=>Boolean(root.closest('[inert]'));
function schedule(){if(!destroyed&&!frame&&visible&&!document.hidden&&render)frame=requestAnimationFrame(tick);}
function activity(){
  if(!options.embedded)return;
  lastActivity=performance.now();autoPlaying=false;canvas.dataset.autoplay='false';schedule();
}
if(options.embedded)for(const type of ['pointerdown','pointermove','keydown','wheel'])listen(document,type,activity,{capture:true,passive:true});
function tick(time){
  frame=0;
  if(!visible||document.hidden)return;
  const scene={embedded:options.embedded,reduced:still(),visible,hidden:document.hidden,failed,bookState,dragging:Boolean(gesture),idleFor:time-lastActivity};
  autoPlaying=idlePlaybackAllowed({...scene,handHere,handGoneFor:time-lastHand});
  if(sceneLeftAlone(scene)&&time-last<1000/FEEL.idleFps){schedule();return;}
  const dt=Math.min(FEEL.dtMaxMs,time-last||FEEL.dtDefaultMs);last=time;
  if(autoPlaying){
    idlePhase+=dt/1000;
    tx=Math.sin(idlePhase*FEEL.sweepFreqX)*FEEL.sweepAmpX;ty=Math.cos(idlePhase*FEEL.sweepFreqY)*FEEL.sweepAmpY;
    addTrail(tx*FEEL.sweepTrailScaleX,ty*FEEL.sweepTrailScaleY,time);
  }
  if(demoStart){
    const t=(time-demoStart)/1000;
    if(t>FEEL.demoDurationSec||still())endDemo();
    else{tx=Math.sin(t*FEEL.sweepFreqX)*FEEL.sweepAmpX;ty=Math.cos(t*FEEL.sweepFreqY)*FEEL.sweepAmpY;addTrail(tx*FEEL.sweepTrailScaleX,ty*FEEL.sweepTrailScaleY,time);}
  }
  years=manualYears!==null?manualYears:demoStart?Math.min(1,(time-demoStart)/FEEL.demoAgeMs)*HATSUNE_NOW:autoPlaying?HATSUNE_NOW*(.5-.5*Math.cos(idlePhase*FEEL.idleAgeFreq)):null;syncEra();
  bookProgress=progressToward(bookProgress,bookTarget,dt,still());
  // The roll leaves as soon as the lid is out of its way; with no volume to hand over to, the lid opens all the way first.
  if(bookState==='opening'&&bookProgress>=(options.onOpenVolume?FEEL.handOverAt:1))enterReading();
  if(destroyed)return;
  if(plateReady&&bookState==='closed'&&!gesture)putUpReady();
  if(bookProgress===0&&bookState==='closing'){bookState='closed';syncBook();cue('close');returnFocus?.focus({preventScroll:true});}
  const target=flat?FEEL.liftFlat:still()?FEEL.liftStill:autoPlaying?FEEL.liftEmbedded+Math.sin(idlePhase*FEEL.idleLiftFreq)*FEEL.idleLiftAmp:(hover||demoStart||bookState==='switching')?1:options.embedded?FEEL.liftEmbedded:FEEL.liftRest;
  const ease=1-Math.exp(-dt/FEEL.lightEaseMs);
  lift=still()?target:lift+(target-lift)*ease;
  // Motion off stops what moves by itself. The light is the hand's own and keeps following it.
  px+=(tx-px)*ease;py+=(ty-py)*ease;
  if(Math.abs(target-lift)<FEEL.easeSnapEpsilon)lift=target;
  if(Math.abs(tx-px)<FEEL.easeSnapEpsilon)px=tx;if(Math.abs(ty-py)<FEEL.easeSnapEpsilon)py=ty;
  if(!pinch&&!gesture?.panning){
    const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);[panTX,panTY]=clampPan(aspect,zoomTarget,panTX,panTY);
    const zEase=still()?1:1-Math.exp(-dt/FEEL.zoomEaseMs);
    zoom+=(zoomTarget-zoom)*zEase;panX+=(panTX-panX)*zEase;panY+=(panTY-panY)*zEase;
    if(Math.abs(zoomTarget-zoom)<FEEL.easeSnapEpsilon)zoom=zoomTarget;if(Math.abs(panTX-panX)<FEEL.panSnapEpsilon)panX=panTX;if(Math.abs(panTY-panY)<FEEL.panSnapEpsilon)panY=panTY;
  }
  syncZoomUi();
  trails=trails.filter(p=>trailIntensity(p.time,time)>0);
  render(time,Boolean(autoPlaying||demoStart||trails.length));sayArrived();
  canvas.dataset.autoplay=String(autoPlaying);canvas.dataset.hand=String(hover);canvas.dataset.idlePhase=idlePhase.toFixed(3);
  canvas.dataset.bookState=bookState;canvas.dataset.opening=bookProgress.toFixed(3);
  canvas.dataset.mode=flat?'flat':'relief';canvas.dataset.lift=lift.toFixed(3);canvas.dataset.trails=String(trails.length);canvas.dataset.still=String(still());canvas.dataset.zoom=zoom.toFixed(3);canvas.dataset.pan=`${panX.toFixed(1)},${panY.toFixed(1)}`;
  // Under a volume the box is only glimpsed around the unrolling clip: the light's ease stops where it is (at FEEL.lightEaseMs
  // it runs on for over a second: a full WebGL draw and a forced layout every frame of the unroll). The roll stays in the box until
  // the volume that carries its picture is there, so the box draws on until then; this frame has just drawn it without the roll.
  // The lid itself comes to rest: it would be seen hanging where it was cut short.
  if(bookProgress!==bookTarget||lit!==null||(rollTaken||zoom!==zoomTarget||panX!==panTX||panY!==panTY||demoStart||trails.length||lift!==target||px!==tx||py!==ty||rendererAnimating()||(options.embedded&&!still()&&bookState==='closed'))&&!coveredByVolume())schedule();
}
function addTrail(x,y,time=performance.now()){
  if(flat||bookState!=='closed'||!projection)return;
  const [wx,wz]=groundPoint(projection,...handOnScreen(aspectNow(),x,y));
  if(Math.abs(wx)>LID_HALF_X-FEEL.trailInset||Math.abs(wz)>LID_HALF_Z-FEEL.trailInset)return;
  const previous=trails.at(-1);
  if(previous&&Math.hypot(wx-previous.x,wz-previous.z)<FEEL.trailMinStep)return;
  trails.push({x:wx,z:wz,time});if(trails.length>FEEL.trailMaxPoints)trails.shift();
}
function point(e){
  if(bookState!=='closed')return;
  if(pinch){movePinch(e);return;}
  if(gesture&&gesture.id!==e.pointerId)return;
  if(gesture?.panning){movePan(e);return;}
  if(gesture&&!gesture.moved&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>TAP_SLOP_PX){
    gesture.moved=true;endSeasonPass();
    if(ghostsStale)snapshotNeighbours(); // a drag shows them; a tap must not wait for them
  }
  canvas.dataset.pointerType=e.pointerType;handHere=e.pointerType!=='touch'; // a finger that lifts is gone
  if(handHere){lastHand=performance.now();hover=true;} // not only as it enters: a change of ward or of focus lets go of a hand that never left
  if(options.embedded&&gesture?.moved){
    sampleDrag(gesture.samples,e.clientX,e.timeStamp);
    // The box trails the finger along its unseen track; the light below still follows the finger itself.
    dragOffset=still()?0:cabinetOffset(e.clientX-gesture.x,canvas.clientWidth);
    placeTrack(dragOffset);canvas.dataset.dragging=String(Boolean(dragOffset));syncTrack(dragOffset);
  }
  const r=canvas.getBoundingClientRect();tx=Math.max(-1,Math.min(1,(e.clientX-r.left)/r.width*2-1));ty=Math.max(-1,Math.min(1,(e.clientY-r.top)/r.height*2-1))-boxDrop(aspectNow());
  addTrail(tx,ty);schedule();
}
function demo(){if(still()||failed||bookState!=='closed')return;flat=false;demoStart=performance.now();notify();schedule();}
function setFlat(value){flat=Boolean(value);if(flat){demoStart=0;trails=[];}notify();schedule();}
function setGround(value){ground=value;notify();schedule();}
function syncBook(){
  syncGarden();
  backdrop.setMotion(!still()&&(bookState==='closed'||bookState==='switching'));
  $('stage').dataset.bookState=bookState;
  canvas.setAttribute('aria-expanded',String(['opening','reading'].includes(bookState)));
  canvas.setAttribute('aria-disabled',String(!['closed','reading'].includes(bookState)));
  notify();
}
/** Where the middle roll lies on screen, from the plate's live projection (the box rests level once open); null without one. */
function rollOnScreen(){
  if(!projection||failed||still()||!live())return null;
  const r=canvas.getBoundingClientRect(),{y,z,radius,paper}=ROLL_OUTLINE;
  const screen=p=>{const [nx,ny]=project(projection,p);return /** @type {[number,number]} */([r.left+(nx+1)/2*r.width,r.top+(1-ny)/2*r.height]);};
  const axis=/** @type {[[number,number],[number,number]]} */(paper.map(x=>screen([x,y,z])));
  const [[ax,ay],[bx,by]]=axis,len=Math.hypot(bx-ax,by-ay)||1;
  // The outline's half width: the furthest the rim gets from the axis line, across it.
  const rim=paper.flatMap(x=>[[x,y+radius,z],[x,y-radius,z],[x,y,z+radius],[x,y,z-radius]]).map(screen);
  const halfWidth=Math.max(...rim.map(([px,py])=>Math.abs((px-ax)*(by-ay)-(py-ay)*(bx-ax))/len));
  return {axis,halfWidth,picture:rollPicture(screen,axis,r)};
}
/**
 * Cuts the middle roll out of the box's own picture, so what leaves the box is the thing that lay in it, in the same light.
 * @param {(p: number[]) => [number, number]} screen plate point to client px
 * @param {[[number, number], [number, number]]} axis
 * @param {DOMRect} r the box canvas on screen
 */
function rollPicture(screen,axis,r){
  const {y,z,radius,lift,rod,rodRadius,paper}=ROLL_OUTLINE;
  const turns=Array.from({length:32},(_,i)=>i/32*2*Math.PI);
  // A cylinder's outline on screen is the hull of its two end circles: the furthest rim point in each direction.
  const outline=(ends,radius)=>{
    const rim=ends.flatMap(x=>turns.map(a=>screen([x,y+radius*Math.cos(a),z+radius*Math.sin(a)])));
    return turns.map(a=>rim.reduce((far,p)=>(p[0]-far[0])*Math.cos(a)+(p[1]-far[1])*Math.sin(a)>0?p:far));
  };
  const shapes=[outline(paper,radius+lift),outline(rod,rodRadius)];
  const [a,b]=axis[0][0]<axis[1][0]?axis:[axis[1],axis[0]],cx=(a[0]+b[0])/2,cy=(a[1]+b[1])/2,angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
  const along=shapes.flat().map(([px,py])=>Math.abs((px-cx)*Math.cos(angle)+(py-cy)*Math.sin(angle)));
  const across=shapes.flat().map(([px,py])=>Math.abs((py-cy)*Math.cos(angle)-(px-cx)*Math.sin(angle)));
  const width=2*Math.ceil(Math.max(...along)+1),height=2*Math.ceil(Math.max(...across)+1),density=canvas.width/r.width;
  const picture=document.createElement('canvas');
  picture.width=Math.round(width*density);picture.height=Math.round(height*density);
  picture.style.width=`${width}px`;picture.style.height=`${height}px`;
  const ctx=picture.getContext('2d');
  if(ctx){
    ctx.scale(density,density);ctx.translate(width/2,height/2);ctx.rotate(-angle);ctx.translate(-cx,-cy);
    ctx.beginPath();
    for(const shape of shapes){shape.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.closePath();}
    ctx.clip();
    // The drawing buffer is only readable in the task that drew it. The roll in front of this one would be in the picture: it is cut from a frame without the others, which is drawn over at once.
    rollAlone=true;render(performance.now(),false);ctx.drawImage(canvas,r.left,r.top,r.width,r.height);
    rollAlone=false;render(performance.now(),false);
  }
  return picture;
}
/** The middle roll is on its way out: drawn in the box until the volume that carries its picture covers the page. */
let rollTaken=false,rollAlone=false;
function enterReading(){
  bookState='reading';syncBook();
  if(!options.onOpenVolume)return;
  const roll=rollOnScreen();
  rollTaken=Boolean(roll);
  options.onOpenVolume(cabinet.id,roll);
}
function openBook(trigger){
  if(bookState!=='closed')return;
  resetZoom();endSeasonPass();
  if(trigger&&trigger===document.activeElement&&trigger!==canvas)canvas.focus({preventScroll:true}); // the button goes while the lid moves; Enter and Escape on the box still answer
  returnFocus=trigger;bookState='opening';bookTarget=1;demoStart=0;trails=[];tx=ty=0;
  syncBook();
  // shortcut: timed for a full opening from shut; reopening a half-closed lid comes sooner, the whoosh stays on its middle.
  if(!failed)cue('open');
  if(still()||failed||!live()){bookProgress=1;enterReading();}
  schedule();
}
/** Whether the lid is drawn moving; the still picture's does not. */
const live=()=>canvas.dataset.renderer==='three';
/** The second press of a double tap: the lid that had begun to rise goes down again, and the box is zoomed as by any double tap. */
function takeBackLid(){sound.stop();bookState='closed';bookTarget=0;syncBook();schedule();}
function closeBook(){
  if(bookState==='closed'||bookState==='closing')return;
  rollTaken=false;bookState='closing';bookTarget=0;syncBook();
  if(still()||failed){bookProgress=0;bookState='closed';syncBook();returnFocus?.focus({preventScroll:true});}
  schedule();
}
// Not while the page holding the box is inert: a volume is unrolling over it and Escape belongs to the volume.
listen(document,'keydown',e=>{if(e.key==='Escape'&&!coveredByVolume()&&['opening','reading'].includes(bookState)){e.preventDefault();closeBook();}});
function save(){
  if(!render)return;
  // Export the same visible scene at its current size; no separate evidence renderer.
  render(performance.now(),Boolean(demoStart||trails.length));
  const output=document.createElement('canvas');output.width=canvas.width;output.height=canvas.height;
  const ctx=output.getContext('2d');if(!ctx)return;
  backdrop.compose(ctx,output.width,output.height);ctx.drawImage(canvas,0,0);
  output.toBlob(blob=>{
    if(!blob||destroyed)return;
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`${cabinet.id.slice(2).toLowerCase()}-${flat?'flat':'relief'}-${ground}-${night?'night':'day'}.png`;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),FEEL.exportRevokeMs);
  },'image/png');
}
function syncMotion(){
  root.classList.toggle('reduce-motion',still());
  if(still()){demoStart=0;trails=[];tx=ty=0;switchAnimation?.finish();dragAnimation?.cancel();endSeasonPass();placeTrack(0);dragOffset=0;syncTrack(0);}
  syncBook();schedule();
}
listen(media,'change',syncMotion);
let ground=1;
listen(canvas,'pointerenter',e=>{if(e.pointerType!=='touch'){hover=true;point(e);}});
listen(canvas,'pointermove',point);
// Two fingers on the cabinet are a pinch: zoom the cabinet, never the page, never a tap or cabinet drag.
// Until every finger lifts, no touch may open the lid or change the cabinet.
const touches=new Map();let multiTouch=false;
const frac=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height];};
const aspectNow=()=>canvas.clientWidth/Math.max(1,canvas.clientHeight);
function setZoom(next,fx=.5,fy=.5,instant=false){
  cancelTap();endSeasonPass();
  const aspect=aspectNow(),z=clampZoom(next),anchor=planePoint(aspect,zoomTarget,panTX,panTY,fx,fy);
  zoomTarget=z;[panTX,panTY]=clampPan(aspect,z,...anchorPan(aspect,z,anchor,fx,fy));
  if(instant||still()){zoom=zoomTarget;panX=panTX;panY=panTY;}
  syncZoomUi();schedule();
}
function resetZoom(instant=false){cancelTap();pinch=null;zoomTarget=1;panTX=panTY=0;if(instant||still()){zoom=1;panX=panY=0;}syncZoomUi();schedule();}
function syncZoomUi(){
  const zoomed=isZoomed(zoomTarget)||Boolean(pinch);
  // Close-up owns every touch on the canvas; at full view the page may still scroll vertically.
  canvas.style.touchAction=zoomed||options.embedded?'none':'';canvas.dataset.zoomed=String(zoomed);
  $('zoom-reset').hidden=!isZoomed(zoomTarget);
}
function startPinch(){
  const [a,b]=[...touches.values()],r=canvas.getBoundingClientRect(),mid=[((a.x+b.x)/2-r.left)/r.width,((a.y+b.y)/2-r.top)/r.height];
  endSeasonPass();
  pinch={distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),zoom,anchor:planePoint(aspectNow(),zoom,panX,panY,...mid)};
  hover=false;tx=ty=0;trails=[];syncZoomUi();
}
function movePinch(e){
  if(!touches.has(e.pointerId))return;
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const [a,b]=[...touches.values()],r=canvas.getBoundingClientRect(),fx=((a.x+b.x)/2-r.left)/r.width,fy=((a.y+b.y)/2-r.top)/r.height,aspect=aspectNow();
  zoom=zoomTarget=clampZoom(pinch.zoom*Math.hypot(a.x-b.x,a.y-b.y)/pinch.distance);
  // The midpoint may travel too: two fingers zoom and pan at once.
  const [cx,cy]=anchorPan(aspect,zoom,pinch.anchor,fx,fy),l=panLimit(aspect,zoom);
  const v=viewBox(aspect,zoom);panX=panTX=rubberBand(cx,l.x,v.halfW*FEEL.panRubberBandRatio);panY=panTY=rubberBand(cy,l.y,v.halfH*FEEL.panRubberBandRatio);
  schedule();
}
function movePan(e){
  const r=canvas.getBoundingClientRect(),aspect=aspectNow(),[dx,dy]=dragPan(aspect,zoom,e.clientX-gesture.x,e.clientY-gesture.y,r.width,r.height),l=panLimit(aspect,zoom),v=viewBox(aspect,zoom);
  if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>TAP_SLOP_PX){gesture.moved=true;canvas.dataset.dragging='true';}
  panX=panTX=rubberBand(gesture.panX+dx,l.x,v.halfW*FEEL.panRubberBandRatio);panY=panTY=rubberBand(gesture.panY+dy,l.y,v.halfH*FEEL.panRubberBandRatio);
  schedule();
}
const liftTouch=e=>{
  if(e.pointerType!=='touch')return;
  touches.delete(e.pointerId);
  if(pinch&&touches.size<2){pinch=null;syncZoomUi();schedule();}
  if(!touches.size)multiTouch=false;
};
// A finger may lift outside the canvas; the window still hears it, after the canvas handlers.
for(const type of ['pointerup','pointercancel'])listen(window,type,liftTouch);
// Safari's own pinch would zoom the page; the canvas keeps two-finger gestures for the cabinet.
listen(canvas,'gesturestart',e=>e.preventDefault());
listen(canvas,'touchmove',e=>{if(options.embedded||e.touches.length>1||isZoomed(zoomTarget))e.preventDefault();},{passive:false});
listen(canvas,'wheel',e=>{
  if(bookState!=='closed'||!(options.embedded||e.ctrlKey))return;
  e.preventDefault();activity();
  const [fx,fy]=frac(e);setZoom(zoomTarget*Math.exp(-e.deltaY*(e.ctrlKey?FEEL.wheelPinchZoomRate:FEEL.wheelZoomRate)),fx,fy);
},{passive:false});
listen($('zoom-reset'),'click',()=>{resetZoom();canvas.focus({preventScroll:true});});
// Each press on the page readies the sounds and lets the browser start them (touch allows it on pointerup): the garden's switch is on the page, not on the box.
for(const type of ['pointerdown','pointerup','keydown'])listen(document,type,()=>{if(visible&&!still())sound.prepare();},{capture:true,passive:true});
listen(canvas,'pointerdown',e=>{
  clearTimeout(lidTimer);lidTimer=0;
  if(e.pointerType==='touch'){
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(touches.size>1){
      cancelTap();multiTouch=true;
      if(gesture){endDrag();returnCabinet();release();}
      if(touches.size===2&&bookState==='closed'&&!failed)startPinch();
      return;
    }
  }
  if(bookState==='opening'&&isDoubleTap(lastTap,{x:e.clientX,y:e.clientY,time:e.timeStamp}))takeBackLid();
  // With no reader to hand over to, a second press puts the lid back.
  if(bookState==='reading'&&!options.onOpenVolume&&e.button===0){closeBook();return;}
  if(e.button!==0||bookState!=='closed'||gesture||multiTouch)return;
  dragAnimation?.cancel();placeTrack(0);dragOffset=0;
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,samples:[{x:e.clientX,time:e.timeStamp}],moved:false,panning:isZoomed(zoomTarget),panX,panY};
  if(options.embedded||gesture.panning)canvas.setPointerCapture(e.pointerId);
  hover=true;demoStart=0;notify();point(e);
});
// On the home the light rests where the hand left it until the idle sweep picks it up.
const release=()=>{if(handHere)lastHand=performance.now();hover=handHere=false;if(!options.embedded)tx=ty=0;schedule();};
function endDrag(){
  const id=gesture?.id;gesture=null;canvas.dataset.dragging='false';
  if(id!==undefined&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
  schedule();
}
function returnCabinet(){
  const offset=dragOffset;dragOffset=0;placeTrack(0);syncTrack(0);
  if(offset&&!still()&&typeof canvas.animate==='function')dragAnimation=slide(offset,0,FEEL.returnMs,true);
}
// Once the hand has let go, the track belongs to whatever the release started (a switch slides the
// cabinet out from under a resting mouse): leaving only lets the light go, it does not pull the track back.
listen(canvas,'pointerleave',()=>{if(!gesture){release();return;}if(options.embedded||gesture.panning)return;endDrag();returnCabinet();release();});
listen(canvas,'pointercancel',()=>{cancelTap();if(!gesture){release();return;}endDrag();returnCabinet();release();});
listen(canvas,'lostpointercapture',()=>{if(gesture){endDrag();returnCabinet();release();}});
listen(canvas,'pointerup',e=>{
  if(!gesture||gesture.id!==e.pointerId||multiTouch)return;
  // Event time, not handler time: a slow frame must not turn a tap into a long press.
  const end={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp};
  const tap=isTap(gesture,end);
  if(!tap)cancelTap();
  if(gesture.panning){
    // In close-up a drag only pans; a double tap returns to the full view; a single tap does nothing.
    endDrag();
    if(tap){
      const t={x:end.x,y:end.y,time:end.time};
      if(isDoubleTap(lastTap,t)){lastTap=null;resetZoom();}
      else{
        lastTap=t;
        // A plate answers a touch in close-up: the part under the finger does what it does.
        if(projection&&poke){const r=canvas.getBoundingClientRect();canvas.dataset.poked=poke(...groundPoint(projection,(end.x-r.left)/r.width*2-1,1-(end.y-r.top)/r.height*2),performance.now());schedule();}
      }
    }
    if(e.pointerType==='touch')release();
    return;
  }
  const direction=options.embedded?cabinetDragDirection(gesture,end,canvas.clientWidth,gesture.samples):0,offset=dragOffset;
  endDrag();
  if(direction){e.preventDefault();release();void changeCabinet(direction,canvas,offset);return;}
  returnCabinet();
  if(tap){
    const [fx,fy]=frac(e);
    if(options.embedded&&!failed&&isDoubleTap(lastTap,end)){
      setZoom(ZOOM_STEP**2,fx,fy);
    }else{
      const view=projection??cameraMatrix(canvas.clientWidth,canvas.clientHeight);
      const hit=onLid(...groundPoint(view,fx*2-1,1-fy*2));
      if(options.embedded&&!failed){
        // The lid answers the first press at once; a second one takes it back (pointerdown). When it cannot be seen moving there is
        // nothing to take back, so the volume waits for the second press instead.
        if(hit&&(still()||!live()))lidTimer=setTimeout(()=>openBook(canvas),DOUBLE_TAP_MS);
        else if(hit)openBook(canvas);
        lastTap=end;
      }else if(hit)openBook(canvas);
    }
  }
  if(e.pointerType==='touch')release();
});
listen(eraRange,'input',()=>{manualYears=Number(eraRange.value);years=manualYears;if(demoStart)endDemo();syncEra();schedule();});
// 自動, on or off: off holds the age shown now; on hands it back and runs the demonstration once.
listen($('era-auto'),'click',()=>{
  if(manualYears===null){manualYears=Math.round(years??startYears);years=manualYears;if(demoStart)endDemo();syncEra();}
  else{manualYears=null;years=null;syncEra();demo();}
  schedule();
});
listen(canvas,'focus',()=>{hover=true;schedule();});listen(canvas,'blur',()=>{cancelTap();release();});
listen(canvas,'keydown',e=>{
  if(e.key==='Escape'){
    if(isZoomed(zoomTarget)){e.preventDefault();resetZoom();}
    else cancelTap();
    return;
  }
  if(e.key==='Enter'){e.preventDefault();if(bookState==='reading')closeBook();else openBook(canvas);return;}
  if(bookState!=='closed')return;
  if(['+','=','-','_','0'].includes(e.key)){e.preventDefault();if(e.key==='0')resetZoom();else setZoom(zoomTarget*(e.key==='-'||e.key==='_'?1/ZOOM_STEP:ZOOM_STEP),...(isZoomed(zoomTarget)?[]:boxFraction(aspectNow())));return;} // from the full view, onto the box
  if(options.embedded&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();void changeCabinet(e.key==='ArrowLeft'?-1:1,canvas);return;}
  if(e.key===' '){e.preventDefault();if(options.embedded)openBook(canvas);else demo();return;}
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();hover=true;lastHand=performance.now();
  tx=Math.max(-1,Math.min(1,tx+(e.key==='ArrowLeft'?-FEEL.keyLightStep:e.key==='ArrowRight'?FEEL.keyLightStep:0)));
  ty=Math.max(-1,Math.min(1,ty+(e.key==='ArrowUp'?-FEEL.keyLightStep:e.key==='ArrowDown'?FEEL.keyLightStep:0)));
  addTrail(tx,ty);schedule();
});
// A browser rings a scene that was clicked as soon as any key goes down, Shift alone too, and never takes the ring back; it travels with a dragged box.
// It is for who steers by keys: Tab, or a key something here answered to. A pointer that moves puts it out.
for(const type of ['pointerdown','pointermove'])listen(document,type,()=>{if(!root.dataset.pointing)root.dataset.pointing='true';},{capture:true,passive:true});
listen(document,'keydown',e=>{if(e.key==='Tab'||e.defaultPrevented)delete root.dataset.pointing;});
function syncSky(){
  const next=skyNow();
  if(next.day===sky.day&&next.night===sky.night)return;
  sky=next;setSky(sky);backdrop.setSky(sky);syncGarden();queueSnapshot();schedule();
}
const skyTimer=setInterval(syncSky,SKY_CHECK_MS);
events.signal.addEventListener('abort',()=>clearInterval(skyTimer));
listen(document,'visibilitychange',()=>{syncGarden();if(document.hidden){cancelTap();cancelAnimationFrame(frame);frame=0;demoStart=0;trails=[];autoPlaying=false;canvas.dataset.autoplay='false';}else{syncSky();schedule();}});
const intersection=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;syncGarden();if(!visible){cancelTap();cancelAnimationFrame(frame);frame=0;demoStart=0;trails=[];autoPlaying=false;canvas.dataset.autoplay='false';}else schedule();});intersection.observe(canvas);
const resize=new ResizeObserver(()=>{syncBackdrop();schedule();queueSnapshot();});resize.observe(canvas);

/** @type {Set<'room'|'engine'|'box'>} */
const said=new Set();
let /** @type {() => ('engine'|'box')[]} */arrivals=()=>[],/** @type {() => boolean} */rendererAnimating=()=>false;
function sayArrived(){
  const say=(/** @type {'room'|'engine'|'box'} */ part)=>{if(!said.has(part)){said.add(part);options.onArrive?.(part);}};
  if(backdrop.settled()||failed)say('room');
  arrivals().forEach(say);
}
function init(settings){
  const renderer=createRenderer(canvas,cabinet.id,()=>{if(!destroyed){const pending=Boolean(renderer.loading());$('loading').hidden=!pending;$('loading').dataset.kind=pending?'plate':'';queueSnapshot();schedule();}},{...settings,night});
  updateMesh=()=>renderer.setMesh(cabinet.id);prepare=renderer.prepare;arrivals=renderer.arrived;rendererAnimating=renderer.animating;drawNeighbour=(id,frame)=>renderer.drawNeighbour(id,frame);queueSnapshot();
  render=(time,moving)=>{const burn=burnAt(time);backdrop.setView(zoom,panX,panY);projection=renderer.draw({time,moving,burn,still:still(),flat,night,ground,lift,opening:bookProgress,rolls:rollAlone?'alone':rollTaken&&coveredByVolume()?'taken':'all',px,py,zoom,panX,panY,trails,presence:hover||autoPlaying||demoStart?1:0,paper:backdrop.paper(),room:backdrop.room(),offset:dragOffset,kick,years});kick=0;syncBurn(burn);if(lit===Infinity&&seen&&(canvas.dataset.renderer==='three'||canvas.style.backgroundImage))lit=time;};
  paintGhost=(ghost,ward)=>renderer.paintNeighbour(ghost,ward,night);
  poke=renderer.poke;
  dispose=renderer.dispose;failed=false;{const pending=Boolean(renderer.loading());$('loading').hidden=!pending;$('loading').dataset.kind=pending?'plate':'';}canvas.dataset.renderer=renderer.mode();schedule();
  if(seasonStatus==='changing'||goal)void makeReady(); // asked of the renderer this one replaces
}
function failure(error){failed=true;render=null;lit=null;syncBurn(1);updateMesh=prepare=null;poke=null;drawNeighbour=paintGhost=null;arrivals=()=>['engine','box'];rendererAnimating=()=>false;sayArrived();canvas.dataset.renderer='failed';$('loading').dataset.kind='';$('loading').hidden=false;syncLanguage();syncMotion();console.error('Toji study:',error);}
// A lost context leaves the still picture; if the browser restores the context, three.js is tried again.
listen(canvas,'webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(frame);frame=0;dispose?.();try{init({static:true});syncMotion();}catch(error){failure(error);}});
listen(canvas,'webglcontextrestored',()=>{dispose?.();try{init();syncMotion();}catch(e){failure(e);}});
listen(window,'pagehide',event=>{cancelAnimationFrame(frame);frame=0;if(!event.persisted)dispose?.();});
listen(window,'pageshow',event=>{if(event.persisted)schedule();});
setSeason(seasonNow());setSky(sky);
try{init();}catch(e){failure(e);}
syncNight();syncLanguage();syncMotion();syncBackdrop();
return {
  setPreferences(next){
    if(destroyed)return;
    if(next.night!==night)lit=next.night?performance.now():null;
    night=next.night;paused=next.paused;garden=next.garden??false;backdrop.setNight(night);queueSnapshot();
    syncNight();syncMotion();schedule();
  },
  setLanguage(next){if(!destroyed&&next!==language){activity();language=next;syncLanguage();}},
  setSeason(choice){if(!destroyed)chooseSeason(choice);},
  goTo(id){if(!destroyed)goTo(id);},
  /** The home and study page buttons use the same switch as gestures and keys. */
  changeCabinet:(direction,focusTarget)=>changeCabinet(direction,focusTarget),
  openBook,closeBook,setFlat,demo,setGround,save,state:snapshot,
  destroy(){
    if(destroyed)return;destroyed=true;
    cancelTap();events.abort();intersection.disconnect();resize.disconnect();clearTimeout(ghostTimer);ghostAnimations.forEach(a=>a.cancel());ghosts.forEach(ghost=>ghost.remove());
    switchAnimation?.cancel();dragAnimation?.cancel();seasonPass?.cancel();endDrag();cancelAnimationFrame(frame);frame=0;
    dispose?.();backdrop.destroy();sound.destroy();render=null;updateMesh=prepare=null;
  },
};
}
