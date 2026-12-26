// Captures autumn W_KITA near-view state (matching plate-shot.mjs kita-*-near) and per-light isolation shots for diagnosis.
// Usage: node tools/box-trace/live.mjs
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {SHARED_DEBUG_PORT, ensureSharedChrome, connectCdp, studyUrl, sleep, cabinetOrder, stepsTo} from '../../scripts/lib/plate-env.mjs';

const here = new URL('./', import.meta.url);
const out = p => fileURLToPath(new URL(p, here));
fs.mkdirSync(out('live'), {recursive: true});
fs.mkdirSync(out('live/lights-fix'), {recursive: true});

await ensureSharedChrome();

// Modes for per-light decomposition on kita-night-near (plus day-near baseline).
// Each mode toggles the five lighting terms without modifying src/ on disk:
//   direct (candle/shoji directional key), sh (SH diffuse), refl (room PMREM specular + clearcoat),
//   baked (old kyotoLit.rgb additive bounce), lamp (hand PointLight).
const JOBS = [
  {name: 'kita-day-near', theme: 'day', saveState: true, lights: {direct: 1, sh: 1, refl: 1, baked: 1, lamp: 1}},
  {name: 'kita-night-near', theme: 'night', saveState: true, lights: {direct: 1, sh: 1, refl: 1, baked: 1, lamp: 1}},
  {name: 'lights-fix/night-nolamp', theme: 'night', lights: {direct: 1, sh: 1, refl: 1, baked: 1, lamp: 0}},
  {name: 'lights-fix/night-direct', theme: 'night', lights: {direct: 1, sh: 0, refl: 0, baked: 0, lamp: 0}},
  {name: 'lights-fix/night-sh', theme: 'night', lights: {direct: 0, sh: 1, refl: 0, baked: 0, lamp: 0}},
  {name: 'lights-fix/night-refl', theme: 'night', lights: {direct: 0, sh: 0, refl: 1, baked: 0, lamp: 0}},
  {name: 'lights-fix/night-baked', theme: 'night', lights: {direct: 0, sh: 0, refl: 0, baked: 1, lamp: 0}},
  {name: 'lights-fix/night-lamp', theme: 'night', lights: {direct: 0, sh: 0, refl: 0, baked: 0, lamp: 1}},
];

const STATE = `(()=>{const u=window.__kyotoPlateUniforms,c=document.querySelector('#scene'),r=c.getBoundingClientRect(),b=a=>{const x=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let i=0;i<x.length;i+=32768)s+=String.fromCharCode(...x.subarray(i,i+32768));return btoa(s)};
  const im=t=>({w:t.image.width,h:t.image.height,type:t.type,data:b(t.image.data)});
  return JSON.stringify({rect:[r.x,r.y,r.width,r.height],canvas:[c.width,c.height],data:{...c.dataset},tilt:u.uTilt.value.elements,opening:u.uOpening.value,presence:u.uPresence.value,lamp:u.uLamp.value.toArray(),keyAt:u.uKeyAt.value.toArray(),keyC:u.uKeyC.value.toArray(),probeDirect:u.uProbeDirect.value.toArray(),probeExposure:u.uProbeExposure.value,probeBurn:u.uProbeBurn.value,lightGain:u.uLightGain.value,roomLit:u.uRoomLit.value,age:u.uAge.value,px:u.uPx.value,state:im(u.uState.value),soft:im(u.uSoft0.value),ident:im(u.uIdent0.value)})})()`;

const patchSource = (url, text, lights) => {
  const {direct, sh, refl, baked, lamp} = lights;
  if (direct && sh && refl && baked && lamp) return text;
  if (url.includes('room-env.js')) {
    if (!sh) text = text.replace('return max(shGetIrradianceAt(worldNormal, uProbeSH), vec3(0.0)) * uProbeExposure;', 'return vec3(0.0);');
    if (!refl) text = text.replace('return light * uProbeExposure;', 'return vec3(0.0);');
  }
  if (url.includes('three-renderer.js')) {
    if (!direct) text = text.replace('key.color.setRGB(x, y, z); key.intensity = 1;', 'key.color.setRGB(0, 0, 0); key.intensity = 0;');
    if (!lamp) text = text.replace('lamp.intensity = ROOM.lamp.glow[time] * (ROOM.lamp.rest + presence.x) * lampLit;', 'lamp.intensity = 0;');
    if (!baked) text = text.replace('if (uProbeExposure <= 0.0 || uKeyAt.w == 0.0) reflectedLight.indirectSpecular += kyotoLit.rgb * uRoomTint * uLightGain;', 'reflectedLight.indirectSpecular += vec3(0.0);');
  }
  return text;
};

const runJob = async job => {
  const {send, evalJs, ws, target, logs} = await connectCdp(SHARED_DEBUG_PORT);
  try {
    await send('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 1, mobile: false});
    const needsPatch = Object.values(job.lights).some(v => !v);
    if (needsPatch) {
      await send('Network.enable');
      await send('Network.setCacheDisabled', {cacheDisabled: true});
      await send('Fetch.enable', {patterns: [
        {urlPattern: '*room-env.js*', requestStage: 'Response'},
        {urlPattern: '*three-renderer.js*', requestStage: 'Response'},
      ]});
      ws.addEventListener('message', async e => {
        const m = JSON.parse(e.data);
        if (m.method !== 'Fetch.requestPaused') return;
        const {requestId, request, responseHeaders} = m.params;
        try {
          const {result} = await send('Fetch.getResponseBody', {requestId});
          const raw = (result.base64Encoded ? Buffer.from(result.body, 'base64').toString('utf8') : result.body).replaceAll('\r\n', '\n');
          const patched = patchSource(request.url, raw, job.lights);
          await send('Fetch.fulfillRequest', {
            requestId, responseCode: 200,
            responseHeaders: responseHeaders.filter(h => !/content-length|content-encoding|etag/i.test(h.name)),
            body: Buffer.from(patched).toString('base64'),
          });
        } catch (err) {
          console.log('PATCH FAILED', job.name, request.url, String(err));
          await send('Fetch.continueRequest', {requestId});
        }
      });
    }
    await send('Page.navigate', {url: studyUrl('season=autumn')});
    for (let i = 0; i < 60 && !(await evalJs(`Boolean(document.querySelector('#scene')?.dataset.lift)`)); i++) await sleep(200);
    for (let i = 0; i < 150 && (await evalJs(`document.querySelector('#scene')?.dataset.renderer`)) !== 'three'; i++) await sleep(200);
    // Wait until traced room probe is loaded (not fallback)
    for (let i = 0; i < 100 && !(await evalJs(`document.querySelector('#scene')?.dataset.roomProbe?.includes('.')`)); i++) await sleep(150);
    const {order, startWard} = await cabinetOrder(evalJs);
    const stepCount = stepsTo(order, startWard, 'kita');
    await evalJs(`document.querySelector('#motion').click()`);
    await sleep(200);
    if (job.theme === 'day') { await evalJs(`document.querySelector('#night').click()`); await sleep(300); }
    for (let i = 0; i < Math.abs(stepCount); i++) {
      await evalJs(`document.querySelector('#${stepCount < 0 ? 'previous' : 'next'}-cabinet').click()`);
      for (let k = 0; k < 40; k++) { await sleep(150); if (!(await evalJs(`document.querySelector('#next-cabinet').disabled`))) break; }
    }
    await evalJs(`document.querySelector('#scene').scrollIntoView({block:'center'})`);
    await sleep(300);
    const r = await evalJs(`(()=>{const c=document.querySelector('#scene').getBoundingClientRect();return [c.x,c.y,c.width,c.height,scrollX,scrollY];})()`);
    const x = r[0] + r[2] * 0.5, y = r[1] + r[3] * 0.45;
    await send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: x - 30, y: y - 20});
    await sleep(120);
    await send('Input.dispatchMouseEvent', {type: 'mouseMoved', x, y});
    await send('Input.dispatchMouseEvent', {type: 'mouseWheel', x, y, deltaX: 0, deltaY: -Math.log(3) / .01, modifiers: 2});
    await sleep(2800);
    await send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: x + 1, y});
    await sleep(400);
    const shot = await send('Page.captureScreenshot', {format: 'png', clip: {x: Math.max(0, r[0] + r[4]), y: Math.max(0, r[1] + r[5]), width: r[2], height: r[3], scale: 1}});
    fs.writeFileSync(out(`live/${job.name}.png`), Buffer.from(shot.result.data, 'base64'));
    const stateStr = await evalJs(STATE);
    if (job.saveState) fs.writeFileSync(out(`live/${job.name}.json`), stateStr);
    const s = JSON.parse(stateStr);
    console.log(job.name, 'rect', s.rect.map(v => Math.round(v)), 'zoom', s.data.zoom, 'pan', s.data.pan, 'probe', s.data.roomProbe, 'exp', s.probeExposure.toFixed(3), 'pres', s.presence.toFixed(3), 'direct', s.probeDirect.map(v => +v.toFixed(2)), 'lightGain', s.lightGain.toFixed(3));
    if (logs.length) console.log('  logs:', logs.slice(0, 4).map(l => `${l.level}: ${l.text}`).join(' | '));
  } finally {
    await send('Target.closeTarget', {targetId: target.id}).catch(() => {});
    ws.close();
  }
};

for (const job of JOBS) await runJob(job);
process.exit(0);
