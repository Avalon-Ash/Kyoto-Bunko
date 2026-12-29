// What the lid, the box's walls and the pieces are made of, as the site's own shader paints them, for scripts/bake-light.py: node scripts/plate-ground.mjs <outDir> W_KITA [season] [texels a unit]
// Needs the dev server (DEV_ORIGIN) and Chrome. lid.png is the plate from straight above, walls.png the walls of BAKED_LIGHT.box; each value stored as its square root.
// piece.png is the pieces' colour (square root) laid out as the atlas's first plane at half size, finish.png their metalness, roughness and clear lacquer's roughness (0: none).
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {SHARED_DEBUG_PORT, ensureSharedChrome, connectCdp, studyUrl, sleep, cabinetOrder, stepsTo} from './lib/plate-env.mjs';

const [out, ward, season = 'autumn', texel = '3'] = process.argv.slice(2);
await ensureSharedChrome();
const {target, ws, send, evalJs} = await connectCdp(SHARED_DEBUG_PORT);
const until = async (expression, what) => {
  for (let i = 0; i < 200; i++) { if (await evalJs(expression)) return; await sleep(200); }
  throw new Error(`plate-ground: ${what} (${ward}, ${season})`);
};
try {
  await send('Page.navigate', {url: studyUrl(`ground&clock=60000&season=${season}`)});
  await until(`document.querySelector('#scene')?.dataset.renderer === 'three'`, 'no picture drawn');
  const {order, startWard} = await cabinetOrder(evalJs), steps = stepsTo(order, startWard, ward);
  for (let i = 0; i < Math.abs(steps); i++) {
    await evalJs(`document.querySelector('#${steps < 0 ? 'previous' : 'next'}-cabinet').click()`);
    await sleep(150);
    await until(`!document.querySelector('#next-cabinet').disabled`, 'the cabinet did not come round');
  }
  await until(`document.querySelector('#scene').dataset.renderedWard === '${ward}'`, 'the ward was not drawn');
  await sleep(500);
  const pictures = await evalJs(`window.__kyotoGround(${Number(texel)})`);
  if (!pictures) throw new Error('plate-ground: no picture came back');
  for (const [name, url] of Object.entries(pictures)) writeFileSync(join(out, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
} finally { await send('Target.closeTarget', {targetId: target.id}); ws.close(); }
