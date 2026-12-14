// Measures the volume (the handscroll that opens from the cabinet) on a slow phone-sized page:
//   unroll: lid tap -> the home page is removed (it stays under the volume, inert, until the unroll ends). Longest rAF gap,
//     and how many of those frames still issued WebGL draws (the cabinet painting under the volume).
//   scroll: the whole-Kyoto volume of the most used tag (the longest list) scrolled with a synthesized gesture.
//     Longest rAF gap and frames over 50 ms. The gesture is a mouse wheel: headless Chrome ignores synthesized touch scrolls
//     (checked 2026-12-13 on a plain overflow page), and both scroll on the compositor.
// Usage: node scripts/perf-volume.mjs [--url http://127.0.0.1:4173/] [--compare http://127.0.0.1:4174/] [--runs 5]
//   [--cpu 4] [--size 375x812] [--dpr 2]
//   Serve production builds (vite preview); dev builds are unbundled and slower. Starts its own headless Chrome on the
//   discrete GPU (PERF_DEBUG_PORT, fresh profile) and kills only that process. --compare interleaves a second build
//   (e.g. an older commit) run by run, so both see the same machine state. The first run of each URL is a warm-up.
// Prints one JSON line per run and a summary with medians. Every row records the WebGL renderer string.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {PERF_DEBUG_PORT, launchChrome, waitForChrome, isChromeAlive, connectCdp, sleep} from './lib/plate-env.mjs';
import {cliArg as arg, LONG_FRAME_MS, GPU_RENDERER_EXPR} from './lib/perf-common.mjs';

const URLS = {current: arg('url', 'http://127.0.0.1:4173/'), ...(arg('compare') ? {compare: arg('compare')} : {})};
const RUNS = Number(arg('runs', '5'));
const CPU_RATE = Number(arg('cpu', '4'));
const [WIDTH, HEIGHT] = arg('size', '375x812').split('x').map(Number);
const DPR = Number(arg('dpr', '2'));
/** --css "<rules>": extra CSS appended at DOMContentLoaded, to measure one styling variant (e.g. a font swap) on the same build. */
const EXTRA_CSS = arg('css', '');
const READY_TIMEOUT_MS = 90_000;
const UNROLL_TIMEOUT_MS = 20_000;
/** After the cabinet is ready: neighbours prefetch in idle time (ADR 0020); a tap before that measures the build. */
const SETTLE_MS = 3_000;
/** The tag volume's list is complete when its card count has not changed for this long. */
const LIST_STABLE_MS = 1_000;
/** Synthesized wheel scroll: each gesture moves WHEEL_SCREEN_SHARE of the viewport (most of a screen, as a flick does)
 * at WHEEL_SPEED px/s, WHEEL_GESTURES times, starting WHEEL_AT_HEIGHT down the list (on the cards, below the cover). */
const WHEEL_SCREEN_SHARE = 0.8;
const WHEEL_PX = -Math.round(HEIGHT * WHEEL_SCREEN_SHARE);
const WHEEL_SPEED = 1_200;
const WHEEL_GESTURES = 6;
const WHEEL_AT_HEIGHT = 0.7;
const P95 = 0.95;

/** The most used tag, read from the spot schema (the source of truth), so the longest list is measured as data grows. */
function biggestTag() {
  const dir = fileURLToPath(new URL('../src/data/spots/', import.meta.url));
  const counts = new Map();
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.ts')))
    for (const [, list] of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/tagIds:\s*\[([^\]]*)\]/g))
      for (const [, id] of list.matchAll(/'([^']+)'/g)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0];
}
const [TAG, TAG_COUNT] = biggestTag();

// Before any page script: rAF gaps, and a count of WebGL draw calls, so a frame can be told to have painted the cabinet.
const PROBE = `(() => {
  const w = window; w.__pv = {gaps: [], draws: 0, lastRaf: 0};
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (C) for (const m of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const f = C.prototype[m]; if (f) C.prototype[m] = function (...a) { w.__pv.draws++; return f.apply(this, a); };
  }
  const tick = t => { const p = w.__pv; if (p.lastRaf) p.gaps.push([t, t - p.lastRaf, p.draws]); p.lastRaf = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const css = ${JSON.stringify(EXTRA_CSS)};
  if (css) document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = css; document.head.append(st); });
})();`;

if (await isChromeAlive(PERF_DEBUG_PORT)) { console.error(`Port ${PERF_DEBUG_PORT} already has a Chrome; close it first.`); process.exit(2); }
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kyoto-perf-volume-'));
const chrome = launchChrome({port: PERF_DEBUG_PORT, profileDir: profile, width: WIDTH, height: HEIGHT, extraArgs: ['--force_high_performance_gpu']});
console.log(JSON.stringify({chromePid: chrome.pid, tag: TAG, tagSpots: TAG_COUNT, cpu: CPU_RATE, size: `${WIDTH}x${HEIGHT}`, dpr: DPR, urls: URLS, css: EXTRA_CSS}));
const rows = [];
const median = xs => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const r1 = x => Math.round(x * 10) / 10;

async function run(name, url, index) {
  const {target, ws, send, evalJs, logs} = await connectCdp(PERF_DEBUG_PORT);
  const row = {build: name, run: index, warmUp: index === 0};
  try {
    await send('Emulation.setDeviceMetricsOverride', {width: WIDTH, height: HEIGHT, deviceScaleFactor: DPR, mobile: true});
    await send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 5});
    await send('Page.addScriptToEvaluateOnNewDocument', {source: PROBE});
    await send('Page.navigate', {url});
    const until = async (expr, ms, what) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { const v = await evalJs(expr); if (v) return v; await sleep(50); }
      throw new Error(`${name} run ${index}: timed out waiting for ${what}`);
    };
    await until(`!!document.querySelector('#scene[data-renderer="three"]') && document.querySelector('.bunko .loading')?.hidden !== false`, READY_TIMEOUT_MS, 'cabinet');
    row.gpu = await evalJs(GPU_RENDERER_EXPR);
    const readyAt = await evalJs('performance.now()');
    await sleep(SETTLE_MS);
    // The home's own longest frame while it settles (unthrottled): idle work such as the card font warm-up lands here.
    row.homeSettleMaxGapMs = r1(Math.max(0, ...await evalJs(`__pv.gaps.filter(([t]) => t > ${readyAt}).map(r => r[1])`)));
    if (CPU_RATE > 1) await send('Emulation.setCPUThrottlingRate', {rate: CPU_RATE});

    // Unroll: a tap on the middle of the lid.
    const [x, y] = await evalJs(`(() => { const r = document.querySelector('#scene').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    const t0 = await evalJs('performance.now()');
    await send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y}]});
    await send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    await until(`!!document.querySelector('.detail-view')`, UNROLL_TIMEOUT_MS, 'volume');
    const volAt = await evalJs('performance.now()');
    await until(`!document.querySelector('.kyoto-home')`, UNROLL_TIMEOUT_MS, 'home removed');
    const homeGoneAt = await evalJs('performance.now()');
    const g = await evalJs(`__pv.gaps.filter(([t]) => t > ${t0} && t <= ${homeGoneAt})`);
    // A frame "drew" when the draw counter moved since the previous frame. Counted from the volume's mount: that is the
    // stretch where the cabinet sits inert under the volume.
    let drawFrames = 0, framesUnder = 0;
    for (let i = 1; i < g.length; i++) if (g[i][0] > volAt) { framesUnder++; if (g[i][2] > g[i - 1][2]) drawFrames++; }
    row.unroll = {ms: Math.round(homeGoneAt - t0), underMs: Math.round(homeGoneAt - volAt), maxGapMs: r1(Math.max(0, ...g.map(r => r[1]))),
      over50: g.filter(r => r[1] > LONG_FRAME_MS).length, framesUnder, drawFramesUnder: drawFrames, volumeAtMs: Math.round(volAt - t0),
      // The three longest frames as [ms from the tap to the frame's end, gap], to tell the lid's 3D opening from the unroll.
      worst: [...g].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, d]) => [Math.round(t - t0), Math.round(d)])};
    // After the home page is gone nothing should draw WebGL.
    const d0 = await evalJs('__pv.draws'); await sleep(1_000); row.drawsAfterHome = (await evalJs('__pv.draws')) - d0;

    // Scroll: open the biggest tag's whole-Kyoto volume from a card in this ward's volume.
    if (CPU_RATE > 1) await send('Emulation.setCPUThrottlingRate', {rate: 1});
    const opened = await evalJs(`(() => { const b = document.querySelector('.spot-tags [data-tag-id=${JSON.stringify(TAG)}]'); if (!b) return false; b.click(); return true; })()`);
    if (!opened) throw new Error(`${name} run ${index}: no card in the first volume carries tag ${TAG}`);
    let last = -1, since = Date.now();
    const end = Date.now() + UNROLL_TIMEOUT_MS;
    while (Date.now() < end) {
      const n = await evalJs(`document.querySelectorAll('.detail-view:not([inert]) .spot-entry').length`);
      if (n !== last) { last = n; since = Date.now(); } else if (n > 0 && Date.now() - since > LIST_STABLE_MS) break;
      await sleep(100);
    }
    row.scroll = {cards: last};
    const [sx, sy] = await evalJs(`(() => { const r = document.querySelector('.detail-view:not([inert]) .detail-content').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * ${WHEEL_AT_HEIGHT}]; })()`);
    if (CPU_RATE > 1) await send('Emulation.setCPUThrottlingRate', {rate: CPU_RATE});
    const s0 = await evalJs('performance.now()');
    for (let i = 0; i < WHEEL_GESTURES; i++)
      await send('Input.synthesizeScrollGesture', {x: Math.round(sx), y: Math.round(sy), yDistance: WHEEL_PX, speed: WHEEL_SPEED, gestureSourceType: 'mouse', repeatCount: 1});
    const s1 = await evalJs('performance.now()');
    const sg = (await evalJs(`__pv.gaps.filter(([t]) => t > ${s0} && t <= ${s1}).map(r => r[1])`));
    Object.assign(row.scroll, {top: Math.round(await evalJs(`document.querySelector('.detail-view:not([inert]) .detail-content').scrollTop`)),
      frames: sg.length, maxGapMs: r1(Math.max(0, ...sg)), p95: r1([...sg].sort((a, b) => a - b)[Math.floor(sg.length * P95)] ?? 0),
      over50: sg.filter(d => d > LONG_FRAME_MS).length});
    const problems = logs.filter(l => !/^\[vite\]/.test(l.text));
    row.consoleErrors = problems.length;
    if (problems.length) row.console = problems.slice(0, 3).map(l => `${l.level}: ${l.text}`.slice(0, 200));
  } catch (error) {
    row.error = error instanceof Error ? error.message : String(error);
  } finally {
    await send('Emulation.setCPUThrottlingRate', {rate: 1}).catch(() => {});
    await send('Target.closeTarget', {targetId: target.id}).catch(() => {});
    ws.close();
  }
  console.log(JSON.stringify(row));
  rows.push(row);
}

try {
  await waitForChrome(PERF_DEBUG_PORT);
  for (let i = 0; i <= RUNS; i++) for (const [name, url] of Object.entries(URLS)) await run(name, url, i);
} finally {
  chrome.kill();
  await sleep(500);
  fs.rmSync(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
}
for (const name of Object.keys(URLS)) {
  const ok = rows.filter(r => r.build === name && !r.warmUp && !r.error);
  console.log(JSON.stringify({summary: name, runs: ok.length, gpu: ok[0]?.gpu,
    unrollMaxGapMedian: median(ok.map(r => r.unroll.maxGapMs)), unrollMsMedian: median(ok.map(r => r.unroll.ms)),
    drawFramesUnderMedian: median(ok.map(r => r.unroll.drawFramesUnder)), framesUnderMedian: median(ok.map(r => r.unroll.framesUnder)),
    scrollMaxGapMedian: median(ok.map(r => r.scroll.maxGapMs)), scrollOver50Total: ok.reduce((a, r) => a + r.scroll.over50, 0)}));
}
process.exitCode = rows.some(r => r.error) ? 1 : 0;
