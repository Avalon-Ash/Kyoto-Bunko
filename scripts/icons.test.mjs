// The site's icons and its web app manifest: what they say of the page is the page's own, and every picture is there in the size it is said to have.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url)), html = read('index.html').toString(), manifest = JSON.parse(read('public/manifest.webmanifest').toString());
const one = re => { const found = html.match(re); assert.ok(found, String(re)); return found[1]; };
/** A PNG's width and height, from its header. */
const sizeOf = path => { const png = read(path); assert.equal(png.toString('latin1', 1, 4), 'PNG', path); return [png.readUInt32BE(16), png.readUInt32BE(20)]; };

test('the manifest has the page\'s own names and colours', () => {
  assert.equal(manifest.name, one(/<title>(.*?)<\/title>/));
  assert.equal(manifest.short_name, one(/<b>(.*?)<\/b>/), 'the loading page\'s title');
  assert.equal(manifest.short_name, one(/name="apple-mobile-web-app-title" content="(.*?)"/));
  assert.equal(manifest.theme_color, one(/name="theme-color" content="(.*?)"/));
  assert.equal(manifest.background_color, read('src/theme.css').toString().match(/--opening-ground:(#\w+)/)[1], 'the loading page\'s ground');
});

test('every icon is there, as large as it is said to be; a home screen\'s has no clear part', () => {
  for (const {src, sizes} of manifest.icons) assert.equal(sizeOf(`public/${src}`).join('x'), sizes, src);
  assert.equal(sizeOf(`public${one(/rel="icon" href="(.*?)"/)}`).join('x'), one(/rel="icon"[^>]*sizes="(.*?)"/));
  const home = `public${one(/rel="apple-touch-icon" href="(.*?)"/)}`;
  assert.deepEqual(sizeOf(home), [180, 180]);
  for (const path of [home, ...manifest.icons.map(icon => `public/${icon.src}`)]) assert.equal(read(path).includes('tRNS'), false, path);
  assert.ok(manifest.icons.some(icon => icon.purpose === 'maskable'));
});
