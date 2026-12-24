// Backdrop behind the bunko: washi paper plus suyari-gasumi (stepped gold/silver mist bands) that drift very slowly.
// Paper and band sprites are baked with Canvas 2D on resize or day/night change only; the drift is a compositor
// transform (Web Animations), so no script runs per frame.
import {project, normalize, cross, subtract} from './geometry.js';
import {baseHalf} from './view.js';
import {EYE, TARGET} from './plate/camera.js';
import {PAPER_Y} from './plate/box.js';
import {ROOM} from './plate/room.js';
import {MOTIFS, WARD_ART, wardSeed} from './ward-art.js';

/**
 * World-space vertices whose projection is the convex silhouette of every cabinet under the fixed home camera: the convex hull, in
 * the camera's view plane, of the three.js box (plate/box.js buildBox, without its ground shadow) and every plate mesh, together
 * with the old hull's three top points, kept so mist stays clear of parts that stand up when they wake (2026-11-24, chain-2 V4).
 * The camera is orthographic with a fixed direction, so this hull holds at any aspect.
 * Regenerate if geometry or the camera eye changes; scripts/ui-renewal.test.mjs checks the lid and every plate mesh vertex against it.
 */
export const CABINET_SILHOUETTE = [
  [-373.5, -37.5, 243.5], [-365, -94, 235], [365, -94, 235], [365, -94, -235], [373.5, -37.5, -243.5], [373.5, -33, -243.5],
  [372.6, -3, -242.6], [370, 1.5, -240.9], [163, 138.7, -114.9], [72, 241, 23.4], [-163, 138.7, -114.9], [-370, 1.5, -240.9],
  [-370.9, 1.5, -240], [-370.9, 1.5, 240], [-372.6, -3, 242.6], [-373.5, -33, 243.5],
];
export const BACKDROP_DPR_MAX = 1.5;
/** Share of the silhouette width, centred, that mist may never pass behind (the bands may tuck behind the box ends). */
export const CENTRE_SHARE = .5;

/** Deterministic PRNG so the composition stays identical across reloads and cabinet switches. */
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

/**
 * Cabinet silhouette in CSS px under `matrix` (the camera matrix render() uses), as a convex polygon.
 * @param {Float32Array|number[]} matrix
 * @returns {[number, number][]}
 */
export function cabinetKeepout(matrix, width, height) {
  return CABINET_SILHOUETTE.map(p => {
    const [nx, ny] = project(matrix, p);
    return [(nx + 1) / 2 * width, (1 - ny) / 2 * height];
  });
}

/** Central zone behind the cabinet that mist must leave clear: the middle CENTRE_SHARE of the silhouette's width. */
export function centreZone(keep) {
  const xs = keep.map(p => p[0]), ys = keep.map(p => p[1]);
  const left = Math.min(...xs), right = Math.max(...xs), half = (right - left) * CENTRE_SHARE / 2, cx = (left + right) / 2;
  return {left: cx - half, right: cx + half, top: Math.min(...ys), bottom: Math.max(...ys)};
}

/**
 * Horizontal extent of a convex polygon over the rows [y0, y1]; null when the rows miss it.
 * @param {[number, number][]} poly
 */
export function spanX(poly, y0, y1) {
  let min = Infinity, max = -Infinity;
  const take = x => { min = Math.min(min, x); max = Math.max(max, x); };
  poly.forEach(([x, y], i) => {
    if (y >= y0 && y <= y1) take(x);
    const [X, Y] = poly[(i + 1) % poly.length];
    for (const edge of [y0, y1]) if ((y - edge) * (Y - edge) < 0) take(x + (X - x) * (edge - y) / (Y - y));
  });
  return min <= max ? {min, max} : null;
}

export const bandMargin = height => Math.max(10, height * .02);
export const bandHeight = (height, width = Infinity) => Math.max(24, Math.min(66, height * .085, width * .12));
export const MAX_BANDS = 5;
export const driftAmplitude = width => Math.max(24, Math.min(60, width * .08));

/** @typedef {{left: number, right: number, top: number, bottom: number}} Box px from the stage's top left */
/**
 * Up to MAX_BANDS mist bands entering alternately from the left and right edges at staggered heights.
 * A band may tuck behind the ends of the cabinet but, even at the far end of its drift, never reaches the centre zone;
 * it must also show at least 2.5 band-heights of itself beside the cabinet, and is always cropped by its own edge.
 * What is read over the mist (`avoid`) stays clear at any point of the drift too: a band stops short of it, or, where too little
 * would be left to see, lies in the nearest free row above or below.
 * @param {number} width
 * @param {number} height
 * @param {[number, number][]} keep cabinet silhouette from cabinetKeepout()
 * @param {number} [seed]
 * @param {Box[]} [avoid] the controls and captions over the stage (study.js)
 * @returns {{x0:number, x1:number, y:number, h:number, side:-1|1, drift:number, seed:number}[]}
 */
export function layoutBands(width, height, keep, seed = 7, avoid = []) {
  const rand = random(seed), h = bandHeight(height, width), margin = bandMargin(height), drift = driftAmplitude(width);
  const zone = centreZone(keep), bands = [];
  // The top row enters from the right so the seal (top-left) and caption (bottom-left) stay clear.
  /** @type {[number, -1 | 1][]} */
  const rows = [[.07, 1], [.2, -1], [.34, 1], [.56, -1], [.74, 1], [.9, 1]];
  for (const [share, side] of rows) {
    const home = Math.max(h / 2, Math.min(height - h / 2, height * (share + (rand() - .5) * .06)));
    const overshoot = width * .1 + drift, reach = width * (.42 + rand() * .2);
    /** The band laid at height y, or null when it does not fit there. */
    const layAt = y => {
      const top = y - h / 2, bottom = y + h / 2;
      let x0 = side < 0 ? -overshoot : width - reach, x1 = side < 0 ? reach : width + overshoot;
      for (const box of [zone, ...avoid]) {
        if (bottom <= box.top - margin || top >= box.bottom + margin) continue;
        if (side < 0) x1 = Math.min(x1, box.left - margin - drift);
        else x0 = Math.max(x0, box.right + margin + drift);
      }
      const body = spanX(keep, top, bottom);
      const visible = side < 0 ? Math.min(x1, body?.min ?? x1) : width - Math.max(x0, body?.max ?? x0);
      const clear = bands.every(b => Math.abs(b.y - y) >= (b.h + h) / 2 + margin || b.x1 + b.drift < x0 - drift || x1 + drift < b.x0 - b.drift);
      return x1 - x0 >= h * 3 && visible >= h * 2.5 && clear ? {x0, x1, y} : null;
    };
    // Without anything to avoid a band keeps its row or is left out, as before; beside controls it may move to 1px clear of one, or of a band.
    const rowsNear = avoid.length ? [...avoid, ...bands.map(b => ({top: b.y - b.h / 2, bottom: b.y + b.h / 2}))].flatMap(b => [b.top - margin - h / 2 - 1, b.bottom + margin + h / 2 + 1])
      .filter(y => y >= h / 2 && y <= height - h / 2).sort((a, b) => Math.abs(a - home) - Math.abs(b - home)) : [];
    let laid = null;
    if (bands.length < MAX_BANDS) for (const y of [home, ...rowsNear]) if ((laid = layAt(y))) break;
    if (laid) bands.push({...laid, h, side, drift, seed: Math.floor(rand() * 1e9)});
  }
  return bands;
}

/**
 * Stadium segments whose union is one suyari-gasumi band: a main run plus one or two shorter tiers above or below it,
 * which gives the stepped outline and several rounded ends of painted mist.
 * Coordinates are relative to the band's own box (0..x1-x0, 0..h).
 */
export function bandSegments(band) {
  const rand = random(band.seed ^ 0x2545f491), length = band.x1 - band.x0, h = band.h;
  const main = h * (.5 + rand() * .1), up = rand() < .5;
  const mainY = up ? h - main / 2 - h * .04 : main / 2 + h * .04;
  const segments = [{x0: 0, x1: length, cy: mainY, h: main}];
  const inner = band.side < 0 ? length : 0;
  const tiers = rand() < .55 ? 2 : 1;
  for (let i = 0; i < tiers; i++) {
    const tier = h * (.34 + rand() * .14), len = length * (.28 + rand() * .32);
    const start = band.side < 0 ? inner - len - length * rand() * .18 - (i ? length * .25 : 0) : inner + length * rand() * .18 + (i ? length * .25 : 0);
    const cy = up ? tier / 2 + h * .02 + i * h * .06 : h - tier / 2 - h * .02 - i * h * .06;
    const seg = {x0: Math.max(0, start), x1: Math.min(length, start + len), cy, h: tier};
    if (seg.x1 - seg.x0 >= tier * 2) segments.push(seg);
  }
  return segments;
}

/**
 * What floats behind the box (bunko.css .mote-<kind> draws it). size: smallest and largest, px. falls: comes down from the upper
 * part; otherwise it rises from below. spins: tumbles as it goes.
 */
const MOTES = {
  day: {size: [2.6, 6], falls: true, spins: true}, // kirikane flakes, glinting as they turn
  night: {size: [2, 5], falls: false, spins: false}, // silver dust in the moonlight
  petal: {size: [6, 10], falls: true, spins: true},
  firefly: {size: [3, 5], falls: false, spins: false},
  leaf: {size: [9, 14], falls: true, spins: true},
  snow: {size: [2.5, 5.5], falls: true, spins: false},
};
/**
 * The season shows behind every box, also one whose plate hardly changes with it (docs/adr/0041). A summer's day keeps the gold flakes.
 * @param {boolean} night @param {import('../../data/events/seasons').Season | null} season @returns {keyof typeof MOTES}
 */
export function moteKind(night, season) {
  if (season === 'spring') return 'petal';
  if (season === 'autumn') return 'leaf';
  if (season === 'winter') return 'snow';
  if (season === 'summer' && night) return 'firefly';
  return night ? 'night' : 'day';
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

/** Palette per theme: gold mud on both sheets. By night it is painted as the candle would show it close by; the light picture (paintLight) then takes from it. */
export const BACKDROP_PALETTE = {
  day: {
    fill: '#d9b46a', fillDeep: '#b88c45', edge: '#8e6a2e', alpha: .58,
    poolLight: 'rgba(255,238,190,.35)', poolDark: 'rgba(140,100,40,.28)', dust: 'rgba(164,120,46,', dustAlpha: .55,
    motifInk: '#8a6428', motif: .2,
    shoji: 'rgba(255,247,226,', shojiAlpha: .12,
  },
  night: {
    fill: '#e3bd72', fillDeep: '#c2954c', edge: '#f3dca4', alpha: .5,
    poolLight: 'rgba(255,238,190,.4)', poolDark: 'rgba(96,66,26,.3)', dust: 'rgba(255,226,160,', dustAlpha: .5,
    motifInk: '#c9d3d6', motif: .13,
    shoji: 'rgba(196,212,232,', shojiAlpha: .075,
  },
};

/**
 * Mounts the backdrop as the first child of `host` (the .stage): one paper canvas and one sprite canvas per band.
 * @param {HTMLElement} host
 * @param {{night:boolean, motion:boolean, wardId?:string, season?:import('../../data/events/seasons').Season|null}} options
 */
export function mountBackdrop(host, options) {
  const doc = host.ownerDocument;
  const layer = doc.createElement('div');
  layer.className = 'backdrop';
  layer.setAttribute('aria-hidden', 'true');
  host.prepend(layer);
  const paper = doc.createElement('canvas');
  layer.append(paper);
  // By night: what the candle and the moon leave of the sheet and its mist (paintLight), multiplied over them.
  const light = doc.createElement('div'), moon = doc.createElement('canvas'), candle = doc.createElement('canvas');
  light.className = 'light'; light.append(moon, candle);
  let night = options.night, motion = options.motion, wardId = options.wardId, season = options.season ?? null, size = null, sprites = [], held = null;
  // Load the same two CSS images as the reader. Decoding never holds up the cabinet,
  // and touching the sheet alone must not restart a band's flight.
  const images = new Map();
  function imageFor(url) {
    if (!images.has(url)) {
      const image = doc.createElement('img');
      images.set(url, image);
      image.decoding = 'async';
      image.fetchPriority = 'low';
      image.src = url;
      if (!image.complete) image.onload = drawSheet;
    }
    const image = images.get(url);
    return image.naturalWidth ? image : null;
  }
  // Drawn by the processor: the sheet is laid while the graphics card is busy making the box ready, and a page would wait .3 s for its turn.
  const context = canvas => { try { return canvas.getContext('2d', {willReadFrequently: true}); } catch { return null; } };

  /** @param {(sprite: any) => boolean} [which] */
  function clearSprites(which = () => true) {
    for (const s of sprites.filter(which)) { s.animation?.cancel(); s.canvas.remove(); }
    sprites = sprites.filter(s => !which(s));
  }
  function addMotes() {
    const kind = moteKind(night, season);
    for (const spec of particleSpecs(size.width, size.height, kind, wardSeed(wardId))) {
      const mote = doc.createElement('span');
      mote.className = `mote mote-${kind}`;
      Object.assign(mote.style, {left: `${spec.x}px`, top: `${spec.y}px`, width: `${spec.size}px`, height: `${spec.size}px`});
      layer.append(mote);
      sprites.push({canvas: mote, band: null, spec, animation: null});
    }
    layer.dataset.motes = String(sprites.filter(s => s.spec).length);
    layer.dataset.mote = kind;
  }
  const palette = () => BACKDROP_PALETTE[layer.dataset.theme];
  function drawSheet() {
    if (!size) return;
    const {width, height, dpr, keep} = size;
    const ctx = context(paper);
    if (!ctx) return;
    const style = getComputedStyle(layer);
    const p = palette();
    // The fallback's computed background resolves URLs relative to the CSS file.
    // A raw custom property still says "../?" on a subpath build (relative to the wrong page).
    const [fibre, foil] = Array.from(style.backgroundImage.matchAll(/url\("([^"]+)"\)/g), m => imageFor(m[1])).reverse();
    paintPaper(ctx, width, height, keep, style, fibre, foil);
    paintMotif(doc, ctx, width, height, dpr, keep, p, WARD_ART[wardId]?.motif);
    held = night && fibre ? {fibre, mark: motifStamp(doc, width, MARK_DPR, '#fff', WARD_ART[wardId]?.motif), markDpr: MARK_DPR, color: style.getPropertyValue('--washi-centre').trim(), read: size.avoid} : null;
    if (!night) paintRoom(ctx, width, height, p);
  }
  function draw() {
    if (!size) return;
    const {width, height, dpr, keep, avoid} = size;
    clearSprites();
    const ctx = context(paper);
    if (!ctx) return;
    paper.width = Math.max(1, Math.round(width * dpr)); paper.height = Math.max(1, Math.round(height * dpr));
    paper.style.width = `${width}px`; paper.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // setNight runs before the host's class toggles. Resolve the paper from this layer.
    layer.dataset.theme = night ? 'night' : 'day';
    const p = palette();
    drawSheet();
    const placed = wardSeed(wardId);
    for (const band of layoutBands(width, height, keep, placed, avoid)) {
      const canvas = paintBand(doc, band, p, dpr);
      if (!canvas) continue;
      layer.append(canvas);
      sprites.push({canvas, band, animation: null});
    }
    if (night) { paintLight(moon, candle, width, height, p); layer.append(light); } else light.remove();
    addMotes();
    layer.dataset.bands = String(sprites.filter(s => s.band).length);
    layer.dataset.motif = WARD_ART[wardId]?.motif ?? '';
    animate();
  }
  function animate() {
    for (const [i, s] of sprites.entries()) {
      if (s.animation || typeof s.canvas.animate !== 'function') continue; // only what is new: the bands drift on when the motes change
      if (s.spec) {
        const {travel, sway, spin, duration, delay, peak} = s.spec;
        // rotateY makes a flake narrow to an edge and widen again, which reads as a glint of gold leaf.
        const turn = t => spin ? ` rotate(${spin * t}deg) rotateY(${spin * 2 * t}deg)` : '';
        s.animation = s.canvas.animate([
          {transform: `translate(0,0)${turn(0)}`, opacity: 0},
          {transform: `translate(${sway * .4}px,${travel * .15}px)${turn(.15)}`, opacity: peak, offset: .15},
          {transform: `translate(${-sway * .3}px,${travel * .6}px)${turn(.6)}`, opacity: peak * .85, offset: .6},
          {transform: `translate(${sway}px,${travel}px)${turn(1)}`, opacity: 0},
        ], {duration, delay, iterations: Infinity, easing: 'linear'});
        continue;
      }
      // Each band breathes sideways on its own period (24–36 s per sweep), out of phase with its neighbours.
      const rand = random(s.band.seed ^ 0x51ed27), period = 24000 + rand() * 12000, d = s.band.drift * s.band.side;
      s.animation = s.canvas.animate(
        [{transform: `translateX(${-d}px)`}, {transform: `translateX(${d}px)`}],
        {duration: period, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out', delay: -period * (i * .37 + rand() * .3)},
      );
    }
    applyMotion();
  }
  // Pause rather than cancel, so a cabinet switch or a closed book resumes the drift where it stopped instead of jumping.
  function applyMotion() {
    for (const s of sprites) if (s.animation) motion ? s.animation.play() : s.animation.pause();
    // At rest the motes would freeze mid-fade at random; reduced motion hides them and keeps only paper and mist.
    layer.dataset.still = String(!motion);
    layer.dataset.motion = String(motion && sprites.some(s => s.animation));
  }

  return {
    element: layer,
    /** Re-bake only when the stage size changes. avoid: see layoutBands; read once per size, kept for the next ward and light. */
    resize(width, height, dpr, keep, avoid = []) {
      const ratio = Math.min(dpr || 1, BACKDROP_DPR_MAX);
      if (size && size.width === width && size.height === height && size.dpr === ratio) return;
      size = {width, height, dpr: ratio, keep, avoid};
      draw();
    },
    setNight(next) { if (next !== night) { night = next; draw(); } },
    setSeason(next) {
      if (next === season) return;
      season = next;
      if (!size) return;
      clearSprites(s => Boolean(s.spec)); addMotes(); animate();
    },
    /** Another cabinet: re-bake its pattern and mist, and let the new sheet breathe in rather than pop. */
    setWard(next) {
      if (next === wardId) return;
      wardId = next; draw();
      if (motion && size && typeof layer.animate === 'function') layer.animate([{opacity: .35}, {opacity: 1}], {duration: 420, easing: 'ease-out'});
    },
    /** Drift only while the cabinet is closed and motion is allowed; reduced motion keeps every band at rest. */
    setMotion(next) { if (next !== motion) { motion = next; applyMotion(); } },
    /** How much of its light the candle gives (plate/room.js candleCatch); mixed in encoded colour, as the page does. */
    setBurn(burn) { candle.style.opacity = burn < 1 ? (burn ** .4545).toFixed(3) : ''; },
    /**
     * The sheet for whoever lights it from the hand (plate/ground-shadow.js): its fibres, a grey picture laid from the stage's top left corner
     * at one pixel a CSS pixel, and the ward's pattern as a watermark tile at `markDpr`; `color`, the sheet's own; `read`, the boxes with words in them, where the
     * light holds back. A new object when any of it changes; null by day.
     */
    paper: () => held,
    /** Paper and bands at rest, for the "save image" export. */
    compose(ctx, width, height) {
      if (!size) return;
      ctx.drawImage(paper, 0, 0, width, height);
      const scale = width / size.width;
      for (const s of sprites.filter(s => s.band)) ctx.drawImage(s.canvas, s.canvas.offsetLeft * scale, s.canvas.offsetTop * scale, s.canvas.width / size.dpr * scale, s.canvas.height / size.dpr * scale);
      if (night) { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(candle, 0, 0, width, height); ctx.restore(); }
    },
    destroy() { clearSprites(); paper.width = paper.height = moon.width = moon.height = candle.width = candle.height = 0; layer.remove(); images.clear(); size = null; },
  };
}

function paintPaper(ctx, width, height, keep, style, fibre, foil) {
  // Light falls on the cabinet: the paper is brightest behind it and sinks toward the corners.
  const zone = centreZone(keep), cx = (zone.left + zone.right) / 2, cy = (zone.top + zone.bottom) / 2;
  const reach = Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy));
  const base = ctx.createRadialGradient(cx, cy, 0, cx, cy, reach);
  base.addColorStop(0, style.getPropertyValue('--washi-centre'));
  base.addColorStop(1, style.getPropertyValue('--washi-edge'));
  ctx.fillStyle = base; ctx.fillRect(0, 0, width, height);
  if (fibre) {
    ctx.save();
    ctx.globalAlpha = Number(style.getPropertyValue('--washi-stage-strength'));
    ctx.fillStyle = ctx.createPattern(fibre, 'repeat');
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
  if (foil) {
    // The two banks run in from opposite edges. Split in the clear part of the tile
    // so the middle remains bare even when the ward caption is at the very top.
    const bank = foil.width / 2, span = Math.min(width * .42, bank), depth = span * foil.height / bank;
    ctx.save();
    ctx.globalAlpha = .84;
    ctx.drawImage(foil, 0, 0, bank, foil.height, 0, 0, span, depth);
    ctx.drawImage(foil, bank, 0, bank, foil.height, width - span, height * .67, span, depth);
    ctx.restore();
  }
}

/** Pixels of the watermark tile a CSS pixel. */
const MARK_DPR = 2;
/** Pixels of the night's light picture a CSS pixel: light on paper has no detail finer. */
const LIGHT_SCALE = 1 / 4;
/**
 * The night's light on the sheet, as two pictures: the moon alone, and the moon with the candle. The candle is that of plate/room.js where the
 * cabinet's camera sees the paper, over the moon's share and the moon through the shoji: the same light, in the same shares, as the one the
 * cabinet's shadow is taken out of (plate/ground-shadow.js).
 */
function paintLight(moonlit, candlelit, width, height, p) {
  const w = Math.max(1, Math.round(width * LIGHT_SCALE)), h = Math.max(1, Math.round(height * LIGHT_SCALE));
  const {at, color} = ROOM.candle, sky = ROOM.shadow.night.sky, moon = ROOM.key.night.map(v => v / Math.max(...ROOM.key.night));
  const unit = 2 * baseHalf(width / height).halfW / w; // plate units a pixel
  const view = normalize(subtract(TARGET, EYE)), right = normalize(cross(view, [0, 1, 0])), up = cross(right, view);
  // Where a pixel sees the paper moves evenly with its column and its row: from the candle to the paper under the first, and what each step adds.
  const seen = (x, y) => {
    const eye = TARGET.map((v, i) => v + right[i] * (x + .5 - w / 2) * unit + up[i] * (h / 2 - y - .5) * unit), run = (PAPER_Y - eye[1]) / view[1];
    return [eye[0] + view[0] * run - at[0], eye[2] + view[2] * run - at[2]];
  };
  const first = seen(0, 0), column = subtract(seen(1, 0), first), row = subtract(seen(0, 1), first);
  const rise2 = (at[1] - PAPER_Y) ** 2, middle = at[0] ** 2 + rise2 + at[2] ** 2;
  const lit = new Float32Array(w * h); // the candle's light, 1 under the box's middle
  let most = 0; // in the corner by the candle: the paper at its brightest
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const dx = first[0] + column[0] * x + row[0] * y, dz = first[1] + column[1] * x + row[1] * y;
    lit[i] = (middle / (dx * dx + rise2 + dz * dz)) ** 1.5;
    if (lit[i] > most) most = lit[i];
  }
  for (const [canvas, burn] of [[moonlit, 0], [candlelit, 1]]) {
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx?.createImageData) return;
    const pixels = ctx.createImageData(w, h), full = (1 - sky) * most;
    // One curve a channel: light over full light, encoded.
    const curves = color.map((c, k) => Uint8ClampedArray.from({length: 1024}, (_, n) => 255 * Math.min(1, (sky * moon[k] + (1 - sky) * c * burn * most * n / 1023) / full) ** .4545));
    for (let i = 0; i < lit.length; i++) {
      const n = Math.round(lit[i] / most * 1023);
      pixels.data[i * 4] = curves[0][n]; pixels.data[i * 4 + 1] = curves[1][n]; pixels.data[i * 4 + 2] = curves[2][n]; pixels.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    ctx.setTransform(LIGHT_SCALE, 0, 0, LIGHT_SCALE, 0, 0); ctx.globalCompositeOperation = 'lighter';
    paintRoom(ctx, width, height, p, LIGHT_SCALE);
  }
}

/**
 * The room the cabinet sits in, as light only: panes of a shoji fallen slantwise across the sheet from the upper left, far
 * weaker than the cabinet itself. The cabinet's own shadow is its renderer's (plate/ground-shadow.js).
 */
function paintRoom(ctx, width, height, p, scale = 1) {
  // Shoji light.
  const cell = Math.max(40, Math.min(width, height) * .12), gap = cell * .09, cols = 4, rows = 3;
  ctx.save();
  ctx.translate(width * .05, height * .12); ctx.transform(1, .16, -.46, 1, 0, 0);
  ctx.shadowBlur = cell * .22 * scale; // a blur does not follow the context's transform
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = p.shojiAlpha * (1 - r / rows * .55) * (1 - c / cols * .6);
    ctx.fillStyle = ctx.shadowColor = `${p.shoji}${a.toFixed(3)})`;
    ctx.fillRect(c * cell + gap, r * cell * 1.3 + gap, cell - gap * 2, cell * 1.3 - gap * 2);
  }
  ctx.restore();
}

/**
 * The ward's ground pattern, woven into the paper: absent behind the cabinet, rising toward the edges of the sheet.
 * Baked once per draw; nothing here runs per frame.
 */
function paintMotif(doc, ctx, width, height, dpr, keep, p, name) {
  const stamp = motifStamp(doc, width, dpr, p.motifInk, name), sheet = doc.createElement('canvas');
  let s = null;
  try { s = sheet.getContext('2d'); } catch { return; }
  if (!s || !stamp) return;
  sheet.width = Math.max(1, Math.round(width * dpr)); sheet.height = Math.max(1, Math.round(height * dpr));
  const pattern = s.createPattern(stamp, 'repeat');
  if (!pattern) return;
  s.fillStyle = pattern; s.fillRect(0, 0, sheet.width, sheet.height);
  // Keep the pattern off the cabinet: clear in the middle, full strength only near the corners.
  const zone = centreZone(keep), cx = (zone.left + zone.right) / 2 * dpr, cy = (zone.top + zone.bottom) / 2 * dpr;
  const inner = Math.max(zone.right - zone.left, zone.bottom - zone.top) * .8 * dpr;
  const reach = Math.hypot(Math.max(cx, sheet.width - cx), Math.max(cy, sheet.height - cy));
  const mask = s.createRadialGradient(cx, cy, Math.min(inner, reach * .5), cx, cy, reach);
  mask.addColorStop(0, 'rgba(0,0,0,0)'); mask.addColorStop(.45, 'rgba(0,0,0,.55)'); mask.addColorStop(1, 'rgba(0,0,0,1)');
  s.globalCompositeOperation = 'destination-in'; s.fillStyle = mask; s.fillRect(0, 0, sheet.width, sheet.height);
  ctx.globalAlpha = p.motif; ctx.drawImage(sheet, 0, 0, width, height); ctx.globalAlpha = 1;
  sheet.width = sheet.height = stamp.width = stamp.height = 0;
}

/** One tile of a ward's pattern as a canvas, `dpr` pixels a CSS pixel; null without one. The faint print in the sheet's corners and its watermark (paper()) are this same tile. */
function motifStamp(doc, width, dpr, ink, name) {
  const tile = name && MOTIFS[name]?.(), stamp = doc.createElement('canvas');
  let t = null;
  try { t = stamp.getContext('2d'); } catch { return null; }
  if (!tile || !t) return null;
  const cell = Math.max(26, Math.min(38, width * .08)) * tile.cell * dpr;
  stamp.width = Math.max(8, Math.round(cell)); stamp.height = Math.max(8, Math.round(stamp.width * tile.h / tile.w));
  const sx = stamp.width / tile.w, sy = stamp.height / tile.h, /** @type {(p: number[]) => [number, number]} */ at = ([x, y]) => [x * sx, y * sy];
  t.strokeStyle = t.fillStyle = ink; t.lineWidth = dpr; t.lineJoin = t.lineCap = 'round';
  for (const line of tile.lines ?? []) { t.beginPath(); line.forEach((point, i) => (i ? t.lineTo(...at(point)) : t.moveTo(...at(point)))); t.stroke(); }
  for (const [cx, cy, r] of tile.circles ?? []) { t.beginPath(); t.ellipse(cx * sx, cy * sy, r * sx, r * sy, 0, 0, Math.PI * 2); t.stroke(); }
  t.globalAlpha = .45;
  for (const shape of tile.fills ?? []) { t.beginPath(); shape.forEach((point, i) => (i ? t.lineTo(...at(point)) : t.moveTo(...at(point)))); t.closePath(); t.fill(); }
  return stamp;
}

/** Wobbly stadium path: hand-painted edges, ends slightly flattened or swollen. */
function stadium(path, seg, rand) {
  const r = seg.h / 2, left = seg.x0 + r, right = Math.max(left + 1, seg.x1 - r);
  const ph = [rand() * 6.28, rand() * 6.28, rand() * 6.28, rand() * 6.28];
  const wobble = (x, k) => Math.sin(x / 57 + ph[k]) * seg.h * .04 + Math.sin(x / 19 + ph[k + 1]) * seg.h * .018;
  const steps = Math.max(6, Math.ceil((right - left) / 9));
  for (let i = 0; i <= steps; i++) { const x = left + (right - left) * i / steps, y = seg.cy - r + wobble(x, 0); i ? path.lineTo(x, y) : path.moveTo(x, y); }
  path.ellipse(right, seg.cy, r * (.9 + rand() * .35), r, 0, -Math.PI / 2, Math.PI / 2);
  for (let i = steps; i >= 0; i--) { const x = left + (right - left) * i / steps; path.lineTo(x, seg.cy + r + wobble(x, 2)); }
  path.ellipse(left, seg.cy, r * (.9 + rand() * .35), r, 0, Math.PI / 2, Math.PI * 1.5);
  path.closePath();
}

/**
 * One band as its own sprite canvas, positioned in the layer. The union of its segments is painted opaque first
 * (outline under fill, so only the outer edge survives), then laid onto the sprite at the theme alpha; gold dust goes on top.
 */
function paintBand(doc, band, p, dpr) {
  const rand = random(band.seed), pad = Math.ceil(band.h * .9), length = band.x1 - band.x0;
  const w = Math.ceil(length + pad * 2), h = Math.ceil(band.h + pad * 2);
  const shape = doc.createElement('canvas'), sprite = doc.createElement('canvas');
  shape.width = sprite.width = Math.max(1, Math.round(w * dpr)); shape.height = sprite.height = Math.max(1, Math.round(h * dpr));
  let s = null, out = null;
  try { s = shape.getContext('2d'); out = sprite.getContext('2d'); } catch { return null; }
  if (!s || !out || typeof Path2D === 'undefined') return null;
  s.setTransform(dpr, 0, 0, dpr, pad * dpr, pad * dpr); out.setTransform(dpr, 0, 0, dpr, pad * dpr, pad * dpr);
  const union = new Path2D(), segments = bandSegments(band);
  for (const seg of segments) { const one = new Path2D(); stadium(one, seg, rand); union.addPath(one); s.lineWidth = 2.2; s.strokeStyle = p.edge; s.stroke(one); }
  const fill = s.createLinearGradient(0, 0, 0, band.h);
  fill.addColorStop(0, p.fillDeep); fill.addColorStop(.4, p.fill); fill.addColorStop(1, p.fillDeep);
  s.fillStyle = fill; s.fill(union);
  // Kindei is never even: pools where the mud gathered, then short brush marks along the band.
  s.save(); s.clip(union);
  for (let i = 0, pools = Math.max(3, Math.round(length / 45)); i < pools; i++) {
    const px = rand() * length, py = rand() * band.h, rx = band.h * (.6 + rand() * 1.4);
    const pool = s.createRadialGradient(px, py, 0, px, py, rx);
    pool.addColorStop(0, rand() < .55 ? p.poolLight : p.poolDark); pool.addColorStop(1, 'rgba(0,0,0,0)');
    s.fillStyle = pool; s.fillRect(px - rx, py - rx, rx * 2, rx * 2);
  }
  s.lineCap = 'round';
  for (let i = 0, strokes = Math.round(length / 12); i < strokes; i++) {
    const sx = rand() * length, sy = rand() * band.h, len = 14 + rand() * 46;
    s.strokeStyle = rand() < .5 ? p.poolLight : p.poolDark; s.lineWidth = .5 + rand() * .9;
    s.beginPath(); s.moveTo(sx, sy); s.bezierCurveTo(sx + len * .33, sy + (rand() - .5) * 2, sx + len * .66, sy + (rand() - .5) * 2, sx + len, sy + (rand() - .5) * 1.4); s.stroke();
  }
  s.restore();
  out.setTransform(1, 0, 0, 1, 0, 0); out.globalAlpha = p.alpha; out.drawImage(shape, 0, 0); out.globalAlpha = 1;
  out.setTransform(dpr, 0, 0, dpr, pad * dpr, pad * dpr);
  // Sunago: dust thickest along the band edges, thinning into the paper; a few kirikane squares.
  for (let i = 0, dust = Math.round(length / 2.2); i < dust; i++) {
    const seg = segments[Math.floor(rand() * segments.length)], x = seg.x0 + rand() * (seg.x1 - seg.x0);
    const side = rand() < .5 ? -1 : 1, spread = Math.pow(rand(), 2.4) * band.h * .8, size = .5 + rand() * 1.2;
    out.fillStyle = `${p.dust}${(p.dustAlpha * (1 - spread / band.h)).toFixed(3)})`;
    out.fillRect(x, seg.cy + side * (seg.h * .42 + spread), size, size);
  }
  for (let i = 0, cut = Math.round(length / 70); i < cut; i++) {
    const x = rand() * length, y = rand() * band.h, k = 1.6 + rand() * 2.2;
    out.save(); out.translate(x, y); out.rotate(rand() * Math.PI / 2);
    out.fillStyle = `${p.dust}${(p.dustAlpha * .9).toFixed(3)})`; out.fillRect(-k / 2, -k / 2, k, k); out.restore();
  }
  shape.width = shape.height = 0;
  sprite.style.width = `${w}px`; sprite.style.height = `${h}px`;
  sprite.style.left = `${band.x0 - pad}px`; sprite.style.top = `${band.y - band.h / 2 - pad}px`;
  return sprite;
}
