// Writes one page to listen to the garden with (docs/adr/0067): the site's own lines (ambience.js), each layer on a switch of its own, over the window it is heard
// from. Takes the pictures from a built page. Usage: node scripts/ambience-audition.mjs <out.html> [url]
import {readFileSync, writeFileSync} from 'node:fs';
import {CUES} from '../src/studies/toji/sound.js';
import {gardenCode} from './lib/garden-code.mjs';
import {PAGE_OPEN, connectCdp, launchTempChrome, sleep, waitForChrome} from './lib/plate-env.mjs';

const [out, url = 'http://127.0.0.1:3126/'] = process.argv.slice(2), PORT = 9396;
if (!out) { console.error('usage: node scripts/ambience-audition.mjs <out.html> [url]'); process.exit(2); }
/** Each season's day and the hours of its first and last light, Japan time. */
const DAYS = {spring: ['2026-04-05', '05:45', '18:05'], summer: ['2026-07-25', '05:10', '18:50'], autumn: ['2026-11-25', '06:50', '16:35'], winter: ['2027-01-20', '07:15', '17:00']};
const HOURS = {dawn: day => [`${day[0]}T${day[1]}+09:00`, 0], noon: day => [`${day[0]}T12:00+09:00`, 0], dusk: day => [`${day[0]}T${day[2]}+09:00`, 0], south: () => ['steady', 1]};

launchTempChrome({port: PORT, extraArgs: ['--mute-audio', '--force_high_performance_gpu']}); await waitForChrome(PORT);
const {send, evalJs} = await connectCdp(PORT, {throwOnException: true}), pictures = {};
await send('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 1, mobile: false});
for (const [season, day] of Object.entries(DAYS)) {
  for (const [slot, hour] of Object.entries(HOURS)) {
    const [at, night] = hour(day);
    await send('Page.navigate', {url: `${url}?at=${encodeURIComponent(at)}&night=${night}&season=${season}`}); await sleep(300);
    for (let i = 0; i < 150 && !await evalJs(`${PAGE_OPEN} && Boolean(document.querySelector('#scene')?.dataset.renderedWard)`).catch(() => false); i++) await sleep(100);
    await evalJs(`document.head.insertAdjacentHTML('beforeend', '<style>.cabinet-frame :is(.cabinet-verse,.stage-caption,.season-picker,.garden-switch,.cabinet-actions,.ward-select,.open-box){visibility:hidden!important}</style>')`);
    await sleep(700);
    pictures[`${season}.${slot}`] = `data:image/webp;base64,${(await send('Page.captureScreenshot', {format: 'webp', quality: 72, clip: {x: 0, y: 92, width: 1424, height: 712, scale: .7}})).result.data}`;
  }
}
await send('Browser.close').catch(() => {});

const engine = await gardenCode('iife');
/** The lid's sound, as loud as on the site: something to say "louder" or "softer" against. */
const lid = readFileSync(new URL(`../src/studies/toji/sfx/${CUES.open.id}.ogg`, import.meta.url)).toString('base64');
/** What each layer is, for the reader. */
const LAYERS = {
  wind: ['風與葉', '先吹過竹垣後的樹林，不到一秒後才到窗前的楓。冬天沒有葉聲，只剩悶低的風。'],
  uguisu: ['鶯', '「ホーホケキョ」，隔十幾秒一聲，在樹林那邊。'],
  aburazemi: ['油蟬', '「ジリジリ」，一次十幾秒，遠處。'],
  higurashi: ['蜩', '「カナカナ」，只在清晨與黃昏，多半兩隻輪流。'],
  suzumushi: ['鈴蟲', '「リーン、リーン」，在近處的苔地。'],
  aobazuku: ['青葉木菟', '貓頭鷹的一種，兩聲一組「ホッホウ」，很遠，隔半分鐘到一分鐘。'],
  enma: ['閻魔蟋蟀', '「コロコロ、リー」。'],
  kanetataki: ['鉦叩', '「チン、チン、チン」，在修剪過的灌木裡，最輕。'],
  thaw: ['融雪', '有太陽的中午和下午，雪水從屋簷滴下來，有的落進手水鉢。'],
  slide: ['落雪', '枝上的雪滑下來的悶聲，隔半分鐘到一分半鐘。'],
};
writeFileSync(out, `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>京都書房的環境音：試聽</title>
<style>
:root { color-scheme:dark; --ink:#f1e8d8; --muted:#b9ab95; --line:#6d5d4c; --gold:#e2c37c; --ground:#1d1713; --sheet:#2b231d; }
* { box-sizing:border-box; } body { margin:0; background:var(--ground); color:var(--ink); font:16px/1.75 "Noto Serif TC","Yu Mincho","PMingLiU",serif; }
main { max-width:980px; margin:0 auto; padding:20px 16px 48px; } h1 { font-size:22px; margin:0 0 4px; letter-spacing:.08em; } p { margin:0 0 14px; color:var(--muted); }
.window { position:relative; } .window img { display:block; width:100%; aspect-ratio:2; object-fit:cover; border:1px solid var(--line); }
.rows { display:grid; gap:10px; margin:14px 0; } .row { display:flex; flex-wrap:wrap; gap:8px; }
button { font:inherit; color:inherit; background:var(--sheet); border:1px solid var(--line); min-height:44px; padding:6px 16px; cursor:pointer; } button:hover { border-color:var(--gold); }
button[aria-pressed=true] { border-color:var(--gold); color:var(--gold); } button:focus-visible { outline:2px solid var(--gold); outline-offset:2px; }
#play { font-size:18px; min-width:9em; min-height:52px; }
ul { list-style:none; margin:0; padding:0; } li { display:grid; grid-template-columns:7em 1fr auto; gap:4px 14px; align-items:center; padding:10px 0; border-top:1px solid var(--line); } li span { color:var(--muted); }
@media (max-width:600px) { li { grid-template-columns:1fr auto; } li span { grid-column:1/-1; grid-row:2; } }
</style></head><body><main>
<h1>京都書房的環境音：試聽</h1>
<p>選季節與時刻，按「播放」。每種聲音都能單獨關掉，或只聽那一種。音量和放在網站上時一樣，刻意很小聲。覺得太大或太小時，跟網站現有的開蓋聲比，告訴我差多少就好。</p>
<div class="window"><img id="picture" alt=""></div>
<div class="rows"><div class="row" id="seasons"></div><div class="row" id="hours"></div><div class="row"><button id="play" aria-pressed="false">播放</button><button id="lid">開蓋聲（對照用）</button></div></div>
<ul id="layers"></ul>
</main>
<script>${engine}</script>
<script>
const {createAmbience, GARDEN, AMBIENCE_SPEC} = Garden, PICTURES = ${JSON.stringify(pictures)}, LAYERS = ${JSON.stringify(LAYERS)};
const SEASONS = {spring: '春', summer: '夏', autumn: '秋', winter: '冬'}, HOURS = {dawn: '清晨', noon: '白天', dusk: '黃昏', south: '夜'};
const state = {season: 'spring', slot: 'noon', on: false, off: new Set(), solo: null}, $ = id => document.getElementById(id);
let ctx = null, now = null, turn = 0;
const layersHere = () => ['wind', ...Object.keys(GARDEN[state.season].heard).filter(v => GARDEN[state.season].heard[v].includes(state.slot))];
async function play() {
  const mine = ++turn, gone = now; now = null;
  if (gone) { gone.level.gain.setTargetAtTime(0, ctx.currentTime, .15); clearInterval(gone.timer); setTimeout(() => { gone.place.end(); gone.level.disconnect(); }, 900); }
  if (!state.on) return;
  ctx ??= new AudioContext(); await ctx.resume();
  const heardNow = layersHere().filter(l => state.solo ? l === state.solo : !state.off.has(l)), all = GARDEN[state.season];
  const garden = {...GARDEN, [state.season]: {leaves: heardNow.includes('wind') ? all.leaves : null, heard: Object.fromEntries(heardNow.filter(l => l !== 'wind').map(l => [l, [state.slot]]))}};
  const level = ctx.createGain(); level.connect(ctx.destination);
  const place = await createAmbience(ctx, level, {garden});
  if (mine !== turn) { place.end(); level.disconnect(); return; }
  const scene = {season: state.season, slot: state.slot}, step = () => place.step(scene); step();
  now = {place, level, timer: setInterval(step, AMBIENCE_SPEC.stepMs)};
}
function button(text, pressed, act) { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; if (pressed !== null) b.setAttribute('aria-pressed', pressed); b.onclick = act; return b; }
function draw() {
  $('picture').src = PICTURES[state.season + '.' + state.slot]; $('picture').alt = SEASONS[state.season] + '，' + HOURS[state.slot] + '的窗外';
  $('seasons').replaceChildren(...Object.entries(SEASONS).map(([k, t]) => button(t, k === state.season, () => { state.season = k; state.solo = null; change(); })));
  $('hours').replaceChildren(...Object.entries(HOURS).map(([k, t]) => button(t, k === state.slot, () => { state.slot = k; state.solo = null; change(); })));
  $('play').textContent = state.on ? '停止' : '播放'; $('play').setAttribute('aria-pressed', state.on);
  $('layers').replaceChildren(...layersHere().map(l => {
    const li = document.createElement('li'), name = document.createElement('strong'), what = document.createElement('span'), row = document.createElement('div'); row.className = 'row';
    [name.textContent, what.textContent] = LAYERS[l] ?? [l, ''];
    row.append(button(state.off.has(l) ? '關著' : '開著', !state.off.has(l), () => { state.off.has(l) ? state.off.delete(l) : state.off.add(l); change(); }), button('只聽這個', state.solo === l, () => { state.solo = state.solo === l ? null : l; state.on = true; change(); }));
    li.append(name, what, row); return li;
  }));
}
function change() { draw(); void play(); }
const lid = Uint8Array.from(atob('${lid}'), c => c.charCodeAt(0)).buffer;
$('lid').onclick = async () => { ctx ??= new AudioContext(); await ctx.resume(); const s = ctx.createBufferSource(); s.buffer = await ctx.decodeAudioData(lid.slice(0)); s.connect(ctx.destination); s.start(); };
$('play').onclick = () => { state.on = !state.on; change(); };
draw();
</script></body></html>
`);
console.log(out);
process.exit(0);
