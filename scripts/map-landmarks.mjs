// Map landmark checks: what is drawn per volume at the opening zoom, the longest frame while zooming, and pictures.
// Usage: DEV_ORIGIN=http://127.0.0.1:3104 node scripts/map-landmarks.mjs count|perf|shots|keys [--out .shots/map] [--port 9391]
// Needs a server (vite dev or preview) at DEV_ORIGIN; starts its own headless Chrome and kills it on exit.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {launchChrome, waitForChrome, connectCdp, sleep, DEV_HOME_URL} from './lib/plate-env.mjs';
import {cliArg, GPU_RENDERER_EXPR} from './lib/perf-common.mjs';

const MODE = process.argv[2] ?? 'count';
const PORT = Number(cliArg('port', '9391'));
const OUT = cliArg('out', '.shots/map');
const WARDS = ['KITA', 'KAMIGYO', 'SAKYO', 'NAKAGYO', 'HIGASHIYAMA', 'SHIMOGYO', 'MINAMI', 'UKYO', 'NISHIKYO', 'FUSHIMI', 'YAMASHINA'];
/** All-Kyoto volumes: temples (the previous round's timing), and the ones that carry the new icons. */
const TAGS = ['寺院', '打卡', '地鐵', '博物館', '自然'];
const SIZES = {375: [375, 812], 1440: [1440, 900]};
const SETTLE_MS = 1500;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-map-'));
const chrome = launchChrome({port: PORT, profileDir: profile, extraArgs: ['--force_high_performance_gpu']});
await waitForChrome(PORT);
const {send, evalJs, logs} = await connectCdp(PORT);

const until = async (expression, what, ms = 30_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await evalJs(expression)) return; await sleep(50); }
  throw new Error(`timeout: ${what}`);
};
const emulate = async (width, reduced = true) => {
  const [w, h] = SIZES[width];
  await send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: width < 768});
  await send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference'}]});
};
const openMap = async (query, night = true) => {
  await send('Page.navigate', {url: `${DEV_HOME_URL}?${query}`});
  await sleep(300);
  await until(`!!document.querySelector('.view-switch button:nth-child(2)') && !document.querySelector('.detail-content .ui-status')`, query);
  if (!night) await evalJs(`document.querySelector('[data-tool="theme"]').click()`); // the site opens in night
  await evalJs(`document.querySelector('.view-switch button:nth-child(2)').click()`);
  await until(`!!document.querySelector('.leaflet-marker-icon')`, `markers ${query}`);
  await sleep(SETTLE_MS);
};
const zoom = async (direction, times = 1) => {
  for (let i = 0; i < times; i++) {
    await evalJs(`document.querySelector('.map-controls button:nth-child(${direction > 0 ? 1 : 2})').click()`);
    await sleep(900);
  }
};
/** Landmarks and seals whose marker centre is inside the map. `other`: a type icon (32x32 art), not the temple pagoda. */
const COUNT = `(() => {
  const m = document.querySelector('.leaflet-container').getBoundingClientRect();
  const inside = el => { const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return x >= m.left && x <= m.right && y >= m.top && y <= m.bottom; };
  const marks = [...document.querySelectorAll('.map-landmark')].filter(inside);
  return {full: marks.filter(e => e.classList.contains('is-full')).length, small: marks.filter(e => e.classList.contains('is-small')).length,
    named: marks.filter(e => e.querySelector('span')).length, namedPagoda: marks.filter(e => e.querySelector('span') && !e.classList.contains('is-line')).length, other: marks.filter(e => e.querySelector('svg').getAttribute('viewBox') === '0 0 32 32').length,
    seals: [...document.querySelectorAll('.map-cluster-icon')].filter(inside).length};
})()`;
/** Every drawn landmark and seal by title, with the boxes it paints ([left, top, right, bottom]). */
const LIST = `JSON.stringify([...document.querySelectorAll('.map-landmark-icon, .map-cluster-icon')].map(e => {
  const box = el => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
  const mark = e.querySelector('.map-landmark'), name = mark?.querySelector('span');
  const m = document.querySelector('.leaflet-container').getBoundingClientRect(), r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  return {title: e.title, inside: x >= m.left && x <= m.right && y >= m.top && y <= m.bottom, size: mark ? (mark.classList.contains('is-full') ? 'full' : 'small') : 'seal', name: Boolean(name),
    boxes: [box(e.querySelector(mark ? 'svg' : '.map-cluster-seal')), ...(name ? [box(name)] : [])]};
}))`;
const shot = async name => {
  const {result} = await send('Page.captureScreenshot', {format: 'png'});
  fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(result.data, 'base64'));
};

try {
  fs.mkdirSync(OUT, {recursive: true});
  if (MODE === 'count') {
    // --only volume=W_KAMIGYO prints one volume's drawn landmarks and seals by name; --shot NAME also pictures it.
    const only = cliArg('only', '');
    for (const width of [375, 1440]) {
      await emulate(width);
      for (const query of only ? [only] : [...WARDS.map(w => `volume=W_${w}`), ...TAGS.map(t => `tag=${encodeURIComponent(t)}`)]) {
        await openMap(query);
        const c = await evalJs(COUNT);
        console.log(width, decodeURIComponent(query).replace(/.*=(W_)?/, ''), `full ${c.full} small ${c.small} named ${c.named} namedPagoda ${c.namedPagoda} other ${c.other} seals ${c.seals}`);
        if (only) console.log(await evalJs(LIST));
        if (only && cliArg('shot', '')) await shot(`${cliArg('shot', '')}-${width}`);
      }
    }
  } else if (MODE === 'perf') {
    await emulate(1440, false);
    for (const tag of ['寺院', '打卡']) {
      const worst = [];
      for (let run = 0; run < 3; run++) {
        await openMap(`tag=${encodeURIComponent(tag)}`);
        await evalJs(`window.__f = []; let last; requestAnimationFrame(function f(t) { if (last) window.__f.push(t - last); last = t; requestAnimationFrame(f); })`);
        await zoom(1, 3); await zoom(-1, 3);
        worst.push(await evalJs('Math.round(Math.max(...window.__f))'));
      }
      console.log(tag, 'longest frame ms per run', worst.join(' '));
    }
    console.log('GPU', await evalJs(GPU_RENDERER_EXPR));
  } else if (MODE === 'shots') {
    // [name, query]: each is taken as opened and two zoom steps in.
    const VIEWS = [['all', `tag=${encodeURIComponent('打卡')}`], ['ukyo', 'volume=W_UKYO'], ['shimogyo', 'volume=W_SHIMOGYO'], ['nakagyo', 'volume=W_NAKAGYO'], ['yamashina', 'volume=W_YAMASHINA']];
    for (const width of [375, 1440]) {
      await emulate(width);
      for (const {lang, night} of [{lang: 'zh', night: false}, {lang: 'zh', night: true}]) {
        for (const [name, query] of VIEWS) {
          const file = `${name}-${width}-${lang}-${night ? 'night' : 'day'}`;
          await openMap(`${query}${lang === 'ja' ? '&lang=ja' : ''}`, night);
          await shot(file);
          await zoom(1, 2);
          await shot(`${file}-zoom2`);
        }
      }
    }
  } else if (MODE === 'keys') {
    // Tab to a landmark, Enter, Escape. --target .is-line (a type icon) or :not(.is-line) (a pagoda).
    // Use a production build: in dev, StrictMode remounts a marker that React reorders, which drops the returned focus.
    const target = cliArg('target', '.is-line');
    const press = async (key, code, keyCode, text) => {
      for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', {type, key, code, windowsVirtualKeyCode: keyCode, ...(type === 'keyDown' && text ? {text} : {})});
      await sleep(120);
    };
    const state = `JSON.stringify({focus: document.activeElement.tagName + ' ' + (document.activeElement.getAttribute('title') ?? ''),
      sheet: document.querySelector('.map-sheet h3')?.textContent ?? null, volume: !!document.querySelector('.detail-view'),
      selected: document.querySelector('.map-landmark.is-selected')?.className ?? null})`;
    for (const {width, night, reduced, query} of [{width: 1440, night: false, reduced: false, query: 'volume=W_YAMASHINA'}, {width: 375, night: true, reduced: true, query: 'volume=W_SHIMOGYO'}]) {
      await emulate(width, reduced);
      await openMap(query, night);
      await evalJs(`document.querySelector('.leaflet-container').focus()`);
      let found = false;
      for (let i = 0; i < 60 && !found; i++) { await press('Tab', 'Tab', 9); found = await evalJs(`document.activeElement.matches('.map-landmark-icon') && !!document.activeElement.querySelector('.map-landmark${target}')`); }
      console.log(width, 'tab reaches the target', found, await evalJs(state));
      await shot(`keys-${width}-focus`);
      await press('Enter', 'Enter', 13, '\r'); await sleep(900);
      console.log(width, 'enter', await evalJs(state));
      await shot(`keys-${width}-open`);
      await press('Escape', 'Escape', 27); await sleep(900);
      console.log(width, 'escape', await evalJs(state));
    }
  }
  const errors = logs.filter(l => l.level !== 'warning');
  console.log('console errors', errors.length, errors.slice(0, 3).map(l => l.text.slice(0, 200)));
} finally {
  chrome.kill();
}
