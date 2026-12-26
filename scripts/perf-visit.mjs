// Where the first visit's time went, from a trace of `perf-engine.mjs load --trace` and that run's JSON line: the stretches between its
// milestones, how long the page's main thread waited for the GPU process in each, and what it was waiting in during the first frame.
//   node scripts/perf-visit.mjs trace.json line.jsonl [label]
import {readFileSync} from 'node:fs';

const [,, traceFile, rowsFile, label] = process.argv;
const rows = readFileSync(rowsFile, 'utf8').split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l)), row = rows.find(r => r.label === label) ?? rows.at(-1);
/** @type {{name: string, ph: string, ts: number, dur?: number, pid: number, tid: number, args: any}[]} */
const events = JSON.parse(readFileSync(traceFile, 'utf8'));
const names = new Map(events.filter(e => e.name === 'thread_name').map(e => [`${e.pid}:${e.tid}`, e.args.name]));
const start = events.find(e => e.name === 'navigationStart' && e.args?.data?.documentLoaderURL?.startsWith('http')).ts;
const open = new Map(), whole = [];
for (const e of [...events].sort((a, b) => a.ts - b.ts)) {
  const key = `${e.pid}:${e.tid}`, add = (/** @type {typeof e} */ b, /** @type {number} */ dur) => whole.push({name: b.name, thread: names.get(key), at: (b.ts - start) / 1000, ms: dur / 1000, args: b.args});
  if (e.ph === 'X') add(e, e.dur ?? 0); else if (e.ph === 'B') open.set(key, [...(open.get(key) ?? []), e]); else if (e.ph === 'E') { const b = open.get(key)?.pop(); if (b) add(b, e.ts - b.ts); }
}
const main = whole.filter(e => e.thread === 'CrRendererMain'), waits = main.filter(e => e.name === 'CommandBufferProxyImpl::WaitForGetOffset');
const waited = (/** @type {number} */ from, /** @type {number} */ to) => Math.round(waits.reduce((n, e) => n + Math.max(0, Math.min(to, e.at + e.ms) - Math.max(from, e.at)), 0));
const lid = row.programs.find(p => p.label === 'lid'), three = row.files.find(f => f[0].startsWith('three-renderer')), first = row.firstFrames[0];
const marks = [['page and scripts', 0, three[2]], ['until the first program', three[2], row.programs[0].at], ['environment, setup, CPU build', row.programs[0].at, lid.at], ['lid compile', lid.at, lid.at + lid.doneMs], ['first frame', first.at, first.at + first.cpu]];
for (const [name, from, to] of marks) console.log(JSON.stringify({stretch: name, from: Math.round(from), to: Math.round(to), ms: Math.round(to - from), mainThreadWaitedMs: waited(from, to)}));
const inFirst = whole.filter(e => e.at >= first.at - 5 && e.at < first.at + first.cpu);
console.log(JSON.stringify({firstFrame: {waitingIn: main.filter(e => /^GLES2/.test(e.name) && e.ms > 2 && inFirst.includes(e)).map(e => [e.name, Math.round(e.at), Math.round(e.ms)]), gpuProcess: inFirst.filter(e => e.thread === 'CrGpuMain' && /RunTask|LinkLoadEvent/.test(e.name) && e.ms > 10 && e.name !== 'ThreadControllerImpl::RunTask').map(e => [e.name, Math.round(e.at), Math.round(e.ms)]), programsLinkedInIt: row.programs.filter(p => p.at >= first.at - 5).map(p => [p.label, p.at, p.doneMs, p.fsChars])}}));
