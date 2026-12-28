// Reshoots all README pictures (home cabinet views and ward volume list/map views) and the OG source from the live app
// (three.js and Leaflet on the shared headless Chrome).
// Usage: node scripts/readme-shots.mjs [outDir]   (the dev server must be on 127.0.0.1:3000)
// Writes PNGs (of a `motion` shot also its frames, <name>/0000.png …) and shots.json (the list scripts/readme-shots.py converts) to outDir (default .shots/readme). Converting to
// WebP / JPEG and copying into docs/images and public/ is done by readme-shots.py so this script needs no image library.
// A shot whose ward, view mode, map tiles/markers, theme, language or renderer is not what it asked for is not written,
// and the script exits 1.
import {readFileSync, writeFileSync, mkdirSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {FEEL} from '../src/studies/toji/feel.js';
import {SHARED_DEBUG_PORT, DEV_HOME_URL, ensureSharedChrome, connectCdp, sleep, wardId, PLATE_READY} from './lib/plate-env.mjs';

/** The README layout (README*.md link docs/images/<name>.webp) and the OG crop (readme-shots.py) depend on these. */
export const README_SHOTS = [
  {name: 'home-night', ward: 'sakyo', night: true, lang: 'zh', size: [1440, 900, 1], light: [.36, .42], motion: true},
  {name: 'home-night-ja', ward: 'sakyo', night: true, lang: 'ja', size: [1440, 900, 1], light: [.36, .42], motion: true},
  {name: 'home-day', ward: 'kita', night: false, lang: 'zh', size: [1440, 900, 1], light: [.40, .45]},
  {name: 'lid', ward: 'sakyo', night: true, lang: 'zh', size: [1440, 900, 1], light: [.45, .70], open: true},
  {name: 'mobile-home', ward: 'sakyo', night: true, lang: 'zh', size: [390, 844, 2], light: [.40, .55]},
  {name: 'volume', ward: 'sakyo', night: true, lang: 'zh', size: [1440, 900, 1], volume: 'card'},
  {name: 'volume-map', ward: 'sakyo', night: true, lang: 'zh', size: [1440, 900, 1], volume: 'map'},
  {name: 'mobile-volume', ward: 'sakyo', night: true, lang: 'zh', size: [390, 844, 2], volume: 'card'},
  {name: 'og', ward: 'sakyo', night: true, lang: 'zh', size: [1440, 900, 1], light: [.36, .42], bare: true},
];
/** A motion shot is one round of the candle's loop: the hand's light goes once round over the lid (shares of the canvas about shot.light) and is back where it began. */
const {period: MOTION_MS} = JSON.parse(readFileSync(new URL('../src/studies/toji/plate/room/flame.json', import.meta.url), 'utf8'));
const MOTION_FPS = 12, MOTION_ROUND = [.16, .12];
/** The page's clock: the real one until __hold(), then moved on by __step(ms), so that each frame is taken however long it takes. */
const HELD_CLOCK = `(()=>{const now=performance.now.bind(performance),raf=requestAnimationFrame.bind(window),cancel=cancelAnimationFrame.bind(window),waiting=new Map();let held=null,id=1e6;
  performance.now=()=>held??now();
  window.requestAnimationFrame=f=>{if(held===null)return raf(t=>f(held??t));waiting.set(++id,f);return id};
  window.cancelAnimationFrame=i=>{waiting.delete(i);cancel(i)};
  window.__hold=()=>{held=now()};
  window.__step=ms=>new Promise(done=>raf(()=>{held+=ms;const due=[...waiting.values()];waiting.clear();for(const f of due)f(held);raf(()=>done(held))}))})()`;
/** The OG card is a crop of the box: what stands on the page around it would be cut through. */
const KEYLESS_CSS = '.bunko canvas:focus-visible{outline:none!important}'; // the wards are gone through by key here, and the ring that shows a visitor where the keys go is not part of the picture
const BARE_CSS = '.cabinet-frame :is(.cabinet-actions,.ward-select,.open-box,.season-picker,.stage-caption,.track,.era-panel,.cabinet-verse,.seal){visibility:hidden!important}';
/** The page opens in the night theme and Chinese (App.tsx, useKyotoEngine.ts) and keeps neither between visits. */
const DEFAULT_NIGHT = true, DEFAULT_LANG = 'zh';
/** BunkoTools.tsx names its buttons with data-tool. */
const THEME_BUTTON = `.bunko-tools [data-tool=theme]`, LANG_BUTTON = `.bunko-tools [data-tool=language]`;
/** DetailView.tsx: the view-switch list button first, the map button second. */
const VOLUME_LIST_BUTTON = `.view-switch button:nth-child(1)`, VOLUME_MAP_BUTTON = `.view-switch button:nth-child(2)`;
/** study.js syncCabinet: "#cabinet-context" is "<wardName> · NN / 11" (wardName comes from WARD_NAMES). */
const CABINET_CONTEXT_SEP = ' · ';
/** Below this width the page is emulated as a phone. */
const MOBILE_BELOW_PX = 700;
/** The lid picture shows the scrolls under the rising lid with the lid still in frame: #scene data-opening (0..1), read
 * right after the capture, must lie in LID_OPENING_RANGE. The capture is started at LID_TRIGGER_OPENING because the lid
 * keeps rising while the picture is taken; a shot outside the range is taken again, up to MAX_ATTEMPTS times. */
// The lid rises about .25 while one capture runs on this machine (2026-12-06; it was about .45 when .3 was chosen), so the
// trigger sits that far under the middle of the range. It depends on capture speed: retune it when every attempt misses one way.
// Past FEEL.handOverAt the middle roll leaves and the volume comes over the box.
const LID_TRIGGER_OPENING = .45, LID_OPENING_RANGE = [.6, FEEL.handOverAt], LID_POLL_MS = 16, LID_POLLS = 300, MAX_ATTEMPTS = 3;
/** One step past every ward of the cabinet ring is enough to reach any of them. */
const MAX_WARD_STEPS = 12;
/** The hand light arrives from a little up and left of where it rests, as a pointer would. */
const LIGHT_APPROACH_PX = [-30, -20];
const READY_POLLS = 150, POLL_MS = 200, SWITCH_POLLS = 40, SWITCH_POLL_MS = 150;
const TOGGLE_MS = 300, AFTER_SWITCH_MS = 400, APPROACH_MS = 120, SETTLE_MS = 1500;
/** Lid opening + UNROLL_MS (src/lib/unroll.ts) + ward spot load, polled at POLL_MS intervals. */
const VOLUME_POLLS = 80;
/** Lets fonts and final card layout settle after DetailView's unroll completes and cards finish batch-mounting. */
const VOLUME_SETTLE_MS = 400;
/** Lazy ClusterMap chunk + Leaflet fitBounds zoom + OpenStreetMap tile fetches, polled at POLL_MS intervals. */
const MAP_POLLS = 100;
/** Covers Leaflet's 200 ms .leaflet-tile opacity fade-in and any late fitBounds tile requests before re-checking tiles. */
const MAP_SETTLE_MS = 600;

const outDir = process.argv[2] ?? '.shots/readme';
mkdirSync(outDir, {recursive: true});
await ensureSharedChrome();
const {target, ws, send, evalJs, logs} = await connectCdp(SHARED_DEBUG_PORT);
await send('Page.addScriptToEvaluateOnNewDocument', {source: HELD_CLOCK});
const scene = `document.querySelector('#scene')`;
const key = async (k, code, vk) => {
  await send('Input.dispatchKeyEvent', {type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk});
  await send('Input.dispatchKeyEvent', {type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk});
};
let failed = 0;
const written = [];

async function attempt(shot) {
  const [w, h, dpr] = shot.size;
  await send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: dpr, mobile: w < MOBILE_BELOW_PX});
  await send('Page.navigate', {url: DEV_HOME_URL});
  for (let i = 0; i < READY_POLLS && !(await evalJs(PLATE_READY)); i++) await sleep(POLL_MS);
  if (shot.night !== DEFAULT_NIGHT) { await evalJs(`document.querySelector('${THEME_BUTTON}').click()`); await sleep(TOGGLE_MS); }
  if (shot.lang !== DEFAULT_LANG) { await evalJs(`document.querySelector('${LANG_BUTTON}').click()`); await sleep(TOGGLE_MS); }
  const want = wardId(shot.ward);
  await evalJs(`${scene}.focus({preventScroll:true})`);
  for (let i = 0; i < MAX_WARD_STEPS; i++) {
    const before = await evalJs(`${scene}.dataset.ward`);
    if (before === want) break;
    await key('ArrowRight', 'ArrowRight', 39);
    // One press is one ward: wait until the ward has changed and the switch has finished before the next press.
    for (let k = 0; k < SWITCH_POLLS; k++) {
      await sleep(SWITCH_POLL_MS);
      if ((await evalJs(`${scene}.dataset.ward`)) !== before && (await evalJs(`${scene}.dataset.bookState`)) === 'closed') break;
    }
    await sleep(AFTER_SWITCH_MS);
  }
  await evalJs(`window.scrollTo(0,0)`);
  await evalJs(`document.head.append(Object.assign(document.createElement('style'), {textContent: ${JSON.stringify(KEYLESS_CSS + (shot.bare ? BARE_CSS : ''))}}))`);
  if (shot.volume) return attemptVolume(shot, want);
  const r = await evalJs(`(()=>{const c=${scene}.getBoundingClientRect();return [c.x,c.y,c.width,c.height];})()`);
  const x = r[0] + r[2] * shot.light[0], y = r[1] + r[3] * shot.light[1];
  await send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: x + LIGHT_APPROACH_PX[0], y: y + LIGHT_APPROACH_PX[1]});
  await sleep(APPROACH_MS);
  await send('Input.dispatchMouseEvent', {type: 'mouseMoved', x, y});
  await sleep(SETTLE_MS);
  if (shot.open) {
    await evalJs(`${scene}.focus({preventScroll:true})`);
    await key('Enter', 'Enter', 13);
    for (let i = 0; i < LID_POLLS && Number(await evalJs(`${scene}.dataset.opening`)) < LID_TRIGGER_OPENING; i++) await sleep(LID_POLL_MS);
  }
  const png = await send('Page.captureScreenshot', {format: 'png'});
  // {}: a slow capture let the volume take the box's place; every check below then fails and the shot is taken again.
  const state = await evalJs(`${scene} && ({ward:${scene}.dataset.ward, renderer:${scene}.dataset.renderer, opening:${scene}.dataset.opening,
    theme:document.documentElement.dataset.theme, lang:document.querySelector('.kyoto-app')?.getAttribute('lang')})`) ?? {};
  const problems = [
    state.ward !== want && `ward ${state.ward}`,
    state.renderer !== 'three' && `renderer ${state.renderer}`,
    state.theme !== (shot.night ? 'dark' : 'light') && `theme ${state.theme}`,
    !String(state.lang).startsWith(shot.lang) && `lang ${state.lang}`,
    (shot.open ? !(Number(state.opening) >= LID_OPENING_RANGE[0] && Number(state.opening) <= LID_OPENING_RANGE[1]) : Number(state.opening) > 0) &&
      `opening ${state.opening}`,
  ].filter(Boolean);
  if (shot.motion && !problems.length) await takeMotion(shot, r);
  return {png, state, problems};
}

async function takeMotion(shot, [left, top, width, height]) {
  const dir = join(outDir, shot.name), frames = Math.round(MOTION_MS / 1000 * MOTION_FPS);
  rmSync(dir, {recursive: true, force: true}); mkdirSync(dir, {recursive: true});
  await evalJs('__hold()');
  for (let i = 0; i < frames; i++) {
    const turn = i / frames * 2 * Math.PI, x = left + width * (shot.light[0] + MOTION_ROUND[0] * (1 - Math.cos(turn))), y = top + height * (shot.light[1] + MOTION_ROUND[1] * Math.sin(turn));
    await send('Input.dispatchMouseEvent', {type: 'mouseMoved', x, y});
    await send('Runtime.evaluate', {expression: `__step(${1000 / MOTION_FPS})`, awaitPromise: true});
    writeFileSync(join(dir, `${String(i).padStart(4, '0')}.png`), Buffer.from((await send('Page.captureScreenshot', {format: 'png'})).result.data, 'base64'));
  }
  writeFileSync(join(dir, 'fps'), String(MOTION_FPS));
}

const mapReadyExpr = `(() => {
  const container = document.querySelector('.cluster-map .leaflet-container');
  if (!container || container.classList.contains('leaflet-zoom-anim')) return false;
  if (!document.querySelector('.cluster-map .ward-boundary-line')) return false;
  if (document.querySelectorAll('.cluster-map .map-cluster').length === 0) return false;
  const tiles = [...document.querySelectorAll('.cluster-map img.leaflet-tile')];
  return tiles.length > 0 && tiles.every(img => img.complete && img.naturalWidth > 0 && img.classList.contains('leaflet-tile-loaded'));
})()`;

async function attemptVolume(shot, want) {
  const cabinetWard = await evalJs(`${scene}?.dataset.ward`);
  const contextText = await evalJs(`document.querySelector('#cabinet-context')?.textContent ?? ''`);
  const expectedTitle = String(contextText).split(CABINET_CONTEXT_SEP)[0].trim();
  await evalJs(`${scene}.focus({preventScroll:true})`);
  await key('Enter', 'Enter', 13);
  // Wait for lid open, UNROLL_MS (App.tsx unmounts .kyoto-home onEntryComplete), and all card batches (.volume-note).
  for (let i = 0; i < VOLUME_POLLS; i++) {
    const ready = await evalJs(`Boolean(document.querySelector('.detail-view') && !document.querySelector('.kyoto-home') &&
      document.querySelectorAll('.detail-view .spot-entry').length > 0 && document.querySelector('.detail-view .volume-note'))`);
    if (ready) break;
    await sleep(POLL_MS);
  }
  await sleep(VOLUME_SETTLE_MS);
  if (shot.volume === 'map') {
    await evalJs(`document.querySelector('${VOLUME_MAP_BUTTON}')?.click()`);
    for (let i = 0; i < MAP_POLLS; i++) {
      if (await evalJs(mapReadyExpr)) {
        await sleep(MAP_SETTLE_MS);
        if (await evalJs(mapReadyExpr)) break;
      }
      await sleep(POLL_MS);
    }
  }
  const png = await send('Page.captureScreenshot', {format: 'png'});
  const state = await evalJs(`({
    inVolume: Boolean(document.querySelector('.detail-view')),
    homeCovered: !document.querySelector('.kyoto-home'),
    title: document.querySelector('.detail-view .detail-heading h2')?.textContent?.trim() ?? '',
    listPressed: document.querySelector('${VOLUME_LIST_BUTTON}')?.getAttribute('aria-pressed'),
    mapPressed: document.querySelector('${VOLUME_MAP_BUTTON}')?.getAttribute('aria-pressed'),
    isMap: Boolean(document.querySelector('.detail-view .detail-content.is-map')),
    cards: document.querySelectorAll('.detail-view .spot-entry').length,
    clusters: document.querySelectorAll('.cluster-map .map-cluster').length,
    boundary: Boolean(document.querySelector('.cluster-map .ward-boundary-line')),
    tiles: (() => {
      const imgs = [...document.querySelectorAll('.cluster-map img.leaflet-tile')];
      return {total: imgs.length, loaded: imgs.filter(img => img.complete && img.naturalWidth > 0 && img.classList.contains('leaflet-tile-loaded')).length};
    })(),
    theme: document.documentElement.dataset.theme,
    lang: document.querySelector('.kyoto-app')?.getAttribute('lang'),
  })`);
  const problems = [
    cabinetWard !== want && `cabinetWard ${cabinetWard}`,
    !state.inVolume && 'not in volume',
    !state.homeCovered && 'home still mounted',
    (!expectedTitle || state.title !== expectedTitle) && `title ${state.title} != ${expectedTitle}`,
    state.theme !== (shot.night ? 'dark' : 'light') && `theme ${state.theme}`,
    !String(state.lang).startsWith(shot.lang) && `lang ${state.lang}`,
    ...(shot.volume === 'map' ? [
      state.mapPressed !== 'true' && `mapPressed ${state.mapPressed}`,
      !state.isMap && 'not map',
      !(state.clusters > 0) && `clusters ${state.clusters}`,
      !state.boundary && 'missing boundary',
      !(state.tiles.total > 0 && state.tiles.loaded === state.tiles.total) && `tiles ${state.tiles.loaded}/${state.tiles.total}`,
    ] : [
      state.listPressed !== 'true' && `listPressed ${state.listPressed}`,
      state.isMap && 'unexpected map',
      !(state.cards > 0) && `cards ${state.cards}`,
    ]),
  ].filter(Boolean);
  return {png, state: {cabinetWard, expectedTitle, ...state}, problems};
}

for (const shot of README_SHOTS) {
  let result;
  for (let n = 1; n <= MAX_ATTEMPTS; n++) {
    result = await attempt(shot);
    console.log(JSON.stringify({name: shot.name, attempt: n, ok: !result.problems.length, problems: result.problems, state: result.state}));
    if (!result.problems.length) break;
  }
  if (result.problems.length) { failed++; continue; }
  writeFileSync(join(outDir, `${shot.name}.png`), Buffer.from(result.png.result.data, 'base64'));
  written.push(shot.name);
}
writeFileSync(join(outDir, 'shots.json'), JSON.stringify({names: written, complete: !failed}, null, 2));
for (const l of logs) console.log('CONSOLE', l.level, l.text);
await fetch(`http://127.0.0.1:${SHARED_DEBUG_PORT}/json/close/${target.id}`).catch(() => {});
ws.close();
process.exit(failed ? 1 : 0);
