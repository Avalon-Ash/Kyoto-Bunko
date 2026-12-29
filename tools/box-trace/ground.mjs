// 蓋面從正上方看的三張圖，由網站自己的著色器畫（只在瀏覽器收到的程式文字上改，不改 src）：
//   albedo 反射率（每片金不帶自己的受光）；tilt 每片金的傾斜（R x、G z，(v+1.25)/2.5）與覆蓋（B）；class 梨子地、磨金、金板的份量
// 寫到 tmp/<區>-<季>/。原文留著、改的加在後面：room-env.js 之後還要在同一份文字裡找它的錨點。
// node tools/box-trace/ground.mjs kita autumn 5   （DEV_ORIGIN：dev server）
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {connectCdp, launchChrome, waitForChrome, studyUrl, sleep, cabinetOrder, stepsTo} from '../../scripts/lib/plate-env.mjs';
const [ward, season, texel] = process.argv.slice(2), PORT = 9402, out = p => fileURLToPath(new URL(`tmp/${ward}-${season}/${p}`, import.meta.url));
fs.mkdirSync(out('.'), {recursive: true});
const once = (text, from, to) => { if (text.split(from).length !== 2) throw new Error('not once: ' + from); return text.replace(from, () => to); };
const PACK = t => {
  t = once(t, 'struct MChip{float vis,shape,hx,area;vec3 hue,gl,light;};', 'struct MChip{float vis,shape,hx,area;vec3 hue,gl,light;vec2 tip;};\nvec2 mTipG=vec2(0.);float mCovG=0.;vec3 mClassG=vec3(0.);');
  const after = (from, more) => { t = once(t, from, from + more); };
  after('k.light=mLightOf(mFace(nf,mHk,mFaceK),mFace(nf,mHp,mFaceP));', 'k.tip=tip;k.light=mLightOf(1.,1.);');
  t = once(t, '*mPoolC)*mSh*film;\n  return k;', '*mPoolC)*mSh*film*0.;\n  return k;');
  t = once(t, 'vec3 col=mix(mix(mix(lacq,c1,a),c2,b),c3,c);', 'vec3 col=mix(mix(mix(lacq,c1,a),c2,b),c3,c);mTipG=mix(mix(mix(vec2(0.),mChipA.tip,a),mChipB.tip,b),mChipC.tip,c);mCovG=1.-(1.-a)*(1.-b)*(1.-c);');
  // 反射率裡不要留網站自己的光：漆面的映像與高光、寫死的第二扇窗、磨金讀的公式房間
  after('vec3 mCoat(){return (', '0.)*(');
  after('mSheen=exp(-s*s*M_SHEEN_WIDTH)*mix(.6,1.,mSh)*dim;', '\n  mBand=mSheen=0.;');
  return once(t, 'c+=wN*mNashiji(dens,tint)+wM*mMetal(f0,rise)+wS*mSheet(f0);', 'mClassG=vec3(wN,wM,wS);\n  c+=wN*mNashiji(dens,tint)+wM*mMetal(f0,rise)+wS*mSheet(f0);');
};
const LID_OUT = /'outgoingLight=sqrt\(clamp\(mCoated\(c\)\/max\(mLight\(\),vec3\(1e-4\)\),0\.,1\.\)\);'/;
const MODES = {
  albedo: null,
  tilt: `'outgoingLight=vec3((mTipG*mCovG-(grad-gs)+1.25)/2.5,mCovG);'`,
  class: `'outgoingLight=clamp(mClassG,0.,1.);'`,
};
const chrome = launchChrome({port: PORT, profileDir: fileURLToPath(new URL('../../node_modules/.cache/gold-ground', import.meta.url))});
console.log('chrome pid', chrome.pid);
await waitForChrome(PORT);
try {
  await Promise.all(Object.entries(MODES).map(async ([mode, code]) => {
    const {send, evalJs, ws, logs, target} = await connectCdp(PORT);
    await send('Network.enable'); await send('Network.setCacheDisabled', {cacheDisabled: true});
    await send('Fetch.enable', {patterns: [{urlPattern: '*three-pack.js*', requestStage: 'Response'}, {urlPattern: '*three-renderer.js*', requestStage: 'Response'}]});
    ws.addEventListener('message', async e => {
      const m = JSON.parse(e.data); if (m.method !== 'Fetch.requestPaused') return;
      const {requestId, request, responseHeaders} = m.params;
      try {
        const {result} = await send('Fetch.getResponseBody', {requestId});
        let text = (result.base64Encoded ? Buffer.from(result.body, 'base64').toString('utf8') : result.body).replaceAll('\r\n', '\n');
        if (request.url.includes('three-pack.js')) text = PACK(text);
        else if (code) { if (!LID_OUT.test(text)) throw new Error('no ground probe line'); text = text.replace(LID_OUT, () => code); }
        await send('Fetch.fulfillRequest', {requestId, responseCode: 200, responseHeaders: responseHeaders.filter(h => !/content-length|content-encoding|etag/i.test(h.name)), body: Buffer.from(text).toString('base64')});
        console.log(mode, 'patched', request.url.split('/').pop());
      } catch (error) { console.log('PATCH FAILED', request.url, String(error)); await send('Fetch.continueRequest', {requestId}); }
    });
    const until = async (x, what) => { for (let i = 0; i < 600; i++) { if (await evalJs(x)) return; await sleep(200); } throw new Error(what + ' ' + JSON.stringify(logs.slice(0, 4)).slice(0, 1500)); };
    await send('Page.navigate', {url: studyUrl(`ground&clock=60000&season=${season}`)});
    await until(`document.querySelector('#scene')?.dataset.renderer === 'three'`, 'no picture');
    const {order, startWard} = await cabinetOrder(evalJs), steps = stepsTo(order, startWard, `W_${ward.toUpperCase()}`);
    for (let i = 0; i < Math.abs(steps); i++) { await evalJs(`document.querySelector('#${steps < 0 ? 'previous' : 'next'}-cabinet').click()`); await sleep(150); await until(`!document.querySelector('#next-cabinet').disabled`, 'cabinet'); }
    await until(`document.querySelector('#scene').dataset.renderedWard === 'W_${ward.toUpperCase()}'`, 'ward'); await sleep(800);
    const pictures = await evalJs(`window.__kyotoGround(${Number(texel)})`);
    fs.writeFileSync(out(`${mode}.png`), Buffer.from(pictures.lid.split(',')[1], 'base64'));
    if (mode === 'albedo') fs.writeFileSync(out('walls.png'), Buffer.from(pictures.walls.split(',')[1], 'base64'));
    console.log(mode, 'ok', logs.slice(0, 2)); ws.close(); await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`);
  }));
} finally { chrome.kill(); }
process.exit();
