// What stands behind the bunko: the room it is in (docs/adr/0053), as pictures traced ahead and laid under the canvas by the same camera; the
// ward's pattern on the sheet of paper; and what falls or floats in the garden, only in the open stretch of the window. Everything lies in one
// element at the home view, which a close-up scales and moves as a whole. The floating is a compositor transform (Web Animations), and so is the
// candle's flame, a strip of pictures (docs/adr/0059), so no script runs per frame. The light is in the pictures: nothing here draws any.
import {normalize, cross, subtract} from './geometry.js';
import {baseHalf, viewBox, HOME_RISE} from './view.js';
import {EYE, TARGET} from './plate/camera.js';
import {STEADY} from './plate/room-sky.js';
import {PAPER_Y} from './plate/box.js';
import {SHOIN, candlestickOnSheet} from './plate/room.js';
import {pictureLayout, ROOM_REF} from './plate/static-layout.js';
import {MOTIFS, WARD_ART, wardSeed} from './ward-art.js';

/** Deterministic PRNG so what floats is the same across reloads and cabinet switches. */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VIEW = normalize(subtract(TARGET, EYE)), RIGHT = normalize(cross(VIEW, [0, 1, 0])), UP = cross(RIGHT, VIEW);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
/** Where the home view of a width x height stage shows a point of the room (plate units), in CSS px from the stage's top left. @param {number[]} point @returns {[number, number]} */
export function onStage(width, height, point) {
  const from = subtract(point, TARGET);
  return onPlane(width, height, dot(RIGHT, from), dot(UP, from));
}
/** The same for a point of the camera's picture plane, x to the right of the target and y up. @returns {[number, number]} */
function onPlane(width, height, x, y) {
  const v = viewBox(width / height);
  return [(x - v.left) / (2 * v.halfW) * width, (v.top - y) / (2 * v.halfH) * height];
}

/** The sheet's own plane laid on the stage: the CSS matrix that takes a point of it, plate units from its far left corner, to CSS px. The camera has no perspective, so it is affine. */
export function sheetMatrix(width, height) {
  const {at: [x, z], half: [w, h]} = SHOIN.sheet, corner = (i, k) => onStage(width, height, [x + i * w, PAPER_Y, z + k * h]);
  const from = corner(-1, -1), across = subtract(corner(1, -1), from), down = subtract(corner(-1, 1), from);
  return [across[0] / (2 * w), across[1] / (2 * w), down[0] / (2 * h), down[1] / (2 * h), from[0], from[1]];
}

/**
 * The open stretch of the window on the stage: over the sill's far edge, from the far edge of the shoji on its left to the near one of the post on
 * its right, as the page looks in from the right. Its outline, and the part of the stage it lies in (null: out of sight).
 * @returns {{outline: [number, number][], left: number, top: number, width: number, height: number} | null}
 */
export function openingOnStage(width, height) {
  const {z, open, sill, deep} = SHOIN.window, sees = (x, z) => onStage(width, height, [x, PAPER_Y + sill, z]);
  const near = sees(open[0], z - deep), along = sees(open[1], z - deep), past = sees(open[1], z)[0], slope = (along[1] - near[1]) / (along[0] - near[0]);
  const foot = /** @type {[number, number][]} */ ([near, [past, near[1] + slope * (past - near[0])]]);
  const left = Math.max(0, foot[0][0]), right = Math.min(width, foot[1][0]), bottom = Math.min(height, near[1] + slope * (right - near[0]));
  if (right <= left || bottom <= 0) return null;
  // What is upright in the room is upright on the page; it goes on up past the stage.
  return {outline: [foot[0], foot[1], [foot[1][0], -height], [foot[0][0], -height]], left, top: 0, width: right - left, height: bottom};
}

/**
 * What floats outside the window (bunko.css .mote-<kind> draws it). size: smallest and largest, px. falls: comes down from the upper
 * part; otherwise it rises from below. spins: tumbles as it goes.
 */
const MOTES = {
  night: {size: [2, 5], falls: false, spins: false}, // silver dust in the moonlight
  petal: {size: [6, 10], falls: true, spins: true},
  firefly: {size: [3, 5], falls: false, spins: false},
  leaf: {size: [9, 14], falls: true, spins: true},
  snow: {size: [2.5, 5.5], falls: true, spins: false},
};
/**
 * The season shows behind every box, also one whose plate hardly changes with it (docs/adr/0041). Nothing falls or floats in a garden on a summer's day: null.
 * @param {boolean} night @param {import('../../data/events/seasons').Season | null} season @returns {keyof typeof MOTES | null}
 */
export function moteKind(night, season) {
  if (season === 'spring') return 'petal';
  if (season === 'autumn') return 'leaf';
  if (season === 'winter') return 'snow';
  if (season === 'summer' && night) return 'firefly';
  return night ? 'night' : null;
}

/**
 * Floating motes: pure data so tests can check counts, ranges and direction; mountBackdrop turns each into a small animated element.
 * @param {number} width @param {number} height @param {keyof typeof MOTES} kind
 * @returns {{x:number, y:number, size:number, travel:number, sway:number, spin:number, duration:number, delay:number, peak:number}[]}
 */
export function particleSpecs(width, height, kind, seed = 7) {
  const {size: [least, most], falls, spins} = MOTES[kind];
  const rand = random(seed ^ (falls ? 0xbb67ae85 : 0x6a09e667));
  const count = Math.round(Math.max(16, Math.min(32, width * height / 16000)));
  return Array.from({length: count}, () => {
    const duration = 14000 + rand() * 14000;
    return {
      x: rand() * width,
      y: falls ? height * (-.1 + rand() * .5) : height * (.45 + rand() * .6),
      size: least + rand() * (most - least),
      travel: (falls ? 1 : -1) * height * (.35 + rand() * .45),
      sway: (rand() - .5) * 70,
      spin: spins ? (rand() < .5 ? -1 : 1) * (180 + rand() * 360) : 0,
      duration,
      delay: -rand() * duration,
      peak: falls ? .65 + rand() * .3 : .5 + rand() * .4,
    };
  });
}

/**
 * The ward's pattern in the sheet by day, faint: taken from the light the sheet has there. blend: a CSS blend mode, which is also a canvas's.
 * By night only the hand's lamp brings it out, as the watermark (paper()).
 */
const PRINT = {ink: '#8a6428', alpha: .17, blend: 'multiply'};
/** The pattern's common cell, plate units (ward-art.js scales each from it). */
const MOTIF_CELL = 38;
/** Pixels a plate unit of the printed sheet and of the watermark's tile: one for both, so the two lie on each other all over the sheet. */
const PRINT_TEXEL = 1.5;
/** Plate units of the sheet's torn edge left bare; the print comes up over twice that. */
const PRINT_MARGIN = 8;
/** The next room, and the next ward's print, come up over this long. */
const FADE_MS = 420;
/** The pictures of the room, the lower first. */
const LIGHTS = ['moon', 'night', 'day'];
/** The longest a picture that has come waits to be decoded. */
const DECODE_MS = 1500;

/**
 * The candle's flame (scripts/bake-flame.py): `pictures` of it one after the other in `columns` and `rows` of one file, `period` ms all told, which
 * run into themselves; at: where one lies in the camera's picture plane, plate units; still: the one to show when nothing may move.
 * @typedef {{url: string, period: number, pictures: number, columns: number, rows: number, still: number, at: {x: number, y: number, w: number, h: number}}} Flame
 */

/**
 * Mounts the backdrop as the first child of `host` (the .stage).
 * @param {HTMLElement} host
 * @param {{night:boolean, motion:boolean, wardId?:string, season?:import('../../data/events/seasons').Season|null, sky?:import('./plate/room-sky.js').Sky,
 * picture?:(season: import('../../data/events/seasons').Season|null, light: 'day'|'night'|'moon', slot: import('./plate/room-sky.js').SkySlot, shape: 'wide'|'tall') => Promise<string|null>,
 * flame?:() => Promise<Flame>, onSettled?:() => void}} options
 * picture: the address of a picture of the room (plate/room-picture.js); without one, or until it is here, the stage's plain ground shows.
 * flame: the candle's flame, for the picture by night, which has its light in it but not the flame.
 * sky: where the Sun and the Moon stand (plate/room-sky.js); the pictures of the light in hand are of its slot.
 * onSettled: the room asked for is up, or did not come (settled()).
 */
export function mountBackdrop(host, options) {
  const doc = host.ownerDocument, make = (tag, className) => { const element = doc.createElement(tag); element.className = className; return element; };
  const layer = make('div', 'backdrop'), room = make('div', 'room'), print = /** @type {HTMLCanvasElement} */ (make('canvas', 'print')), outside = make('div', 'outside');
  layer.setAttribute('aria-hidden', 'true');
  layer.append(room); room.append(print, outside); host.prepend(layer);
  let night = options.night, motion = options.motion, wardId = options.wardId, season = options.season ?? null, sky = options.sky ?? STEADY, gone = false;
  /** @type {{width: number, height: number, read: {left: number, top: number, right: number, bottom: number}[]} | null} */
  let size = null;
  let motes = [], held = null, burn = 1, view = {zoom: 1, cx: 0, cy: 0};
  /** The pictures on show. @type {{key: string, night: boolean, ref: {w: number, h: number, y: number}, element: HTMLElement, images: Record<string, HTMLImageElement>, fire: ReturnType<typeof kindle> | null, room: {shape: 'wide' | 'tall', picture: HTMLImageElement} | null} | null} */
  let hung = null;
  let hangs = 0, settled = false;
  // The fibres for the hand's lamp: the same file the page's paper is made of. Decoding never holds up the cabinet.
  let fibre = null;
  function fibres() {
    // The computed background resolves the address relative to the CSS file; a raw custom property still says "../?" on a subpath build.
    const url = getComputedStyle(layer).backgroundImage.match(/url\("([^"]+)"\)/)?.[1];
    if (!fibre && url) {
      fibre = doc.createElement('img');
      fibre.decoding = 'async'; fibre.fetchPriority = 'low'; fibre.src = url;
      if (!fibre.complete) fibre.onload = holdSheet;
    }
    return fibre?.naturalWidth ? fibre : null;
  }
  // Drawn by the processor: the sheet is printed while the graphics card is busy making the box ready, and a page would wait .3 s for its turn.
  const context = canvas => { try { return canvas.getContext('2d', {willReadFrequently: true}); } catch { return null; } };

  /** @returns {'wide' | 'tall'} */
  const shapeOf = () => size.width >= size.height ? 'wide' : 'tall';
  /** The slot of the light in hand. */
  const slotNow = () => sky[night ? 'night' : 'day'];
  /** Puts the room of this season, light, hour and stage behind the box. The one on show stays until the next has decoded, unless its light is wrong for the words over it. */
  async function hang() {
    const turn = ++hangs;
    settled = false;
    try { await hangPictures(turn); } finally { if (turn === hangs && !gone) { settled = true; options.onSettled?.(); } }
  }
  /** @param {number} turn */
  async function hangPictures(turn) {
    if (!size || !options.picture) return;
    const shape = shapeOf(), slot = slotNow(), key = [season, night, slot, shape].join(), ref = ROOM_REF[shape];
    if (hung?.key === key) { place(hung); return; }
    if (hung) { place(hung); if (hung.night !== night) { hung.element.remove(); hung = null; } }
    /** @type {Record<string, HTMLImageElement>} */
    const images = {}, element = make('div', 'room-picture');
    /** @type {Flame | undefined} */
    let flame;
    await Promise.all((night ? ['moon', 'night', 'flame'] : ['day']).map(async light => { try {
      if (light === 'flame') flame = await options.flame?.();
      const url = light === 'flame' ? flame?.url : await options.picture?.(season, /** @type {'day'|'night'|'moon'} */ (light), slot, shape);
      if (!url) return;
      const image = doc.createElement('img');
      image.alt = ''; image.decoding = 'async'; image.className = light;
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error(url)); image.src = url; });
      // Decoded ahead, so it does not come in pieces. A page in a background tab is not decoded for, and must not go without its room.
      if (image.decode) await Promise.race([image.decode().catch(() => {}), new Promise(resolve => setTimeout(resolve, DECODE_MS))]);
      image.decoding = 'sync'; // shown with the others, not a frame after them
      images[light] = image;
    } catch (error) { console.warn('A picture of the room did not come:', light, error); } }));
    const room = LIGHTS.filter(light => images[light]);
    if (gone || turn !== hangs || !room.length) return;
    for (const light of room) element.append(images[light]);
    const last = hung, fire = flame && images.night && images.flame ? kindle(images.flame, flame) : null;
    if (fire) element.append(fire.element);
    hung = {key, night, ref, element, images, fire, room: images.night ? {shape, picture: images.night} : null};
    place(hung); lightCandle(); applyMotion();
    print.before(element);
    layer.dataset.room = key;
    const fade = motion && typeof element.animate === 'function' ? element.animate([{opacity: 0}, {opacity: 1}], {duration: FADE_MS, easing: 'ease-out'}) : null;
    const clear = () => last?.element.remove();
    if (fade) fade.finished.then(clear, clear); else clear(); // not waited for: the room is up
  }
  function place({images, ref, fire}) {
    const lay = (element, box) => { for (const [side, px] of Object.entries(box)) element.style[side] = `${px.toFixed(2)}px`; };
    for (const light of LIGHTS) if (images[light]) lay(images[light], pictureLayout(size.width, size.height, 1, 0, 0, ref));
    if (fire) lay(fire.element, fire.box());
  }
  /** The flame as an element that shows one of its pictures at a time through a hole its own size. */
  function kindle(image, flame) {
    const {columns, rows, pictures, period, still, at} = flame, element = make('div', 'flame');
    const show = k => `translate(${-(k % columns) / columns * 100}%,${-Math.floor(k / columns) / rows * 100}%)`;
    Object.assign(image.style, {width: `${columns * 100}%`, height: `${rows * 100}%`, transform: show(still)});
    element.append(image);
    const run = typeof image.animate !== 'function' ? null
      : image.animate(Array.from({length: pictures + 1}, (_, k) => ({transform: show(k % pictures), offset: k / pictures, easing: 'step-end'})), {duration: period, iterations: Infinity});
    run?.cancel();
    return {
      element,
      box: () => { const [left, top] = onPlane(size.width, size.height, at.x - at.w / 2, at.y + at.h / 2), [right, foot] = onPlane(size.width, size.height, at.x + at.w / 2, at.y - at.h / 2); return {left, top, width: right - left, height: foot - top}; },
      /** Plays on the page's own clock, as the light on the box does (plate/room.js candleWaver); at rest it is one picture. */
      move(on) { if (!run) return; if (on) { if (run.playState !== 'running') { run.play(); run.startTime = 0; } } else run.cancel(); },
      paint(ctx) {
        const k = run?.playState === 'running' ? Math.floor(Number(run.currentTime) / period % 1 * pictures) : still, w = image.naturalWidth / columns, h = image.naturalHeight / rows, box = this.box();
        ctx.drawImage(image, k % columns * w, Math.floor(k / columns) * h, w, h, box.left, box.top, box.width, box.height);
      },
    };
  }
  // Mixed in encoded colour, as the page does.
  const candleShare = () => burn ** .4545;
  function lightCandle() {
    if (hung?.images.night) hung.images.night.style.opacity = burn < 1 ? candleShare().toFixed(3) : '';
    if (hung?.fire) hung.fire.element.style.opacity = burn < 1 ? candleShare().toFixed(3) : '';
  }

  function addMotes() {
    for (const m of motes) { m.animation?.cancel(); m.element.remove(); }
    motes = [];
    const kind = moteKind(night, season), opening = openingOnStage(size.width, size.height);
    if (kind && opening) {
      outside.style.clipPath = `polygon(${opening.outline.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`)})`;
      for (const spec of particleSpecs(opening.width, opening.height, kind, wardSeed(wardId))) {
        const element = make('span', `mote mote-${kind}`);
        Object.assign(element.style, {left: `${opening.left + spec.x}px`, top: `${opening.top + spec.y}px`, width: `${spec.size}px`, height: `${spec.size}px`});
        outside.append(element);
        motes.push({element, spec, animation: null});
      }
    }
    layer.dataset.motes = String(motes.length);
    layer.dataset.mote = kind ?? '';
    animate();
  }
  /** What the hand's lamp finds on the sheet. */
  function holdSheet() {
    const lit = night && size ? fibres() : null, mark = lit && motifStamp(doc, PRINT_TEXEL, '#fff', WARD_ART[wardId]?.motif);
    held = lit ? {fibre: lit, mark, tile: mark && [mark.width / PRINT_TEXEL, mark.height / PRINT_TEXEL], color: getComputedStyle(layer).getPropertyValue('--washi-centre').trim(), read: size.read} : null;
  }
  /** Prints the ward's pattern: in the sheet's own plane, so it is the same for every stage. Not before there is a stage to see it on. */
  function printSheet() {
    // setNight runs before the host's class toggles. The paper is resolved from this layer.
    layer.dataset.theme = night ? 'night' : 'day';
    const motif = WARD_ART[wardId]?.motif;
    layer.dataset.motif = motif ?? '';
    print.hidden = night; print.style.opacity = String(PRINT.alpha); print.style.mixBlendMode = PRINT.blend;
    if (!size) return;
    const ctx = night ? null : context(print), stamp = ctx && motifStamp(doc, PRINT_TEXEL, PRINT.ink, motif);
    if (ctx && stamp) paintPrint(ctx, stamp);
    holdSheet();
  }
  function animate() {
    for (const m of motes) {
      if (m.animation || typeof m.element.animate !== 'function') continue;
      const {travel, sway, spin, duration, delay, peak} = m.spec;
      // rotateY makes a flake narrow to an edge and widen again, which reads as a glint of gold leaf.
      const turn = t => spin ? ` rotate(${spin * t}deg) rotateY(${spin * 2 * t}deg)` : '';
      m.animation = m.element.animate([
        {transform: `translate(0,0)${turn(0)}`, opacity: 0},
        {transform: `translate(${sway * .4}px,${travel * .15}px)${turn(.15)}`, opacity: peak, offset: .15},
        {transform: `translate(${-sway * .3}px,${travel * .6}px)${turn(.6)}`, opacity: peak * .85, offset: .6},
        {transform: `translate(${sway}px,${travel}px)${turn(1)}`, opacity: 0},
      ], {duration, delay, iterations: Infinity, easing: 'linear'});
    }
    applyMotion();
  }
  // Pause rather than cancel, so a cabinet switch or a closed book resumes where it stopped instead of jumping.
  function applyMotion() {
    for (const m of motes) if (m.animation) motion ? m.animation.play() : m.animation.pause();
    hung?.fire?.move(motion);
    // At rest the motes would freeze mid-fade at random; reduced motion hides them and keeps only the room.
    layer.dataset.still = String(!motion);
    layer.dataset.motion = String(motion && motes.some(m => m.animation));
  }
  /** The home view's place on the stage under the current close-up. */
  const homeAt = () => {
    const {halfW, halfH} = baseHalf(size.width / size.height);
    return pictureLayout(size.width, size.height, view.zoom, view.cx, view.cy, {w: 2 * halfW, h: 2 * halfH, y: HOME_RISE});
  };
  function placeRoom() {
    if (!size) return;
    const {left, top} = homeAt();
    room.style.transform = view.zoom === 1 && !view.cx && !view.cy ? '' : `translate(${left.toFixed(2)}px,${top.toFixed(2)}px) scale(${view.zoom.toFixed(4)})`;
  }
  printSheet();

  return {
    element: layer,
    /** The room of this season, light and stage is up, or did not come. */
    settled: () => settled,
    /** Only when the stage's size changes. read: the boxes with words in them; read once per size, kept for the next ward and light. */
    resize(width, height, read = []) {
      if (size && size.width === width && size.height === height) return;
      const first = !size;
      size = {width, height, read};
      const [a, b, c, d, x, y] = sheetMatrix(width, height);
      print.style.transform = `matrix(${[a / PRINT_TEXEL, b / PRINT_TEXEL, c / PRINT_TEXEL, d / PRINT_TEXEL, x, y].map(v => v.toFixed(5))})`;
      placeRoom(); void hang(); addMotes();
      if (first) printSheet(); else holdSheet();
    },
    /** The close-up in hand (view.js): the room goes with the box. */
    setView(zoom, cx, cy) {
      if (zoom === view.zoom && cx === view.cx && cy === view.cy) return;
      view = {zoom, cx, cy}; placeRoom();
    },
    setNight(next) {
      if (next === night) return;
      night = next; printSheet();
      if (size) { void hang(); addMotes(); }
    },
    setSeason(next) {
      if (next === season) return;
      season = next;
      if (size) { void hang(); addMotes(); }
    },
    /** The Sun or the Moon has moved on; the room on show stays until the next hour's has decoded. */
    setSky(next) {
      const before = slotNow();
      sky = next;
      if (size && slotNow() !== before) void hang();
    },
    /** Another cabinet: its own pattern comes up on the sheet; the room stays as it is. */
    setWard(next) {
      if (next === wardId) return;
      wardId = next; printSheet();
      if (motion && size && !night && typeof print.animate === 'function') print.animate([{opacity: 0}, {opacity: print.style.opacity}], {duration: FADE_MS, easing: 'ease-out'});
    },
    /** The motes move only while the cabinet is closed and motion is allowed. */
    setMotion(next) { if (next !== motion) { motion = next; applyMotion(); } },
    /** How much of its light the candle gives (plate/room.js candleCatch): the room by candlelight comes up over the room by the moon. */
    setBurn(next) { if (next !== burn) { burn = next; lightCandle(); } },
    /**
     * The sheet for whoever lights it from the hand (plate/ground-shadow.js): its fibres, a grey picture lying on it SHOIN.sheet.fibre wide, and
     * the ward's pattern as a watermark tile, `tile` plate units in size from its far left corner; `color`, the sheet's own; `read`, the boxes with
     * words in them, where the light holds back. A new object when any of it changes; null by day.
     */
    paper: () => held,
    /** The picture of the room by night, for the hand's lamp to be added to (plate/room-hand-layer.js); null by day. */
    room: () => hung?.room ?? null,
    /** The room as it stands behind the box now, without what floats outside, for the "save image" export. */
    compose(ctx, width, height) {
      if (!size) return;
      ctx.save();
      ctx.fillStyle = getComputedStyle(layer).backgroundColor; ctx.fillRect(0, 0, width, height);
      ctx.scale(width / size.width, height / size.height);
      const {left, top} = homeAt();
      ctx.translate(left, top); ctx.scale(view.zoom, view.zoom);
      for (const light of ['moon', 'night', 'day']) {
        const image = hung?.images[light];
        if (!image) continue;
        const at = pictureLayout(size.width, size.height, 1, 0, 0, hung.ref);
        ctx.globalAlpha = light === 'night' ? candleShare() : 1;
        ctx.drawImage(image, at.left, at.top, at.width, at.height);
        if (light === 'night') hung?.fire?.paint(ctx);
      }
      if (!night) {
        ctx.globalAlpha = PRINT.alpha; ctx.globalCompositeOperation = PRINT.blend;
        ctx.transform(...sheetMatrix(size.width, size.height));
        ctx.drawImage(print, 0, 0, print.width / PRINT_TEXEL, print.height / PRINT_TEXEL);
      }
      ctx.restore();
    },
    destroy() { gone = true; for (const m of motes) m.animation?.cancel(); motes = []; print.width = print.height = 0; layer.remove(); fibre = held = hung = size = null; },
  };
}

/** The sheet with the stamp's pattern in it: none by the box, coming up toward the sheet's edges, and gone before the torn one. */
function paintPrint(ctx, stamp) {
  const [w, h] = SHOIN.sheet.half.map(half => 2 * half * PRINT_TEXEL), {canvas} = ctx;
  canvas.width = w; canvas.height = h; canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  const pattern = ctx.createPattern(stamp, 'repeat');
  if (!pattern) return;
  ctx.fillStyle = pattern; ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.scale(w, h); // from here the sheet is 1 x 1
  /** @param {CanvasGradient} gradient @param {[number, number][]} stops */
  const keep = (gradient, stops) => { for (const [at, alpha] of stops) gradient.addColorStop(at, `rgba(0,0,0,${alpha})`); ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1, 1); };
  for (const [x, y, side] of [[1, 0, w], [0, 1, h]]) {
    const edge = PRINT_MARGIN * PRINT_TEXEL / side;
    keep(ctx.createLinearGradient(0, 0, x, y), [[edge, 0], [3 * edge, 1], [1 - 3 * edge, 1], [1 - edge, 0]]);
  }
  keep(ctx.createRadialGradient(.5, .5, .3, .5, .5, .62), [[0, 0], [.4, .2], [1, 1]]); // the box's sides reach .29 of the sheet from its middle, the sheet's own .5, its corners .71
  // The candlestick stands on it, and before it.
  const {at: [x, z], half: [halfW, halfH]} = SHOIN.sheet;
  ctx.globalCompositeOperation = 'destination-out'; ctx.strokeStyle = '#000'; ctx.lineCap = 'round';
  ctx.setTransform(PRINT_TEXEL, 0, 0, PRINT_TEXEL, (halfW - x) * PRINT_TEXEL, (halfH - z) * PRINT_TEXEL); // in the room's own x and z
  for (const {r, from, to} of candlestickOnSheet(VIEW)) { ctx.lineWidth = 2 * r; ctx.beginPath(); ctx.moveTo(...from); ctx.lineTo(...to); ctx.stroke(); }
}

/** One tile of a ward's pattern as a canvas, `texel` pixels a plate unit; null without one. The faint print on the sheet and its watermark (paper()) are this same tile. */
function motifStamp(doc, texel, ink, name) {
  const tile = name && MOTIFS[name]?.(), stamp = doc.createElement('canvas');
  let t = null;
  try { t = stamp.getContext('2d'); } catch { return null; }
  if (!tile || !t) return null;
  const cell = MOTIF_CELL * tile.cell * texel;
  stamp.width = Math.max(8, Math.round(cell)); stamp.height = Math.max(8, Math.round(stamp.width * tile.h / tile.w));
  const sx = stamp.width / tile.w, sy = stamp.height / tile.h, /** @type {(p: number[]) => [number, number]} */ at = ([x, y]) => [x * sx, y * sy];
  t.strokeStyle = t.fillStyle = ink; t.lineWidth = texel; t.lineJoin = t.lineCap = 'round';
  for (const line of tile.lines ?? []) { t.beginPath(); line.forEach((point, i) => (i ? t.lineTo(...at(point)) : t.moveTo(...at(point)))); t.stroke(); }
  for (const [cx, cy, r] of tile.circles ?? []) { t.beginPath(); t.ellipse(cx * sx, cy * sy, r * sx, r * sy, 0, 0, Math.PI * 2); t.stroke(); }
  t.globalAlpha = .45;
  for (const shape of tile.fills ?? []) { t.beginPath(); shape.forEach((point, i) => (i ? t.lineTo(...at(point)) : t.moveTo(...at(point)))); t.closePath(); t.fill(); }
  return stamp;
}
