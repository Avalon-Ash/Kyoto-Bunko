// The live box of a ward in autumn, for trace.py and compare.py: node tools/box-trace/live.mjs [day,night,day.afternoon,…] [near,whole,inside,stand] [ward: kita, or minami.winter for another season]   (DEV_ORIGIN: the dev server)
// near: at its closest, where the figures are read. whole: as the page opens, to look at. inside: with the lid away. stand: whole, with the hand at HAND (across, down: 0 to 1), for what stands up under it.
//   live/<name>.png    the canvas as the page shows it, with the interface hidden and the visitor's lamp out (the tracer has no such lamp)
//   live/<name>.json   the pose, the light and TERMS' names
//   live/<name>.f16    half floats [TERMS, h, w, rgba], rows from the bottom: scene-linear, before the tone curve. Only the raised pieces (alpha: whether one is there);
//                      The last is the whole picture, with the lid. inside: the whole picture, then for each of the box's materials where it is seen.
// Nothing in src/ changes: the additions are made to the program text on its way to the browser.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {SHARED_DEBUG_PORT, ensureSharedChrome, connectCdp, studyUrl, sleep, cabinetOrder, stepsTo} from '../../scripts/lib/plate-env.mjs';
import {skySlot} from '../../src/studies/toji/plate/room-sky.js';

const out = p => fileURLToPath(new URL(`live/${p}`, import.meta.url));
fs.mkdirSync(out('.'), {recursive: true});

/** What a raised piece's shader hands over for each term. */
const TERMS = {
  total: null,
  directDiffuse: 'reflectedLight.directDiffuse',
  directSpecular: 'reflectedLight.directSpecular',
  indirectDiffuse: 'reflectedLight.indirectDiffuse',
  indirectSpecular: 'reflectedLight.indirectSpecular',
  coat: 'kyotoCoatTerm',
  albedo: 'diffuseColor.rgb * kyotoTrans',
  finish: 'vec3(metalnessFactor, material.roughness, kyotoCoatRough)', // the last: 0 without a clear coat
  normal: 'inverseTransformDirection(normal, viewMatrix)',
  rest: 'vec3(vRest, vReliefChannel)',
};
const WHOLE = 99; // no piece's term: they give their light, and so do the lid and the walls, which would come developed
const once = (text, from, to) => { if (text.split(from).length !== 2) throw new Error('not once: ' + from); return text.replace(from, () => to); };
const termGlsl = Object.values(TERMS).map((code, i) => code && `if (uTerm == ${i}) outgoingLight = ${code};`).filter(Boolean).join('\n');
const COAT = `vec3 kyotoCoatTerm = vec3(0.); float kyotoCoatRough = 0.;
#ifdef USE_CLEARCOAT
  kyotoCoatTerm = (clearcoatSpecularDirect + clearcoatSpecularIndirect) * material.clearcoat; kyotoCoatRough = material.clearcoat > .5 ? material.clearcoatRoughness : 0.;
#endif`;
function patch(text) {
  text = once(text, '#include <aomap_fragment>${aoMod}', "#include <aomap_fragment>${aoMod.replaceAll('reflectedLight.directDiffuse *= kyotoCoatTT;', 'kyotoTrans = kyotoCoatTT; $&')}");
  text = once(text, "const aoMod = `", `shader.uniforms.uTerm = window.__kyotoTerm ??= {value: 0};
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\\nuniform int uTerm; vec3 kyotoTrans = vec3(1.);')
        .replace('#include <opaque_fragment>', ${JSON.stringify(`${COAT}\n${termGlsl}\n#include <opaque_fragment>`)});
      const aoMod = \``);
  // The lid and the box's outer walls develop their own light (mFinish).
  const LINEAR = `
      shader.uniforms.uTerm = window.__kyotoTerm ??= {value: 0};
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\\nuniform int uTerm;')
        .replace('return sRGBTransferOETF(vec4(kyotoShown(c),a));', 'return uTerm>0?vec4(c,a):sRGBTransferOETF(vec4(kyotoShown(c),a));');
`;
  for (const end of ['patchLidRoom(shader);\n', ".replace('#include <colorspace_fragment>', ''); // mFinish has done both, as on the lid\n"]) text = once(text, end, end + LINEAR);
  text = once(text, 'shared.uPresence.value = presence.x * lampLit;', 'shared.uPresence.value = lamp.intensity = 0;');
  return once(text, 'const w = canvas.width, h = canvas.height;\n    if (size.w', 'window.__kyotoView = {THREE, scene, camera, renderer};\n    const w = canvas.width, h = canvas.height;\n    if (size.w');
}
const STATE = `(()=>{const u=window.__kyotoPlateUniforms,c=document.querySelector('#scene'),r=c.getBoundingClientRect(),b=a=>{const x=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let i=0;i<x.length;i+=32768)s+=String.fromCharCode(...x.subarray(i,i+32768));return btoa(s)};
  const im=t=>({w:t.image.width,h:t.image.height,type:t.type,data:b(t.image.data)});
  return JSON.stringify({rect:[r.x,r.y,r.width,r.height],data:{...c.dataset},terms:${JSON.stringify([...Object.keys(TERMS), 'whole'])},tilt:u.uTilt.value.elements,opening:u.uOpening.value,keyAt:u.uKeyAt.value.toArray(),probeDirect:u.uProbeDirect.value.toArray(),probeExposure:u.uProbeExposure.value,lightGain:u.uLightGain.value,age:u.uAge.value,state:im(u.uState.value),soft:im(u.uSoft0.value),ident:im(u.uIdent0.value)})})()`;
const read = i => `(()=>{const {THREE,scene,camera,renderer}=window.__kyotoView,w=renderer.domElement.width,h=renderer.domElement.height,hidden=[];
  scene.traverse(o=>{if(o.isMesh&&o.visible&&!(o.material.userData.kyoto?.kind==='relief'&&!o.material.customProgramCacheKey().includes('powder'))){o.visible=false;hidden.push(o)}});
  const target=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples:4}),px=new Uint16Array(w*h*4);
  window.__kyotoTerm.value=${i};renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,w,h,px);renderer.setRenderTarget(null);
  window.__kyotoTerm.value=0;for(const o of hidden)o.visible=true;target.dispose();renderer.resetState();
  const x=new Uint8Array(px.buffer);let s='';for(let j=0;j<x.length;j+=32768)s+=String.fromCharCode(...x.subarray(j,j+32768));return btoa(s)})()`;

/** The names of the box's materials, and with one of them (or none) its light or where it is seen. */
const INSIDE = `[...new Set((()=>{const l=[];window.__kyotoView.scene.traverse(o=>{if(o.isMesh&&o.material.userData.kyoto?.kind==='box')l.push(o.material.userData.kyoto.name)});return l})())]`;
const readInside = name => `(()=>{const {THREE,scene,camera,renderer}=window.__kyotoView,w=renderer.domElement.width,h=renderer.domElement.height,kept=[];
  if(${JSON.stringify(name)})scene.traverse(o=>{if(!o.isMesh||!o.visible)return;const m=o.material;if(m.userData.kyoto?.name===${JSON.stringify(name)}&&m.userData.kyoto.kind==='box')return;kept.push([m,m.colorWrite]);m.colorWrite=false});
  const target=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples:4}),px=new Uint16Array(w*h*4);
  window.__kyotoTerm.value=${WHOLE};renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,w,h,px);renderer.setRenderTarget(null);window.__kyotoTerm.value=0;
  for(const [m,on] of kept)m.colorWrite=on;target.dispose();renderer.resetState();
  const x=new Uint8Array(px.buffer);let s='';for(let j=0;j<x.length;j+=32768)s+=String.fromCharCode(...x.subarray(j,j+32768));return btoa(s)})()`;

/** A moment whose sky is this slot's, for the page's ?at=; "steady" when none is asked for. */
function moment(light, slot) {
  if (!slot) return 'steady';
  const from = Date.parse('2026-11-01T00:00:00+09:00'), HOUR = 3.6e6;
  for (let h = 0; h < 24 * 30; h++) if (skySlot(from + h * HOUR, light === 'night') === slot) return String(from + h * HOUR);
  throw new Error(`no moment of November is ${light}.${slot}`);
}

const place = process.argv[4] ?? 'kita', [ward, season = 'autumn'] = place.split('.'), wardId = `W_${ward.toUpperCase()}`;
await ensureSharedChrome();
for (const theme of (process.argv[2] ?? 'day,night').split(',')) for (const view of (process.argv[3] ?? 'near').split(',')) {
  const {send, evalJs, ws, target, logs} = await connectCdp(SHARED_DEBUG_PORT, {throwOnException: true}), name = `${place}-${theme}-${view}`, [light, slot] = theme.split('.');
  const until = async (x, what) => { for (let i = 0; i < 400 && !logs.some(l => l.text?.includes('unavailable')); i++) { if (await evalJs(x)) return; await sleep(150); } throw new Error(`${name}: ${what} ${JSON.stringify(logs.slice(0, 4))}`); };
  try {
    await send('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: 1, mobile: false});
    await send('Network.enable'); await send('Network.setCacheDisabled', {cacheDisabled: true});
    await send('Fetch.enable', {patterns: [{urlPattern: '*/plate/three-renderer.js*', requestStage: 'Response'}]});
    ws.addEventListener('message', async e => {
      const m = JSON.parse(e.data); if (m.method !== 'Fetch.requestPaused') return;
      const {requestId, responseHeaders} = m.params, {result} = await send('Fetch.getResponseBody', {requestId});
      const text = (result.base64Encoded ? Buffer.from(result.body, 'base64').toString('utf8') : result.body).replaceAll('\r\n', '\n');
      let body; try { body = patch(text); } catch (error) { console.error(error); process.exit(1); }
      await send('Fetch.fulfillRequest', {requestId, responseCode: 200, responseHeaders: responseHeaders.filter(h => !/content-length|content-encoding|etag/i.test(h.name)), body: Buffer.from(body).toString('base64')});
    });
    await send('Page.navigate', {url: studyUrl(`season=${season}&at=${moment(light, slot)}`)});
    await until(`document.querySelector('#scene')?.dataset.renderer === 'three' && document.querySelector('#scene').dataset.roomProbe?.includes('.')`, 'the traced room never came');
    if (view !== 'stand') { await evalJs(`document.querySelector('#motion').click()`); await sleep(200); } // held still nothing stands up
    if (light === 'day') { await evalJs(`document.querySelector('#night').click()`); await sleep(300); }
    const {order, startWard} = await cabinetOrder(evalJs), steps = stepsTo(order, startWard, ward);
    for (let i = 0; i < Math.abs(steps); i++) { await evalJs(`document.querySelector('#${steps < 0 ? 'previous' : 'next'}-cabinet').click()`); await sleep(150); await until(`!document.querySelector('#next-cabinet').disabled`, 'the cabinet did not come round'); }
    await evalJs(`document.querySelector('#scene').scrollIntoView({block:'center'})`); await sleep(300);
    const [left, top, w, h] = await evalJs(`(()=>{const r=document.querySelector('#scene').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()`), [across, down] = view === 'stand' ? (process.env.HAND ?? '.5,.45').split(',').map(Number) : [.5, .45], x = left + w * across, y = top + h * down;
    for (const at of [{x: x - 30, y: y - 20}, {x, y}]) { await send('Input.dispatchMouseEvent', {type: 'mouseMoved', ...at}); await sleep(120); }
    if (view === 'near') await send('Input.dispatchMouseEvent', {type: 'mouseWheel', x, y, deltaX: 0, deltaY: -Math.log(3) / .01, modifiers: 2}); // as plate-shot.mjs zoom 3
    await sleep(2800); await send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: x + 1, y}); await sleep(400);
    if (view === 'inside') {
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1});
      await until(`document.querySelector('#scene').dataset.opening === '1.000'`, 'the lid did not come off'); await sleep(1500);
    }
    const state = await evalJs(STATE), {data, probeExposure} = JSON.parse(state);
    if (data.renderedWard !== wardId || data.roomProbe !== `${season}.${light === 'day' ? 'day' : 'moon+candle'}`) throw new Error(`${name}: ${data.renderedWard} ${data.roomProbe}`);
    if (slot && data.skySlot !== slot) throw new Error(`${name}: the page shows ${data.skySlot}`);
    const materials = view === 'inside' ? await evalJs(INSIDE) : null, planes = [];
    fs.writeFileSync(out(`${name}.json`), materials ? JSON.stringify({...JSON.parse(state), terms: ['total', ...materials]}) : state);
    for (const code of materials ? ['', ...materials].map(readInside) : [...Object.keys(TERMS).map((_, i) => read(i)), readInside('')]) planes.push(Buffer.from(await evalJs(code), 'base64'));
    fs.writeFileSync(out(`${name}.f16`), Buffer.concat(planes));
    // The interface sits over the canvas: only the canvases and what they stand in stay visible.
    await evalJs(`(()=>{const s=document.createElement('style');s.textContent='body *{visibility:hidden!important}#scene,.room-picture,.room-picture *{visibility:visible!important}';document.head.append(s)})()`);
    await sleep(300);
    const scroll = await evalJs('[scrollX,scrollY]'), shot = await send('Page.captureScreenshot', {format: 'png', clip: {x: left + scroll[0], y: top + scroll[1], width: w, height: h, scale: 1}});
    fs.writeFileSync(out(`${name}.png`), Buffer.from(shot.result.data, 'base64'));
    console.log(name, w, h, data.roomProbe, 'zoom', data.zoom, 'pan', data.pan, 'exposure', probeExposure.toFixed(3), planes.length, 'terms', logs.length ? JSON.stringify(logs.slice(0, 3)) : '');
  } finally { await send('Target.closeTarget', {targetId: target.id}).catch(() => {}); ws.close(); }
}
process.exit(0);
