// Listens to a built page through a tap on its way out (docs/adr/0067): when the garden is heard and what silences it, that nothing of it is loaded or made before
// the first press, and that it comes back after a volume without another one. Nothing plays on this computer. Exits 1 when one of these is not so. Usage:
//   node scripts/ambience-live.mjs [url] [--shots <dir>]
import {mkdirSync, writeFileSync} from 'node:fs';
import {PAGE_OPEN, connectCdp, launchTempChrome, sleep, waitForChrome} from './lib/plate-env.mjs';

const args = process.argv.slice(2), shotsAt = args.indexOf('--shots'), shots = shotsAt < 0 ? null : args.splice(shotsAt, 2)[1], url = args[0] ?? 'http://127.0.0.1:3126/';
const PORT = 9395, QUIET_DB = -90;
launchTempChrome({port: PORT, extraArgs: ['--mute-audio', '--force_high_performance_gpu']}); await waitForChrome(PORT);
const {send, evalJs, logs} = await connectCdp(PORT, {throwOnException: true});

/** Before the page's own code: a copy of all that goes out of any context. */
const TAP = `(() => {
  const {connect} = AudioNode.prototype, heard = window.__heard = {contexts: 0, analysers: [], loops: 0};
  const Own = window.AudioContext;
  window.AudioContext = class extends Own { constructor(...all) { super(...all); heard.contexts++; heard.context = this; } };
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to === this.context.destination && this.context instanceof Own) { const a = Object.assign(this.context.createAnalyser(), {fftSize: 32768}); heard.analysers.push(a); connect.call(this, a); }
    return connect.call(this, to, ...rest);
  };
  const {start} = AudioBufferSourceNode.prototype;
  AudioBufferSourceNode.prototype.start = function (...all) { if (this.loop) heard.loops++; return start.apply(this, all); };
})()`;
const LEVEL = `(() => { if (__heard.context?.state !== 'running') return -120; let all = 0; for (const a of __heard.analysers) { const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); all += d.reduce((s, x) => s + x * x, 0) / d.length; } return Math.round(10 * Math.log10(all + 1e-12)); })()`;
const STATE = `JSON.stringify({contexts: __heard.contexts, loops: __heard.loops, state: __heard.context?.state ?? null, code: performance.getEntriesByType('resource').some(r => /ambience/.test(r.name))})`;
const failed = [];
const say = (what, right, seen) => { console.log(`${right ? 'ok ' : 'NOT'} ${what}: ${seen}`); if (!right) failed.push(what); };
/** Waits until it is as it should be, at most `withinMs`. */
async function level(what, heard, withinMs) {
  let db;
  for (let left = withinMs; ; left -= 250) { db = await evalJs(LEVEL); if (heard === db > QUIET_DB || left <= 0) break; await sleep(250); }
  say(what, heard === db > QUIET_DB, `${db} dB`);
}
const press = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1}); };
const pressOn = async selector => press(...JSON.parse(await evalJs(`(r => JSON.stringify([r.x + r.width / 2, r.y + r.height / 2]))(document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect())`)));
const until = async (expression, withinMs = 30000) => { for (let left = withinMs; left > 0; left -= 200) { if (await evalJs(expression).catch(() => false)) return; await sleep(200); } throw new Error(`never: ${expression}`); };
const shoot = async name => { if (!shots) return; mkdirSync(shots, {recursive: true}); writeFileSync(`${shots}/${name}.png`, Buffer.from((await send('Page.captureScreenshot', {format: 'png'})).result.data, 'base64')); };
const hide = hidden => evalJs(`Object.defineProperty(document, 'hidden', {configurable: true, value: ${hidden}}), void document.dispatchEvent(new Event('visibilitychange'))`);
const SWITCH = '.garden-switch', PAUSE = '.bunko-tools button[aria-pressed]:not([data-tool])';

await send('Page.addScriptToEvaluateOnNewDocument', {source: TAP});
await send('Page.navigate', {url: `${url}?at=steady&night=1&season=summer`});
await until(`${PAGE_OPEN} && Boolean(document.querySelector('#scene')?.dataset.renderedWard)`);
say('before a press: no context, no noise, no code', await evalJs(STATE) === '{"contexts":0,"loops":0,"state":null,"code":false}', await evalJs(STATE));
await shoot('on');
await press(720, 870);
await level('pressed anywhere', true, 6000);
say('one context', await evalJs('__heard.contexts') === 1, await evalJs(STATE));
await pressOn(SWITCH); await level('switched off', false, 3000); await shoot('off');
await sleep(2600); say('the device stays for the hand', await evalJs('__heard.context.state') === 'running', await evalJs(STATE));
await pressOn(SWITCH); await level('switched on', true, 5000);
for (const what of ['by day', 'by night again']) { await pressOn('[data-tool=theme]'); await sleep(2500); await level(what, true, 0); }
for (const season of ['winter', 'autumn', 'spring', 'summer']) {
  await evalJs(`(s => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, '${season}'); s.dispatchEvent(new Event('change', {bubbles: true})); })(document.querySelector('.season-picker select'))`);
  await sleep(2000); await level(`${season}, while it plays`, true, 0); say(`${season} is on show`, await evalJs(`document.querySelector('.season-picker select').value`) === season, await evalJs(`document.querySelector('.season-picker').textContent.trim().slice(0, 12)`));
}
await pressOn(PAUSE); await level('motion paused', false, 3000); await shoot('paused');
await pressOn(PAUSE); await level('motion again', true, 5000);
await hide(true); await level('the page is hidden', false, 3000);
await hide(false); await level('the page is back', true, 5000);
await evalJs(`document.querySelectorAll('.mode-tabs button')[1].click()`); await level('another tab of the site', false, 3000);
await sleep(3000); say('the device is let go', await evalJs('__heard.context.state') === 'suspended', await evalJs(STATE));
await evalJs(`document.querySelectorAll('.mode-tabs button')[0].click()`); await level('the box again, no press', true, 15000);
const loops = await evalJs('__heard.loops');
await evalJs(`document.querySelector('.open-box').click()`); await until(`Boolean(document.querySelector('.kyoto-home') === null)`); await level('a volume is read', false, 4000);
await evalJs('history.back()'); await until(`Boolean(document.querySelector('.garden-switch'))`); await level('back from the volume, no press', true, 15000);
await sleep(1000); await evalJs(`document.querySelector('.open-box').click()`); await until(`document.querySelector('.kyoto-home') === null`); await sleep(300);
await evalJs('history.back()'); await until(`Boolean(document.querySelector('.garden-switch'))`); await sleep(5000); await level('a volume shut at once, no press', true, 0);
say('one garden at a time', await evalJs('__heard.loops') - loops === 8 && await evalJs('__heard.contexts') === 1, await evalJs(STATE));
await send('Page.navigate', {url: `${url}?at=steady&night=1&season=summer`}); await until(`${PAGE_OPEN} && Boolean(document.querySelector('.garden-switch'))`);
await pressOn(SWITCH); await sleep(300); await send('Page.reload'); await sleep(500); await until(`${PAGE_OPEN} && Boolean(document.querySelector('.garden-switch'))`);
await press(720, 870); await sleep(2500); await level('switched off on the last visit', false, 0);
const errors = logs.filter(l => l.level !== 'warning');
say('no errors', !errors.length, errors.map(l => l.text).join(' | ') || 'none');
await send('Browser.close').catch(() => {});
process.exit(failed.length ? 1 : 0);
