// Accounts for where the home page's plate spends its time: the first visit, one frame, and the cold compile of each program.
// Works on the production build (vite preview): the page half is scripts/lib/engine-probe.mjs, injected before the page's own scripts.
//
//   node scripts/perf-engine.mjs load    [common] [--trace out.json [--categories disabled-by-default-gpu.service]] [--programs out.json] [--driver-warm]   one visit on an empty profile
//   node scripts/perf-engine.mjs frame   [common] [--sets base,quarter,...] [--mobile] [--wards]       one page, each part left out in turn; --wards: every ward
//   node scripts/perf-engine.mjs compile [common] --programs in.json [--only lid,box-side] [--variants original,edgeLod] [--rounds 2] [--hlsl dir]
//   node scripts/perf-engine.mjs picture --gpu --out a/x.png [--edits lidGrad] [--lid-grid 3]     the lid under a pinned clock, for plate-diff.mjs (dev server, or a
//                                                                   build made with NODE_ENV=development vite build --mode development)
//   node scripts/perf-engine.mjs picture --gpu --wards --out dir                             every ward by night and day, whole and at its closest: 44 pictures, about 90 s
//   node scripts/perf-engine.mjs power                                                       which GPU each powerPreference is given
//   common: --url http://127.0.0.1:3102/  --gpu (discrete) | --igpu (integrated)  --angle d3d11|gl|vulkan  --size 1440x900  --dpr 1
//           --edits chips1,trails0 (EDITS below)  --context antialias=false  --cpu 4  --label name
//
// Prints one JSON line a result. Every line has the GPU string, the machine's CPU and GPU load in the second before, and the time.
// `load` and `compile` work a new literal into every fragment shader, so neither Chrome's shader cache nor the driver's has seen it:
// a changed uniform name alone leaves the driver's cache warm (the compiled code is the same). --driver-warm leaves the text as it is.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {PERF_DEBUG_PORT, DEV_HOME_URL, launchTempChrome, waitForChrome, isChromeAlive, connectCdp, sleep, studyUrl} from './lib/plate-env.mjs';
import {cliArg as arg} from './lib/perf-common.mjs';
import {probeSource, compileSource} from './lib/engine-probe.mjs';

const MODE = process.argv[2], has = name => process.argv.includes(`--${name}`);
const URL_ = arg('url', DEV_HOME_URL), ANGLE = arg('angle', 'd3d11'), CPU_RATE = Number(arg('cpu', '1'));
const MOBILE = has('mobile'), [WIDTH, HEIGHT] = arg('size', MOBILE ? '375x812' : '1440x900').split('x').map(Number), DPR = Number(arg('dpr', MOBILE ? '2' : '1'));
const list = (name, fallback = '') => arg(name, fallback).split(',').filter(Boolean);
const LABEL = arg('label', MODE), READY_TIMEOUT_MS = 180_000, SETTLE_MS = 5_000;

/** Parts of the shaders taken out or written another way: what each costs is the difference. Each names the text it looks for; a miss is an error. */
const EDITS = {
  trails0: [{find: String.raw`for\(int i=0;i<20;i\+\+\)`, put: 'for(int i=0;i<0;i++)'}],
  chips1: [{find: String.raw`mChipB=mChipAt\(w,M_R2,13\.7,M_CELL_B\);mChipC=mChipAt\(w,M_R3,41\.3,M_CELL_C\);`, put: 'mChipB=mChipA;mChipC=mChipA;'}],
  chips0: [{find: String.raw`mChipA=mChipAt\(w,M_R1,0\.,M_CELL_A\);mChipB=mChipAt\(w,M_R2,13\.7,M_CELL_B\);mChipC=mChipAt\(w,M_R3,41\.3,M_CELL_C\);`, put: 'mChipA=MChip(1.,0.,.5,.3,vec3(1.,.4,.1),vec3(0.),vec3(.5));mChipB=mChipA;mChipC=mChipA;'}],
  shadowTap0: [{find: String.raw`(float getShadow\( sampler2DShadow[^{]*\{)`, put: '$1 return 1.;'}],
  edgeLod: [{find: String.raw`vec4 t=texture\(tex,mPuv\(p\+d\*r\)\),u=texture\(tex,mPuv\(p\+vec2\(-d\.y,d\.x\)\*r\*\.5\)\);`, put: 'vec4 t=textureLod(tex,mPuv(p+d*r),0.),u=textureLod(tex,mPuv(p+vec2(-d.y,d.x)*r*.5),0.);'}],
  /** No implicit derivative anywhere: a branch that holds one is flattened on D3D, and every pixel runs it. Not the same picture (mip 0, fixed filter widths); the work is alike. */
  explicit: [{find: String.raw`^#version 300 es\n`, put: '#version 300 es\n#define texture(s,p) textureLod(s,p,0.)\n#define fwidth(x) ((x)*0.+.02)\n#define dFdx(x) ((x)*0.+.01)\n#define dFdy(x) ((x)*0.+.01)\n'}],
  explicitLid: [{only: 'lid', find: String.raw`^#version 300 es\n`, put: '#version 300 es\n#define texture(s,p) textureLod(s,p,0.)\n#define fwidth(x) ((x)*0.+.02)\n#define dFdx(x) ((x)*0.+.01)\n#define dFdy(x) ((x)*0.+.01)\n'}],
  /** The same end with the picture all but kept: each derivative is taken before the branches, and what is sampled inside one names its level. */
  lidBranches: [
    {only: 'lid', find: String.raw`vec4 t=texture\(tex,mPuv\(p\+d\*r\)\),u=texture\(tex,mPuv\(p\+vec2\(-d\.y,d\.x\)\*r\*\.5\)\);`, put: 'vec4 t=textureLod(tex,mPuv(p+d*r),0.),u=textureLod(tex,mPuv(p+vec2(-d.y,d.x)*r*.5),0.);'},
    {only: 'lid', find: String.raw`texture\((uFine0|uSoft0),mPuv\(transpose\(M_R2\)\*\(gcen\*M_GY_CELL\)\)\)`, put: 'textureLod($1,mPuv(transpose(M_R2)*(gcen*M_GY_CELL)),0.)'},
    {only: 'lid', find: String.raw`fwidth\(fine\.g\)`, put: 'mFwG'}, {only: 'lid', find: String.raw`vec4 fine=texture\(uFine0,mPuv\(kp\)\);`, put: '$& float mFwG=fwidth(fine.g);'},
    {only: 'lid', find: String.raw`float fw=fwidth\(ph\)`, put: 'float fw=uPx*.31'},
    {only: 'lid', find: String.raw`texture\(uLight,(at|at\+sky)\)`, put: 'textureLod(uLight,$1,0.)'},
    {only: 'lid', find: String.raw`texture\( shadowMap, (vec3\( shadowCoord\.xy \+ vogelDiskSample\( \d, 5, phi \) \* radius, shadowCoord\.z \)) \)`, put: 'textureLod( shadowMap, $1, 0. )'},
  ],
  /** lidBranches with the same mip levels as now: the derivatives of the lid's coordinates are taken once, at the top, and handed to every sample inside a branch. */
  lidGrad: [
    {only: 'lid', find: String.raw`(float mEdgeOut\()`, put: 'vec2 mGx=vec2(0.),mGy=vec2(0.);\n$1'},
    {only: 'lid', find: String.raw`vec4 t=texture\(tex,mPuv\(p\+d\*r\)\),u=texture\(tex,mPuv\(p\+vec2\(-d\.y,d\.x\)\*r\*\.5\)\);`, put: 'vec4 t=textureGrad(tex,mPuv(p+d*r),mGx,mGy),u=textureGrad(tex,mPuv(p+vec2(-d.y,d.x)*r*.5),mGx,mGy);'},
    {only: 'lid', find: String.raw`vec2 kp=vKyotoPlate;`, put: '$& mGx=dFdx(kp)/(2.*LID_PICTURE);mGy=dFdy(kp)/(2.*LID_PICTURE);mLgx=mGx*uLightMap.zw;mLgy=mGy*uLightMap.zw;'},
    {only: 'lid', find: String.raw`texture\((uFine0|uSoft0),mPuv\(transpose\(M_R2\)\*\(gcen\*M_GY_CELL\)\)\)`, put: 'textureLod($1,mPuv(transpose(M_R2)*(gcen*M_GY_CELL)),0.)'},
    {only: 'lid', find: String.raw`fwidth\(fine\.g\)`, put: 'mFwG'}, {only: 'lid', find: String.raw`fwidth\(ph\)`, put: 'mFwPh'},
    {only: 'lid', find: String.raw`vec4 fine=texture\(uFine0,mPuv\(kp\)\);`, put: '$& float mFwG=fwidth(fine.g); vec2 mQ=kp+vec2(mVnoise(kp*.035),mVnoise(kp*.035+7.3))*14.; float mPh=(mQ.y+sin(mQ.x*.085+mQ.y*.02)*5.5+sin(mQ.x*.23+mQ.y*.05)*1.6)/3.4-uTime*.05,mFwPh=fwidth(mPh);'},
    {only: 'lid', find: String.raw`texture\(uLight,(at|at\+sky)\)`, put: 'textureGrad(uLight,$1,mLgx,mLgy)'},
    {only: 'lid', find: String.raw`(vec4 kyotoBaked\(vec2 at,vec2 sky\))`, put: 'vec2 mLgx=vec2(0.),mLgy=vec2(0.);\n$1'},
    {only: 'lid', find: String.raw`texture\( shadowMap, (vec3\( shadowCoord\.xy \+ vogelDiskSample\( \d, 5, phi \) \* radius, shadowCoord\.z \)) \)`, put: 'textureLod( shadowMap, $1, 0. )'},
  ],
  /** The lid without its border's branch, which holds a whole second set of flakes: the main branch reads textures, so both are run. */
  lidNoBorder: [{only: 'lid', find: String.raw`if\(abs\(kp\.x\)>LID_PICTURE\.x\|\|abs\(kp\.y\)>LID_PICTURE\.y\)\{`, put: 'if(false){'}],
  /** The lid and the box's walls without three.js's own lighting, whose result they overwrite. */
  noPbr: [{only: 'lid', find: String.raw`PhysicalMaterial material;[\s\S]*?(?=// The translated lid)`, put: 'vec3 outgoingLight=vec3(0.);\n'}, {only: 'box-side', find: String.raw`PhysicalMaterial material;[\s\S]*?(?=\{\s*vec2 sp=vKyotoSide;)`, put: 'vec3 outgoingLight=vec3(0.);\n'}],
  flatLid: [{find: String.raw`outgoingLight=mFinish\(c,1\.\)\.rgb;`, put: 'outgoingLight=vec3(.2);'}],
};
/** Every edit named, or the program told which file to read more from (--more edits.json: {name: [{find, put, only?}]}). */
const MORE = arg('more', '') ? JSON.parse(readFileSync(arg('more', ''), 'utf8')) : {};
const editsOf = names => names.flatMap(name => {
  const edits = {...EDITS, ...MORE}[name]; if (!edits) throw new Error(`no such edit: ${name}`);
  return edits.map(e => ({name, ...e}));
});
const context = Object.fromEntries(list('context').map(pair => pair.split('=')).map(([k, v]) => [k, v === 'true' ? true : v === 'false' ? false : v]));

/** The parts a frame is measured without: program labels and passes of engine-probe.mjs. */
const SETS = {
  base: {}, quarter: {dpr: DPR / 2}, noShadowPass: {skip: ['fbo']}, noA2C: {noA2C: true}, noLid: {skip: ['lid']}, noBoxSide: {skip: ['box-side']},
  noRelief: {skip: ['relief-stack', 'relief-stack-wood', 'relief', 'relief-wood', 'relief-powder', 'relief-stack-brush', 'relief-brush', 'relief-powder-brush']},
  noBox: {skip: ['box', 'box-coat', 'box-inner', 'MeshPhysicalMaterial']}, noPaper: {skip: ['paper-shadow']}, nothing: {skip: ['all']}, dpr15: {dpr: DPR * 1.5}, lidGrid1: {coarse: [1, 1]}, lidGrid2: {coarse: [2, 2]}, lidGrid3: {coarse: [3, 3]}, lidGrid6: {coarse: [6, 6]}, lid2Triangles: {coarse: [120, 78]}, byProgram: {mode: 'draw'}, byProgramGrid6: {mode: 'draw', coarse: [6, 6]}, byProgramQuarter: {mode: 'draw', dpr: DPR / 2}, byProgram15: {mode: 'draw', dpr: DPR * 1.5},
};
const DEFAULT_SETS = 'base,quarter,noShadowPass,noA2C,noLid,noBoxSide,noRelief,noBox,noPaper,nothing,base,byProgram,byProgramQuarter,byProgram15';

/** `fs` with every body of the function `name` replaced by zeros. @param {string} fs @param {string} name */
function stub(fs, name) {
  const head = new RegExp(String.raw`\b(void|float|vec[234]|MChip)\s+${name}\s*\(([^)]*)\)\s*\{`, 'g'); let out = '', from = 0, m;
  while ((m = head.exec(fs))) {
    let end = head.lastIndex; for (let depth = 1; depth; end++) depth += fs[end] === '{' ? 1 : fs[end] === '}' ? -1 : 0;
    const outs = m[2].split(',').map(p => /\bout\s+(\w+)\s+(\w+)/.exec(p)).filter(Boolean).map(([, type, id]) => `${id}=${type}(0.);`).join('');
    out += fs.slice(from, head.lastIndex) + outs + (m[1] === 'void' ? '' : m[1] === 'MChip' ? 'return MChip(1.,0.,.5,.3,vec3(1.,.4,.1),vec3(0.),vec3(.5));' : `return ${m[1]}(0.);`) + '}';
    from = head.lastIndex = end;
  }
  if (!from) throw new Error(`no function ${name}`);
  return out + fs.slice(from);
}

const cpuTimes = () => os.cpus().reduce((sum, {times}) => { for (const k in times) { sum.all += times[k]; if (k !== 'idle') sum.busy += times[k]; } return sum; }, {all: 0, busy: 0});
/** How busy the machine is before a measurement: other sessions share it. */
async function machine() {
  const a = cpuTimes(); await sleep(1000); const b = cpuTimes();
  const gpu = spawnSync('nvidia-smi', ['--query-gpu=utilization.gpu,clocks.gr,memory.used', '--format=csv,noheader'], {encoding: 'utf8'}).stdout?.trim();
  return {at: new Date().toLocaleString('sv'), cpuBusy: `${Math.round(100 * (b.busy - a.busy) / (b.all - a.all))}%`, nvidia: gpu};
}
const print = row => console.log(JSON.stringify(row));
/** `--use-adapter-luid` for the integrated GPU: Windows numbers the adapters anew at every start, and --force_low_power_gpu does not reach it here. */
function integratedAdapter() {
  const keys = spawnSync('reg', ['query', 'HKLM/SOFTWARE/Microsoft/DirectX'.replaceAll('/', String.fromCharCode(92)), '/s'], {encoding: 'utf8'}).stdout.split(/\r?\n\r?\n/);
  const key = keys.find(k => /Description +REG_SZ +(AMD|Intel)/.test(k)), luid = key && /AdapterLuid +REG_QWORD +(0x[0-9a-f]+)/i.exec(key)?.[1];
  if (!luid) throw new Error('no integrated adapter in the registry');
  return `--use-adapter-luid=0,${Number(luid)}`;
}
// Unlocked, the discrete GPU stays at its clock (one that waits for the next refresh slows down, and its times swell). The integrated one
// stays locked: it cannot keep up anyway, and unlocked its frame intervals come apart from what is shown.
const FLAGS = [...(has('gpu') ? ['--force_high_performance_gpu'] : []), ...(has('igpu') ? [integratedAdapter()] : []),
  ...(MODE === 'frame' && !has('igpu') ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])];

if (await isChromeAlive(PERF_DEBUG_PORT)) { console.error(`Port ${PERF_DEBUG_PORT} already has a Chrome; close it first.`); process.exit(2); }
const load = await machine();
launchTempChrome({port: PERF_DEBUG_PORT, width: WIDTH, height: HEIGHT, extraArgs: FLAGS, angle: ANGLE});
await waitForChrome(PERF_DEBUG_PORT);
const {ws, send, evalJs, logs} = await connectCdp(PERF_DEBUG_PORT, {throwOnException: true});
/** How often each edit matched. @type {Record<string, number>} */
const hits = {};
const literal = () => ((1 + Math.random()) * 1e-3).toExponential(12); // see compileOnce in engine-probe.mjs for its size

/** Opens the page with the probe in it and waits for the first live frame. */
async function open({bust = true, url = URL_} = {}) {
  await send('Emulation.setDeviceMetricsOverride', {width: WIDTH, height: HEIGHT, deviceScaleFactor: DPR, mobile: MOBILE});
  if (CPU_RATE > 1) await send('Emulation.setCPUThrottlingRate', {rate: CPU_RATE});
  const edits = editsOf(list('edits'));
  await send('Page.addScriptToEvaluateOnNewDocument', {source: probeSource({context, edits, ...(bust ? {bust: literal()} : {})})});
  const refused = (await send('Page.navigate', {url})).result?.errorText;
  if (refused) throw new Error(`${url}: ${refused} (is the server up, and DEV_ORIGIN or --url pointing at it?)`);
  const until = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < until && !await evalJs(`Boolean(window.__engine?.marks['renderer:three'] || window.__engine?.marks['renderer:static'])`)) await sleep(100);
  Object.assign(hits, await evalJs('__engine.edits'));
  if (!await evalJs(`Object.keys(window.__engine?.marks ?? {}).some(k => /three|static/.test(k))`)) throw new Error(`no plate on ${url} after ${READY_TIMEOUT_MS / 1000} s`);
  const never = [...new Set(edits.map(e => e.name))].filter(name => !hits[name]); if (never.length) throw new Error(`edits that matched nothing: ${never}`);
}

if (MODE === 'power') {
  for (const powerPreference of ['low-power', 'default', 'high-performance']) {
    const gpu = await evalJs(`(() => { const g = document.createElement('canvas').getContext('webgl2', {powerPreference: '${powerPreference}'}), x = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(x.UNMASKED_RENDERER_WEBGL); })()`);
    print({mode: MODE, label: LABEL, flags: FLAGS, powerPreference, gpu, load});
  }
} else if (MODE === 'load') {
  let bytes = 0, requests = 0; const byHost = {}, urls = new Map();
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Network.requestWillBeSent') { urls.set(m.params.requestId, m.params.request.url); requests++; }
    if (m.method === 'Network.loadingFinished') { const n = m.params.encodedDataLength, u = urls.get(m.params.requestId) ?? ''; bytes += n; const h = u.startsWith('http') ? new URL(u).host : 'other'; byHost[h] = (byHost[h] ?? 0) + n; }
  });
  await send('Network.enable');
  const TRACE = arg('trace', ''), events = [];
  if (TRACE) {
    ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.method === 'Tracing.dataCollected') for (const event of m.params.value) events.push(event); });
    await send('Tracing.start', {transferMode: 'ReportEvents', traceConfig: {includedCategories: ['gpu.angle', 'gpu', 'devtools.timeline', 'blink.user_timing', 'v8', 'loading', 'toplevel', 'disabled-by-default-v8.compile', '__metadata', ...list('categories')], excludedCategories: ['*']}});
  }
  await open({bust: !has('driver-warm')});
  await sleep(SETTLE_MS);
  const page = await evalJs(`(() => { const P = __engine, r = Math.round, nav = performance.getEntriesByType('navigation')[0], res = performance.getEntriesByType('resource');
    const long = performance.getEntriesByType('longtask');
    return {gpu: P.gpu, attrs: P.attrs, contextAt: r(P.contextAt), marks: Object.fromEntries(Object.entries(P.marks).map(([k, v]) => [k, r(v)])),
      nav: {responseEnd: r(nav.responseEnd), dcl: r(nav.domContentLoadedEventEnd), load: r(nav.loadEventEnd)}, fcp: r(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0),
      uploadMs: r(P.uploadMs), uploads: P.uploads, bakeMs: document.querySelector('#scene').dataset.bakeMs, ward: document.querySelector('#scene').dataset.ward,
      firstFrames: P.frames.slice(0, 4).map(f => ({at: r(f.at), cpu: r(f.cpu), gap: r(f.gap), draws: f.draws})),
      programs: P.programs.map(({label, at, callMs, doneMs, vsChars, fsChars}) => ({label, at: r(at), callMs: r(callMs), doneMs: r(doneMs), vsChars, fsChars})),
      files: res.filter(e => /three-renderer|season|reliefs|room|\\.avif|main-|index-/.test(e.name)).map(e => [e.name.split('/').pop().slice(0, 48), r(e.startTime), r(e.responseEnd), e.encodedBodySize]),
      steps: performance.getEntriesByType('measure').filter(e => e.name.startsWith('toji:ward:' + document.querySelector('#scene').dataset.ward)).map(e => [e.name.split(':').pop(), r(e.startTime), r(e.duration)]), long: long.length};
  })()`);
  if (arg('programs', '')) writeFileSync(arg('programs', ''), JSON.stringify(await evalJs('__engine.programs.map(({label, vs, fs, doneMs}) => ({label, vs, fs, doneMs}))')));
  if (TRACE) {
    const done = new Promise(resolve => ws.addEventListener('message', e => { if (JSON.parse(e.data).method === 'Tracing.tracingComplete') resolve(undefined); }));
    await send('Tracing.end'); await done;
    writeFileSync(TRACE, JSON.stringify(events));
  }
  print({mode: MODE, label: LABEL, url: URL_, angle: ANGLE, size: [WIDTH, HEIGHT, DPR], ...page, kb: Math.round(bytes / 1024), requests, kbByHost: Object.fromEntries(Object.entries(byHost).map(([k, v]) => [k, Math.round(v / 1024)])), edits: hits, load, console: logs.map(l => l.text.slice(0, 160)).slice(0, 3)});
} else if (MODE === 'picture') {
  // Same code, same pixels: a pinned clock, reduced motion, nothing but the canvas showing, the hand at rest on the lid.
  await send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: 'reduce'}]});
  await open({bust: false, url: studyUrl('clock=5000&season=winter')});
  if (await evalJs(`Boolean(__engine.marks['renderer:static'])`)) throw new Error(`the still picture came up: ${logs.map(l => l.text.slice(0, 700)).join(' ')}`);
  if (arg('lid-grid', '')) await evalJs(`__engine.coarse = [${Number(arg('lid-grid', '1'))}, ${Number(arg('lid-grid', '1'))}]`);
  await evalJs(`(() => { const s = document.createElement('style'); s.textContent = 'html,body{background:#000!important}body *,body *::before,body *::after{visibility:hidden!important}#scene{visibility:visible!important}'; document.head.append(s); document.querySelector('#scene').scrollIntoView({block: 'center'}); })()`);
  const rest = {x: 700, y: 480}, hand = () => send('Input.dispatchMouseEvent', {type: 'mouseMoved', ...rest});
  /** @param {string} file */
  const shoot = async file => { mkdirSync(path.dirname(file), {recursive: true}); writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', {format: 'png'})).result.data, 'base64')); };
  await sleep(500); await hand(); await sleep(3000);
  if (!has('wards')) await shoot(arg('out', ''));
  else {
    const CLOSEST = 3, SETTLE = 900, ward = () => evalJs(`document.querySelector('#scene').dataset.renderedWard`), order = await evalJs('window.__kyotoCabinetIds');
    if (!order) throw new Error('no window.__kyotoCabinetIds: this is a production build, whose clock cannot be pinned');
    for (const theme of ['night', 'day']) {
      if (theme === 'day') { await evalJs(`document.querySelector('#night').click()`); await sleep(SETTLE); }
      for (const _ of order) {
        const now = await ward();
        for (const view of ['whole', 'near']) {
          if (view === 'near') await send('Input.dispatchMouseEvent', {type: 'mouseWheel', ...rest, deltaX: 0, deltaY: -Math.log(CLOSEST) / .01, modifiers: 2});
          await hand(); await sleep(SETTLE);
          await shoot(path.join(arg('out', ''), `${now}-${theme}-${view}.png`));
        }
        await evalJs(`document.querySelector('#scene').dispatchEvent(new KeyboardEvent('keydown', {key: '0', bubbles: true}))`);
        await evalJs(`document.querySelector('#next-cabinet').click()`);
        for (let i = 0; i < 60 && await ward() === now; i++) await sleep(100);
        if (await ward() === now) throw new Error(`stuck on ${now}`);
        await sleep(SETTLE);
      }
    }
  }
  print({mode: MODE, label: LABEL, out: arg('out', ''), edits: hits, lidGrid: arg('lid-grid', '1'), gpu: await evalJs('__engine.gpu')});
} else if (MODE === 'frame') {
  await open({bust: false});
  await sleep(SETTLE_MS); // the neighbours are built and compiled in the background first
  // A hand circling over the lid: the state a visitor is in, and one that draws every frame (left alone the box draws at FEEL.idleFps).
  let moving = true;
  const hand = (async () => { for (let i = 0; moving; i++) { await send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: WIDTH * (.5 + .12 * Math.cos(i / 9)), y: HEIGHT * (.55 + .08 * Math.sin(i / 9))}); await sleep(40); } })();
  const about = await evalJs('({gpu: __engine.gpu, attrs: __engine.attrs, timer: Boolean(__engine.timer)})');
  for (const name of list('sets', DEFAULT_SETS)) {
    const {dpr = DPR, ...what} = name.startsWith('dpr:') ? {dpr: Number(name.slice(4))} : SETS[name];
    await send('Emulation.setDeviceMetricsOverride', {width: WIDTH, height: HEIGHT, deviceScaleFactor: dpr, mobile: MOBILE});
    print({mode: MODE, label: LABEL, set: name, dpr, ...await evalJs(`__engine.measure(${JSON.stringify({ms: Number(arg('ms', '2500')), ...what})})`), ...about, edits: hits, context, angle: ANGLE, load});
  }
  // --wards: the same frame in each of the cabinet's wards, one key press after another.
  if (has('wards')) for (let left = 11; left; left--) {
    const ward = await evalJs(`document.querySelector('#scene').dataset.ward`);
    print({mode: MODE, label: LABEL, set: 'ward', ward, ...await evalJs(`__engine.measure(${JSON.stringify({ms: Number(arg('ms', '2500'))})})`), ...about, edits: hits, angle: ANGLE, load});
    await evalJs(`document.querySelector('#scene').focus({preventScroll: true})`);
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', {type, key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39, nativeVirtualKeyCode: 39});
    for (let i = 0; i < 80 && await evalJs(`document.querySelector('#scene').dataset.ward`) === ward; i++) await sleep(100);
    await sleep(2500);
  }
  moving = false; await hand;
} else if (MODE === 'compile') {
  const programs = JSON.parse(readFileSync(arg('programs', ''), 'utf8')), only = list('only'), dir = arg('hlsl', '');
  const seen = new Set(), wanted = programs.filter(p => (!only.length || only.includes(p.label)) && !seen.has(p.fs + p.vs) && seen.add(p.fs + p.vs));
  const variants = list('variants', 'original'), rounds = Number(arg('rounds', '2'));
  const gpu = await evalJs(`(() => { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(x.UNMASKED_RENDERER_WEBGL); })()`);
  /** `stub-mHirame`: that function's body gone (its outputs zero), what it adds to the compile; anything else is one of EDITS. */
  const rewrite = ({fs, label}, name) => {
    if (name === 'original') return fs;
    if (name.startsWith('stub-')) return stub(fs, name.slice(5));
    const mine = editsOf([name]).filter(e => !e.only || e.only === label);
    return mine.reduce((text, e) => { if (!new RegExp(e.find).test(text)) throw new Error(`${name} matched nothing in ${label}: ${e.find.slice(0, 80)}`); return text.replace(new RegExp(e.find, 'g'), e.put); }, fs);
  };
  await evalJs(compileSource({vs: '#version 300 es\nvoid main(){gl_Position=vec4(0.);}', fs: '#version 300 es\nprecision highp float;out vec4 pc_fragColor;void main(){pc_fragColor=vec4(1.);\n}', draw: true})); // the GPU process warm
  for (const p of wanted) {
    for (let round = 0; round < rounds; round++) for (const v of round % 2 ? [...variants].reverse() : variants) { // original, new, new, original
      const r = await evalJs(compileSource({vs: p.vs, fs: rewrite(p, v), draw: dir && !round ? 'hlsl' : true}));
      print({mode: MODE, label: LABEL, program: p.label, i: wanted.indexOf(p), variant: v, round, ok: r.ok, linkMs: r.linkMs, drawMs: r.drawMs, error: r.error, ...(r.ok ? {} : {log: r.log}), fsChars: p.fs.length, angle: ANGLE, gpu, load});
      if (r.hlsl) { mkdirSync(dir, {recursive: true}); writeFileSync(path.join(dir, `${p.label}-${v}.hlsl`), r.hlsl); }
    }
  }
} else console.error('modes: load, frame, compile, picture, power');
ws.close();
process.exit(0);
