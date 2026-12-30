// Writes the garden's sound (src/studies/toji/ambience.js, docs/adr/0067) to files without playing it, and says how loud each is: the page's own lines in an offline
// context, their chances drawn from a seed. Needs ffmpeg. Usage:
//   node scripts/ambience-render.mjs <out dir> [season.slot | season.slot.voice | season.slot.wind ...] [--sec 40]
// A voice's name leaves only that voice (no wind); `wind` leaves only the wind. phone: the same above 300 Hz, about what a phone's speaker gives.
import {spawnSync} from 'node:child_process';
import {mkdirSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {gardenCode} from './lib/garden-code.mjs';
import {connectCdp, launchTempChrome, waitForChrome} from './lib/plate-env.mjs';
import {GARDEN, VOICES} from '../src/studies/toji/ambience.js';

const PORT = 9394, RATE = 48000;
const args = process.argv.slice(2), secAt = args.indexOf('--sec'), sec = secAt < 0 ? 40 : Number(args.splice(secAt, 2)[1]);
const [dir, ...asked] = args;
if (!dir || !(sec > 0)) { console.error('usage: node scripts/ambience-render.mjs <out dir> [season.slot[.voice|.wind] ...] [--sec 40]'); process.exit(2); }
/** One scene for each different set of what is heard. */
const scenes = asked.length ? asked : Object.keys(GARDEN).flatMap(season => {
  const seen = new Set();
  return ['dawn', 'morning', 'noon', 'dusk', 'south'].filter(slot => {
    const heard = Object.keys(GARDEN[season].heard).filter(voice => GARDEN[season].heard[voice].includes(slot)).join();
    return !seen.has(heard) && seen.add(heard);
  }).map(slot => `${season}.${slot}`);
});
for (const name of scenes) {
  const [season, slot, only] = name.split('.');
  if (!GARDEN[season] || !slot || (only && only !== 'wind' && !VOICES[only])) throw new Error(`no such scene: ${name}`);
}

const inPage = async (source, name, seconds, rate, seed) => {
  const {createAmbience, AMBIENCE_SPEC, GARDEN: all} = await import(URL.createObjectURL(new Blob([source], {type: 'text/javascript'})));
  const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const [season, slot, only] = name.split('.'), ctx = new OfflineAudioContext(2, seconds * rate, rate);
  const garden = !only ? all : {...all, [season]: only === 'wind' ? {...all[season], heard: {}} : {leaves: null, heard: {[only]: [slot]}}};
  const place = await createAmbience(ctx, ctx.destination, {random, garden});
  const stepSec = AMBIENCE_SPEC.stepMs / 1000;
  place.step({season, slot});
  for (let k = 1; k * stepSec < seconds - stepSec; k++) void ctx.suspend(k * stepSec).then(() => { place.step({season, slot}); return ctx.resume(); });
  const rendered = await ctx.startRendering(), [left, right] = [0, 1].map(c => rendered.getChannelData(c)), both = new Float32Array(left.length * 2);
  for (let i = 0; i < left.length; i++) { both[2 * i] = left[i]; both[2 * i + 1] = right[i]; }
  const bytes = new Uint8Array(both.buffer); let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
};

const source = await gardenCode('es');
mkdirSync(path.resolve(dir), {recursive: true});
launchTempChrome({port: PORT, extraArgs: ['--mute-audio']}); await waitForChrome(PORT);
const {evalJs, send} = await connectCdp(PORT, {throwOnException: true});
const loudness = (file, before = '') => {
  const said = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', `${before}ebur128=framelog=verbose,astats=metadata=0:measure_perchannel=none`, '-v', 'verbose', '-f', 'null', '-'], {encoding: 'utf8', maxBuffer: 1 << 26}).stderr;
  const moments = [...said.matchAll(/M: *(-?[\d.]+)/g)].map(m => Number(m[1]));
  return {lufs: Number(said.match(/^\s+I:\s+(-?[\d.]+)/m)?.[1]), loudest: Math.max(...moments), peak: Number(Number(said.match(/Peak level dB: (-?[\d.]+)/)?.[1]).toFixed(1))};
};
const lines = [], turns = [...scenes.entries()];
/** Each rendering is one thread of its own. */
const WORKERS = 4;
await Promise.all(Array.from({length: WORKERS}, async () => { for (let turn = turns.shift(); turn; turn = turns.shift()) lines[turn[0]] = await write(...turn); }));
console.log(lines.join('\n'));
await send('Browser.close').catch(() => {});
process.exit(0);

async function write(i, name) {
  const text = await evalJs(`(${inPage})(${JSON.stringify(source)}, ${JSON.stringify(name)}, ${sec}, ${RATE}, ${1231 + i})`);
  const raw = path.resolve(dir, `${name}.f32`), wav = path.resolve(dir, `${name}.wav`);
  writeFileSync(raw, Buffer.from(text, 'base64'));
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', raw, '-c:a', 'pcm_s24le', wav]);
  rmSync(raw);
  const all = loudness(wav), phone = loudness(wav, 'highpass=f=300,highpass=f=300,');
  return `${name.padEnd(28)} LUFS ${all.lufs}  loudest ${all.loudest}  peak ${all.peak} dB  phone ${phone.lufs}/${phone.loudest}`;
}
