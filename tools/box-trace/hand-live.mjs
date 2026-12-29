// The page by night with the hand's lamp at the places hand.py traced, for hand_model.py --live:
//   node tools/box-trace/hand-live.mjs --url http://127.0.0.1:4173/ [--size 1440x900] [--out .shots/hand-candle/live] [--season autumn] [--port 9391] [--day]
//   <out>/away.png    the hand off the page          <out>/<place>.png   the hand over that place, the interface hidden
//   <out>/live.json   where the picture of the room lies on the page, and the words on the stage, px; what the console said
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {launchTempChrome, waitForChrome, connectCdp, sleep} from '../../scripts/lib/plate-env.mjs';
import {cliArg as arg} from '../../scripts/lib/perf-common.mjs';
import {EYE, TARGET} from '../../src/studies/toji/plate/camera.js';
import {PAPER_Y} from '../../src/studies/toji/plate/box.js';
import {viewBox} from '../../src/studies/toji/view.js';

const [W, H] = arg('size', '1440x900').split('x').map(Number), OUT = arg('out', '.shots/hand-candle/live'), PORT = Number(arg('port', '9391')), DAY = process.argv.includes('--day');
const HANDS = Object.fromEntries([...readFileSync(fileURLToPath(new URL('hand.py', import.meta.url)), 'utf8').match(/^HANDS = \{(.*?)\}/ms)[1].matchAll(/'([\w-]+)': \((-?[\d.]+), (-?[\d.]+)\)/g)].map(([, name, x, z]) => [name, [Number(x), Number(z)]]));
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), unit = a => a.map(v => v / Math.hypot(...a)), cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
const view = unit(sub(TARGET, EYE)), right = unit(cross(view, [0, 1, 0])), up = cross(right, view);
mkdirSync(OUT, {recursive: true});
launchTempChrome({port: PORT, width: W, height: H, extraArgs: ['--force_high_performance_gpu']}); await waitForChrome(PORT);
const {send, evalJs, logs} = await connectCdp(PORT, {throwOnException: true}), mobile = W < 700;
await send('Emulation.setDeviceMetricsOverride', {width: W, height: H, deviceScaleFactor: 1, mobile});
await send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: 'reduce'}]});
await send('Page.navigate', {url: `${arg('url')}?season=${arg('season', 'autumn')}`});
for (let i = 0; i < 300 && !(await evalJs(arg('ready', `!document.getElementById('opening')&&document.querySelector('#scene')?.dataset.renderer==='three'`))); i++) await sleep(150);
if (await evalJs(`document.documentElement.dataset.theme==='dark'`) === DAY) { await evalJs(`document.querySelector('.bunko-tools [data-tool=theme]').click()`); await sleep(1500); }
await sleep(1500);
const rect = q => `(e=>{if(!e)return null;const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})(document.querySelector(${JSON.stringify(q)}))`;
const stage = await evalJs(rect('#scene')), picture = await evalJs(rect(`.room-picture .${DAY ? 'day' : 'night'}`));
// The boxes the lamp holds back from (study.js readOverMist): left, top, right, bottom on the stage.
const read = await evalJs(`['.stage-caption,.cabinet-actions>*','#era-panel'].map(q=>[...document.querySelectorAll(q)].map(e=>e.getBoundingClientRect()).filter(r=>r.width)).filter(g=>g.length).map(g=>[Math.min(...g.map(r=>r.left)),Math.min(...g.map(r=>r.top)),Math.max(...g.map(r=>r.right)),Math.max(...g.map(r=>r.bottom))].map((v,i)=>v-[${stage[0]},${stage[1]}][i%2]))`);
const hide = `(()=>{const s=document.createElement('style');s.id='bare';s.textContent='body *{visibility:hidden!important}#scene,.room-picture,.room-picture *{visibility:visible!important}';document.head.append(s)})()`;
const shot = async name => { await evalJs(hide); await sleep(250); writeFileSync(`${OUT}/${name}.png`, Buffer.from((await send('Page.captureScreenshot', {format: 'png'})).result.data, 'base64')); await evalJs(`document.querySelector('#bare').remove()`); };
const full = async name => writeFileSync(`${OUT}/${name}.ui.png`, Buffer.from((await send('Page.captureScreenshot', {format: 'png'})).result.data, 'base64'));
const move = (x, y) => send('Input.dispatchMouseEvent', {type: 'mouseMoved', x, y});
await shot('away'); await full('away');
const box = viewBox(stage[2] / stage[3]), hands = {};
for (const [name, [x, z]] of Object.entries(HANDS)) {
  const d = sub([x, PAPER_Y, z], TARGET), at = [stage[0] + (dot(d, right) - box.left) / (2 * box.halfW) * stage[2], stage[1] + (box.top - dot(d, up)) / (2 * box.halfH) * stage[3]];
  hands[name] = at;
  if (at[0] < 1 || at[0] > W - 2 || at[1] < 1 || at[1] > H - 2) continue; // off this page
  await move(at[0] - 30, at[1] + 20); await sleep(150); await move(...at); await sleep(arg('settle') ? Number(arg('settle')) : 1500);
  await shot(name); await full(name);
}
writeFileSync(`${OUT}/live.json`, JSON.stringify({size: [W, H], stage, picture, read, hands, data: await evalJs(`({...document.querySelector('#scene').dataset})`), logs}, null, 1));
console.log(JSON.stringify({hands, errors: logs.filter(l => l.level === 'error')}));
process.exit(0);
