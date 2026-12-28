// Shared dev-server URLs, headless Chrome launch parameters, and CDP connection helpers for plate scripts.
import {spawn, spawnSync} from 'node:child_process';
import {rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

// DEV_ORIGIN in the environment: a worktree's own dev server, so parallel lines do not share port 3000.
export const DEV_ORIGIN = process.env.DEV_ORIGIN || 'http://127.0.0.1:3000';
/** The page's `at` for a picture that does not depend on the hour it is taken: by night, the STEADY slots (room-sky.js skyMoment). */
export const PINNED_SKY = 'steady';
/** The home page's address with an optional query string. @param {string} [query] */
export function homeUrl(query) {
  const params = new URLSearchParams(query);
  if (!params.has('at')) params.set('at', PINNED_SKY);
  return `${DEV_ORIGIN}/?${params}`;
}
export const DEV_HOME_URL = homeUrl();
export const DEV_STUDY_URL = `${DEV_ORIGIN}/toji-study/index.html`;

/** The season the wards' own still pictures are of: a picture taken in it does not depend on the day. */
export const OWN_SEASON = 'autumn';

/**
 * Builds the standalone toji-study URL with an optional query string or URLSearchParams.
 * @param {URLSearchParams | string} [query]
 */
export function studyUrl(query) {
  const params = new URLSearchParams(query ? String(query).replace(/^\?/, '') : '');
  if (!params.has('season')) params.set('season', OWN_SEASON); // so a picture does not depend on the day it was taken
  if (!params.has('at')) params.set('at', PINNED_SKY);
  return `${DEV_STUDY_URL}?${params}`;
}

/** True in the page once the loading page has gone (src/lib/opening.ts); on a page without one, from the start. */
export const PAGE_OPEN = `!document.getElementById('opening')`;
/** True in the page once the live plate stands in the light of the room's pictures (three-renderer.js data-room-probe): not the still picture, nor lit by the stand-in, nor behind the loading page. */
export const PLATE_READY = `${PAGE_OPEN}&&(s=>s?.dataset.renderer==='three'&&Boolean(s.dataset.roomProbe)&&s.dataset.roomProbe!=='fallback')(document.querySelector('#scene'))`;

/** The CHROME_PATH environment variable when set, else the usual Windows install. */
export const CHROME_PATH = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

// Three debugging ports so the three Chrome lifecycles never interfere with each other:
// - SHARED_DEBUG_PORT (9377): shared persistent Chrome used by plate-shot.mjs,
//   with its profile in node_modules/.cache/chrome-profile; kept running after each script exits.
// - FALLBACK_DEBUG_PORT (9378): ephemeral Chrome spawned per run by plate-fallback-shots.mjs (launchTempChrome).
// - PERF_DEBUG_PORT (9379): ephemeral Chrome spawned per run by perf-home.mjs (a fresh profile is a cold shader cache).
export const SHARED_DEBUG_PORT = 9377;
export const FALLBACK_DEBUG_PORT = 9378;
export const PERF_DEBUG_PORT = 9379;
export const SHARED_CHROME_PROFILE = fileURLToPath(new URL('../../node_modules/.cache/chrome-profile', import.meta.url));

/** Ward ids of the cabinet, in the page's own order (window.__kyotoCabinetIds, from WARD_KEYS in src/data/wards.ts): the only place scripts ask for it. */
export const CABINET_IDS_EXPR = 'window.__kyotoCabinetIds';

/**
 * Asks the open study page for the cabinet's ward order and the ward it starts on.
 * @param {(expression: string) => Promise<any>} evalJs
 * @returns {Promise<{order: string[], startWard: string}>}
 */
export async function cabinetOrder(evalJs) {
  const order = await evalJs(CABINET_IDS_EXPR), startWard = await evalJs(`document.querySelector('#scene')?.dataset.ward`);
  if (!Array.isArray(order) || !order.length || !order.includes(startWard)) throw new Error(`missing cabinet order: ${JSON.stringify({order, startWard})}`);
  return {order, startWard};
}

/** A ward given as 'kita', 'KITA' or 'W_KITA' as its id 'W_KITA'. @param {string} spec */
export const wardId = spec => { const upper = String(spec).toUpperCase(); return upper.startsWith('W_') ? upper : 'W_' + upper; };

/**
 * Signed button presses from startWard to the target ward: positive is next, negative is previous. The shorter way round;
 * a ward more than half the ring ahead (ceil(n / 2), so the tie of an even ring and the middle of an odd one) is reached forward.
 * @param {string[]} order the cabinet order (cabinetOrder)
 * @param {string} startWard
 * @param {string} target ward id or name (wardId)
 */
export function stepsTo(order, startWard, target) {
  const n = order.length, start = order.indexOf(startWard), id = wardId(target), at = order.indexOf(id);
  if (start < 0) throw new Error(`unknown start ward: ${startWard}`);
  if (at < 0) throw new Error(`unknown ward: ${target}`);
  const idx = (at - start + n) % n;
  return idx <= Math.ceil(n / 2) ? idx : idx - n;
}

/** The ward on screen after pressing steps times (signed) from startWard. */
export const wardAfter = (order, startWard, steps) => order[(((order.indexOf(startWard) + steps) % order.length) + order.length) % order.length];

/** @param {number} ms */
export const sleep = ms => new Promise(r => setTimeout(r, ms));

/** @param {number} port */
export const isChromeAlive = async port => {
  try { return (await fetch(`http://127.0.0.1:${port}/json/version`)).ok; } catch { return false; }
};

/**
 * @param {number} port
 * @param {number} [attempts]
 * @param {number} [intervalMs]
 */
export const waitForChrome = async (port, attempts = 40, intervalMs = 250) => {
  for (let i = 0; i < attempts && !await isChromeAlive(port); i++) await sleep(intervalMs);
};

/**
 * Launches headless Chrome with the exact GPU and window flags required by plate scripts.
 * `extraArgs` is for callers that need more flags (perf-home's --gpu); the default flag set stays what the pixel baselines used. `angle`: ANGLE's backend (perf-engine's --angle).
 * @param {{port: number, profileDir: string, width?: number, height?: number, detached?: boolean, extraArgs?: string[], angle?: string}} options
 */
export function launchChrome({port, profileDir, width = 1440, height = 900, detached = false, extraArgs = [], angle = 'd3d11'}) {
  const args = [
    ...extraArgs,
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir}`,
    `--use-angle=${angle}`,
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--hide-scrollbars',
    `--window-size=${width},${height}`,
    'about:blank',
  ];
  const child = spawn(CHROME_PATH, args, detached ? {detached: true, stdio: 'ignore'} : {stdio: 'ignore'});
  if (detached) child.unref();
  return child;
}

/**
 * launchChrome with a fresh profile that is gone when the script ends, however it ends: by itself, by a throw or by Ctrl+C. The profile is
 * one folder a port in node_modules/.cache, never in the system's temp folder, and is emptied before use, so a script that was killed
 * outright leaves at most that one folder and the next run clears it.
 * @param {Omit<Parameters<typeof launchChrome>[0], 'profileDir' | 'detached'>} options
 */
export function launchTempChrome(options) {
  const profileDir = fileURLToPath(new URL(`../../node_modules/.cache/chrome-${options.port}`, import.meta.url));
  // Windows lets go of a dead Chrome's files a moment late, and rmSync's own retries do not cover that (EPERM).
  const clear = () => {
    for (let left = 50; ; left--) {
      try { return rmSync(profileDir, {recursive: true, force: true}); } catch (error) { if (!left) throw error; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  };
  clear();
  const chrome = launchChrome({...options, profileDir});
  process.on('exit', () => {
    if (process.platform === 'win32') spawnSync('taskkill', ['/F', '/T', '/PID', String(chrome.pid)], {stdio: 'ignore'}); // kill() leaves Chrome's own children
    else chrome.kill();
    try { clear(); } catch (error) { console.error(`left behind: ${profileDir} (${error})`); }
  });
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGBREAK', 'SIGHUP']) process.on(signal, () => process.exit(130));
  return chrome;
}

/** Ensures the persistent shared headless Chrome (port 9377) is running. */
export async function ensureSharedChrome() {
  if (!await isChromeAlive(SHARED_DEBUG_PORT)) {
    launchChrome({port: SHARED_DEBUG_PORT, profileDir: SHARED_CHROME_PROFILE, detached: true});
    await waitForChrome(SHARED_DEBUG_PORT);
  }
}

/**
 * Opens a new blank target on the given debugging port and connects over CDP.
 * @param {number} port
 * @param {{throwOnException?: boolean}} [options]
 */
export async function connectCdp(port, {throwOnException = false} = {}) {
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {method: 'PUT'})).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let seq = 0;
  const pending = new Map();
  /** @type {{level: 'error' | 'warning' | 'exception', text: string}[]} */
  const logs = [];
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) logs.push({level: m.params.type, text: m.params.args.map(a => a.value ?? a.description).join(' ')});
    if (m.method === 'Runtime.exceptionThrown') logs.push({level: 'exception', text: (m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description ?? '')).trim()});
  });
  /**
   * @param {string} method
   * @param {Record<string, unknown>} [params]
   */
  const send = (method, params = {}) => new Promise(r => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({id, method, params})); });
  /** @param {string} expression */
  const evalJs = async expression => {
    const r = (await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true})).result;
    if (throwOnException && r?.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r?.result?.value;
  };
  await send('Runtime.enable');
  await send('Page.enable');
  return {target, ws, send, evalJs, logs};
}
