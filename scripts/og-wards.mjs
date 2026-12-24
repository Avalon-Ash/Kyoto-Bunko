// Makes each ward's link preview picture, public/og/<slug>.jpg, from its still plate on the site's night colours.
// Usage: node scripts/og-wards.mjs   (needs Chrome; no dev server). Rerun after the still plates change.
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {connectCdp, launchChrome, waitForChrome} from './lib/plate-env.mjs';
import {withEntryPages} from './lib/with-entry-pages.mjs';

/** Its own port: the plate scripts use 9377-9379, and another line may be running them. */
const DEBUG_PORT = 9390;
/** JPEG quality, stepped down until a picture is within OG_MAX_BYTES. */
const QUALITY = {from: .9, to: .5, step: .05};
/** Space left around the box, in picture pixels. */
const MARGIN = 36;

const file = path => fileURLToPath(new URL(`../${path}`, import.meta.url));
const {wards, size, budget} = await withEntryPages(({WARD_KEY_LIST, wardSlug, OG_SIZE, OG_MAX_BYTES}) =>
  ({wards: WARD_KEY_LIST.map(id => ({id, slug: wardSlug(id)})), size: OG_SIZE, budget: OG_MAX_BYTES}));

mkdirSync(file('public/og'), {recursive: true});
const profile = mkdtempSync(join(tmpdir(), 'og-wards-'));
const chrome = launchChrome({port: DEBUG_PORT, profileDir: profile});
process.on('exit', () => {
  if (process.platform === 'win32') spawnSync('taskkill', ['/F', '/T', '/PID', String(chrome.pid)], {stdio: 'ignore'});
  else chrome.kill();
  try { rmSync(profile, {recursive: true, force: true}); } catch {}
});
await waitForChrome(DEBUG_PORT);
const {ws, send, evalJs} = await connectCdp(DEBUG_PORT, {throwOnException: true});
const page = `<html data-theme="dark"><style>${readFileSync(file('src/theme.css'), 'utf8')}</style></html>`;
const {frameTree} = (await send('Page.getFrameTree')).result;
await send('Page.setDocumentContent', {frameId: frameTree.frame.id, html: page});

for (const {id, slug} of wards) {
  const plate = `data:image/webp;base64,${readFileSync(file(`src/studies/toji/plate/static/${id}.day.webp`)).toString('base64')}`;
  const url = await evalJs(`(async () => {
    const img = new Image(); img.src = ${JSON.stringify(plate)}; await img.decode();
    // The still has a wide transparent border: fit the box itself.
    const probe = Object.assign(document.createElement('canvas'), {width: img.width, height: img.height}).getContext('2d');
    probe.drawImage(img, 0, 0);
    const alpha = probe.getImageData(0, 0, img.width, img.height).data;
    let left = img.width, top = img.height, right = 0, bottom = 0;
    for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if (alpha[(y * img.width + x) * 4 + 3] > 8) {
      left = Math.min(left, x); right = Math.max(right, x + 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
    }
    const {width: W, height: H} = ${JSON.stringify(size)}, m = ${MARGIN};
    const canvas = Object.assign(document.createElement('canvas'), {width: W, height: H}), ctx = canvas.getContext('2d');
    const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const sky = ctx.createRadialGradient(W / 2, H * .45, 0, W / 2, H * .45, W * .65);
    sky.addColorStop(0, css('--entry-line')); sky.addColorStop(1, css('--entry-paper'));
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = css('--hira-gold'); ctx.lineWidth = 2; ctx.strokeRect(14, 14, W - 28, H - 28);
    const bw = right - left, bh = bottom - top, k = Math.min((W - 2 * m) / bw, (H - 2 * m) / bh);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, left, top, bw, bh, (W - bw * k) / 2, (H - bh * k) / 2, bw * k, bh * k);
    for (let q = ${QUALITY.from}; q >= ${QUALITY.to}; q -= ${QUALITY.step}) {
      const out = canvas.toDataURL('image/jpeg', q);
      if (atob(out.split(',')[1]).length <= ${budget}) return out;
    }
    throw new Error('over budget');
  })()`);
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(file(`public/og/${slug}.jpg`), bytes);
  console.log(slug, bytes.length);
}
ws.close();
process.exit(0);
