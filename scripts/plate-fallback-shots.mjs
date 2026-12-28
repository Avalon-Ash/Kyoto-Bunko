// Renders the still pictures the cabinet shows when three.js cannot run (src/studies/toji/plate/static-plate.js).
// Each picture is the real three.js plate at rest (light centred, lid closed), transparent background: of the home view, on a stage of a
// pixel a camera-plane unit, the box REF_W x REF_H that the fallback maps onto the canvas.
// Usage: node scripts/plate-fallback-shots.mjs [outDir] [themes] [wards] [season]
//   outDir  default src/studies/toji/plate/static          themes  comma list of day,night (default day,night)
//   wards   comma list of ward ids (default all eleven)    Needs the dev server on 127.0.0.1:3000 (npm run dev) and Chrome.
//           or `shadow`: the shadow every box lays on the paper, once a light (shadow[-<season>].<theme>.webp; the plates' own pictures leave it out)
//   season  spring|summer|winter (default: the ward's own plate, which is autumn): by day of every ward, for its light; by night of those it changes
// Files: <WARD>[-<season>].<theme>.webp. Quality steps down until a file is within BUDGET bytes.
import {writeFileSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {FALLBACK_DEBUG_PORT, launchTempChrome, waitForChrome, connectCdp, studyUrl, OWN_SEASON, sleep, cabinetOrder, stepsTo, PLATE_READY} from './lib/plate-env.mjs';

import {pictureLayout} from '../src/studies/toji/plate/static-layout.js';
import {BASE_HALF} from '../src/studies/toji/view.js';

const BUDGET = 150 * 1024, SCALE = 1;
const SHADOW_SCALE = .5; // pixels a camera-plane unit: the shadow has no detail finer
const [outArg, themeArg, wardArg, season] = process.argv.slice(2);
const outDir = outArg ?? fileURLToPath(new URL('../src/studies/toji/plate/static', import.meta.url));
const themes = (themeArg ?? 'day,night').split(',');
mkdirSync(outDir, {recursive: true});
const W = Math.round(2 * BASE_HALF.w * SCALE), H = Math.round(2 * BASE_HALF.h * SCALE), REF = pictureLayout(W, H);
launchTempChrome({port: FALLBACK_DEBUG_PORT, width: W, height: H});
await waitForChrome(FALLBACK_DEBUG_PORT);
const {target, ws, send, evalJs} = await connectCdp(FALLBACK_DEBUG_PORT);
await send('Emulation.setDeviceMetricsOverride', {width: W, height: H, deviceScaleFactor: 1, mobile: false});
await send('Emulation.setDefaultBackgroundColorOverride', {color: {r: 0, g: 0, b: 0, a: 0}});

await send('Page.navigate', {url: studyUrl(season && `season=${season}`)});
for (let i = 0; i < 60 && !(await evalJs(`Boolean(document.querySelector('#scene')?.dataset.lift)`)); i++) await sleep(200);
const {order: allWards, startWard} = await cabinetOrder(evalJs);
const SHADOW = wardArg === 'shadow', wards = SHADOW ? [startWard] : wardArg ? wardArg.split(',') : allWards;

for (const theme of themes) for (const ward of wards) {
  await send('Page.navigate', {url: studyUrl(season && `season=${season}`)});
  for (let i = 0; i < 60 && !(await evalJs(`Boolean(document.querySelector('#scene')?.dataset.lift)`)); i++) await sleep(200);
  await evalJs(`document.querySelector('#motion').click()`); await sleep(200);          // paused: light centred, no trails
  if (theme === 'day') { await evalJs(`document.querySelector('#night').click()`); await sleep(300); }
  const steps = stepsTo(allWards, startWard, ward);
  for (let i = 0; i < Math.abs(steps); i++) {
    await evalJs(`document.querySelector('#${steps < 0 ? 'previous' : 'next'}-cabinet').click()`);
    for (let k = 0; k < 40; k++) { await sleep(150); if (!(await evalJs(`document.querySelector('#next-cabinet').disabled`))) break; }
  }
  // Only the canvas stays visible, filling the viewport, on a transparent page.
  await evalJs(`(()=>{const s=document.createElement('style');s.textContent='html,body{background:transparent!important}*{visibility:hidden!important}#scene{visibility:visible!important;position:fixed!important;left:0!important;top:0!important;width:${W}px!important;height:${H}px!important;transform:none!important;scale:none!important;filter:none!important;opacity:1!important}';document.head.append(s);})()`);
  await sleep(SHADOW ? 300 : 2000);
  // The live plate, not the still picture shown while its shaders compile (a cold cache after a ground-shader change), and in the light of the room: wait for its first frame.
  const light = `${season ?? OWN_SEASON}.${theme === 'night' ? 'moon+candle' : 'day'}`; // as data-room-probe names it (three-renderer.js)
  for (let i = 0; i < 150 && !(await evalJs(`${PLATE_READY} && document.querySelector('#scene').dataset.roomProbe === '${light}'`)); i++) await sleep(200);
  const info = JSON.parse(await evalJs(`JSON.stringify({ward:document.querySelector('#scene').dataset.renderedWard,w:document.querySelector('#scene').width,h:document.querySelector('#scene').height,plate:document.querySelector('#scene').dataset.plate,probe:document.querySelector('#scene').dataset.roomProbe,renderer:document.querySelector('#scene').dataset.renderer})`));
  if (info.ward !== ward || info.plate !== 'true' || info.renderer !== 'three' || info.probe !== light) throw Error(`not ready: ${JSON.stringify(info)}`);
  if (SHADOW) {
    await sleep(1000); // the light just chosen has been drawn by: the shadow is read from the last frame's
    const url = await evalJs(`window.__kyotoShadow(${SHADOW_SCALE}).toDataURL('image/webp', .9)`), picture = Buffer.from(url.split(',')[1], 'base64');
    const name = `shadow${season ? `-${season}` : ''}.${theme}.webp`;
    writeFileSync(join(outDir, name), picture);
    console.log(`${name} ${picture.length} bytes`);
    continue;
  }
  if (await evalJs(`window.__kyotoShadowless()`) !== true) throw Error(`${ward} ${theme}: the shadow is still in the picture`);
  await sleep(200);
  let quality = 84, bytes; // 92 until the ground became a field of chips (docs/plans/2026-11-16-ground-tone.md): that detail does not compress, and the set must stay within 2.5 MB
  for (; quality >= 40; quality -= 4) {
    const shot = await send('Page.captureScreenshot', {format: 'webp', quality, fromSurface: true, clip: {x: Math.round(REF.left), y: Math.round(REF.top), width: Math.round(REF.width), height: Math.round(REF.height), scale: 1}});
    bytes = Buffer.from(shot.result.data, 'base64');
    if (bytes.length <= BUDGET) break;
  }
  const alpha = bytes.subarray(12, 16).toString() === 'VP8X' && (bytes[20] & 0x10) !== 0;
  writeFileSync(join(outDir, `${ward}${season ? `-${season}` : ''}.${theme}.webp`), bytes);
  console.log(`${ward}${season ? `-${season}` : ''}.${theme}.webp ${bytes.length} bytes q${quality} ${info.w}x${info.h} alpha=${alpha}`);
}
await send('Target.closeTarget', {targetId: target.id}).catch(() => {});
ws.close(); process.exit();
