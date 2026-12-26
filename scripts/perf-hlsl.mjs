// What the D3D compiler did on one visit, from a trace of `perf-engine.mjs load --trace`: every D3DCompile call with its time (ANGLE's own
// gpu.angle trace event, which carries the HLSL it was given), and the same HLSL compiled again by fxc with one thing changed at a time.
//
//   node scripts/perf-hlsl.mjs trace.json [--dir .shots/engine/hlsl] [--main]      the calls, longest first; --dir writes their HLSL
//                                                                                  --main: also what the page's main thread did
//   node scripts/perf-hlsl.mjs --fxc dir [--only lid] [--flags angle,noattr,O3,Od] [--rounds 2]
//        angle: as ANGLE compiles it (/O2 with [loop] and [flatten]); noattr: without the two attributes; O3, Od: other levels, with them
//
// fxc is the Windows SDK's (FXC_PATH to name another); Chrome ships its own d3dcompiler_47.dll, so compare fxc's times with each other.
import {readFileSync, writeFileSync, mkdirSync, readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {cliArg as arg} from './lib/perf-common.mjs';

/** What a piece of HLSL draws, by the names our own GLSL leaves in it (ANGLE only puts an underscore before them). @param {string} text */
function hlslLabel(text) {
  const vertex = !text.includes('SV_TARGET') && text.includes('gl_Position'), has = (/** @type {string} */ name) => text.includes(name);
  const what = has('_mHirame') ? 'lid' : has('_mSideBank') ? 'box-side' : has('_uShadeSky') ? 'paper-shadow' : has('_kyotoReliefPowder(') ? 'relief-powder'
    : has('_kyotoStack(') ? 'relief-stack' : has('_kyotoRelief') ? 'relief' : has('_kyotoGround(') ? 'lid' : has('_kyotoBox(') ? 'box' : has('_mNashiji') ? 'box-inner' : 'other';
  return `${what}.${vertex ? 'vs' : 'ps'}`;
}

/** @param {string} asm fxc's listing */
function countAsm(asm) {
  const code = asm.split('\n').map(l => l.trim()).filter(l => /^[a-z]/.test(l)), n = (/** @type {RegExp} */ re) => code.filter(l => re.test(l)).length;
  // always: instructions no `if` stands around, so every pixel runs them (a flattened branch is among them); branched: the rest.
  let depth = 0, always = 0, branched = 0;
  for (const l of code) { if (/^dcl_|^ps_|^vs_/.test(l)) continue; if (/^if_/.test(l)) depth++; else if (/^endif/.test(l)) depth--; else if (!/^(else|loop|endloop)/.test(l)) { if (depth) branched++; else always++; } }
  return {always, branched, slots: Number(/Approximately (\d+) instruction slots/.exec(asm)?.[1] ?? 0), ifs: n(/^if_/), loops: n(/^loop/), sample: n(/^sample(_c)?(_indexable)?\b/), sampleL: n(/^sample_(l|c_lz|d|b)\b/), ld: n(/^ld/), deriv: n(/^deriv/), movc: n(/^(movc|swapc)/)};
}

const FXC = process.env.FXC_PATH || 'C:/Program Files (x86)/Windows Kits/10/bin/10.0.26100.0/x64/fxc.exe';
const ATTRIBUTES = ['/D', 'ANGLE_ENABLE_LOOP_FLATTEN=1'];
/** @type {Record<string, string[]>} */
const FLAGS = {angle: ['/O2', ...ATTRIBUTES], noattr: ['/O2'], O3: ['/O3', ...ATTRIBUTES], O1: ['/O1', ...ATTRIBUTES], Od: ['/Od', ...ATTRIBUTES]};

if (process.argv.includes('--fxc')) {
  const dir = arg('fxc', ''), only = arg('only', ''), flags = arg('flags', 'angle,noattr,O3,Od').split(','), rounds = Number(arg('rounds', '2'));
  for (const file of readdirSync(dir).filter(f => f.endsWith('.hlsl') && f.includes(only))) {
    const src = path.join(dir, file), profile = file.includes('.vs') ? 'vs_5_0' : 'ps_5_0';
    /** @type {Record<string, number[]>} */
    const ms = Object.fromEntries(flags.map(f => [f, []])), counts = {};
    for (let round = 0; round < rounds; round++) for (const f of round % 2 ? [...flags].reverse() : flags) {
      const asm = src.replace('.hlsl', `.${f}.asm`), t = performance.now();
      const r = spawnSync(FXC, ['/nologo', '/T', profile, '/E', 'main', ...FLAGS[f], '/Fc', asm, src], {encoding: 'utf8'});
      ms[f].push(Math.round(performance.now() - t));
      counts[f] = r.status === 0 ? countAsm(readFileSync(asm, 'utf8')) : (r.stderr || r.stdout).split('\n').filter(l => /error/.test(l))[0];
    }
    for (const f of flags) console.log(JSON.stringify({file, flags: f, ms: ms[f], ...(typeof counts[f] === 'string' ? {error: counts[f]} : counts[f])}));
  }
} else if (process.argv[2]) {
  /** @type {{name: string, cat: string, ph: string, ts: number, dur?: number, pid: number, tid: number, args: any}[]} */
  const events = JSON.parse(readFileSync(process.argv[2], 'utf8')), dir = arg('dir', '');
  const threads = new Map(events.filter(e => e.name === 'thread_name').map(e => [`${e.pid}:${e.tid}`, e.args.name]));
  const start = events.find(e => e.name === 'navigationStart' && e.args?.data?.documentLoaderURL?.startsWith('http'))?.ts ?? Math.min(...events.filter(e => e.ts).map(e => e.ts));
  // Begin and end pairs become one event with a duration.
  const open = new Map(), whole = [];
  for (const e of [...events].sort((a, b) => a.ts - b.ts)) {
    const key = `${e.pid}:${e.tid}`;
    if (e.ph === 'X') whole.push(e);
    else if (e.ph === 'B') open.set(key, [...(open.get(key) ?? []), e]);
    else if (e.ph === 'E') { const b = open.get(key)?.pop(); if (b) whole.push({...b, dur: e.ts - b.ts}); }
  }
  const at = (/** @type {{ts: number}} */ e) => Math.round((e.ts - start) / 1000), ms = (/** @type {{dur?: number}} */ e) => Math.round((e.dur ?? 0) / 1000);
  const calls = whole.filter(e => e.name === 'D3DCompile').sort((a, b) => (b.dur ?? 0) - (a.dur ?? 0));
  if (dir) mkdirSync(dir, {recursive: true});
  for (const [i, e] of calls.entries()) {
    const text = String(e.args.source ?? ''), label = hlslLabel(text);
    if (dir && text) writeFileSync(path.join(dir, `${String(i).padStart(2, '0')}-${label}.hlsl`), text);
    console.log(JSON.stringify({i, label, at: at(e), ms: ms(e), thread: threads.get(`${e.pid}:${e.tid}`) ?? e.tid, chars: text.length, LOOP: (text.match(/^LOOP |\bLOOP for/gm) ?? []).length, FLATTEN: (text.match(/FLATTEN if/g) ?? []).length}));
  }
  const failed = whole.concat(events.filter(e => e.name === 'D3DCompile::Error'));
  console.log(JSON.stringify({calls: calls.length, sumMs: calls.reduce((n, e) => n + ms(e), 0), firstAt: Math.min(...calls.map(at)), lastEnd: Math.max(...calls.map(e => at(e) + ms(e))), messages: [...new Set(failed.filter(e => e.name === 'D3DCompile::Error').flatMap(e => String(e.args.error).match(/(error|warning) X\d+/g) ?? []))]}));
  if (process.argv.includes('--main')) {
    const main = [...threads].find(([, name]) => name === 'CrRendererMain' && events.some(e => `${e.pid}` && e.name === 'EvaluateScript'))?.[0];
    const busiest = [...threads].filter(([, name]) => name === 'CrRendererMain').map(([key]) => /** @type {[string, number]} */ ([key, whole.filter(e => `${e.pid}:${e.tid}` === key).length])).sort((a, b) => b[1] - a[1])[0]?.[0] ?? main;
    const mine = whole.filter(e => `${e.pid}:${e.tid}` === busiest);
    /** @type {Record<string, {n: number, ms: number}>} */
    const by = {}; for (const e of mine) { const row = by[e.name] ??= {n: 0, ms: 0}; row.n++; row.ms += (e.dur ?? 0) / 1000; }
    console.log(JSON.stringify({mainThreadByName: Object.fromEntries(Object.entries(by).sort((a, b) => b[1].ms - a[1].ms).slice(0, 30).map(([k, v]) => [k, `${Math.round(v.ms)} ms/${v.n}`]))}));
    console.log(JSON.stringify({longTasks: mine.filter(e => /RunTask/.test(e.name) && ms(e) > 50).map(e => {
      const inside = mine.filter(c => c !== e && c.ts >= e.ts && c.ts + (c.dur ?? 0) <= e.ts + (e.dur ?? 0) && ms(c) > 20 && !/RunTask/.test(c.name)).slice(0, 4).map(c => `${c.name} ${ms(c)}${c.args?.data?.url ? ` ${String(c.args.data.url).split('/').pop()?.slice(0, 30)}` : ''}`);
      return [at(e), ms(e), inside.join(' | ')];
    })}));
  }
} else console.error('usage: node scripts/perf-hlsl.mjs trace.json [--dir out] [--main]  |  --fxc dir');
