// The ward entry pages (docs/adr/0047). Generated in memory: CI runs the tests before the build.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, statSync} from 'node:fs';
import {posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import {withEntryPages, withModules} from './lib/with-entry-pages.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const OG_BUDGET = 200 * 1024;

/** The expected values, from the data itself rather than from the generator. */
const data = () => withModules(async load => ({
  wards: (await load('/src/data/wards.ts')).WARD_KEYS,
  spots: (await load('/src/data/spots-loader.ts')).loadAllSchemasSync(),
}));

test('every ward has a zh and ja entry page, listed in the sitemap, with its own preview data and no dead link', async () => {
  const {wards, spots} = await data();
  await withEntryPages(async ({buildEntryFiles, noscriptLinks, SITE_URL}) => {
    const files = await buildEntryFiles();
    const pages = [...files].filter(([name]) => name.endsWith('.html'));
    assert.equal(pages.length, wards.length * 2);

    /** A link from a page, as the file it asks the build for. */
    const exists = (from, href) => {
      let path = posix.join(posix.dirname(from), href.split('?')[0]);
      if (path === '.' || path.endsWith('/')) path = posix.join(path, 'index.html');
      return files.has(path) || path === 'index.html' || existsSync(`${root}/public/${path}`);
    };
    const seen = {title: new Set(), description: new Set(), canonical: new Set()};
    const images = new Map();
    for (const ward of wards) {
      for (const dir of ['', 'ja/']) {
        const path = `${dir}${ward.slice(2).toLowerCase()}/`, name = `${path}index.html`, html = files.get(name);
        assert.ok(html, name);
        const one = re => { const found = html.match(re); assert.ok(found, `${name} ${re}`); return found[1]; };
        const values = {
          title: one(/<title>(.+?)<\/title>/),
          description: one(/<meta name="description" content="(.+?)">/),
          canonical: one(/<link rel="canonical" href="(.+?)">/),
        };
        for (const [key, value] of Object.entries(values)) seen[key].add(value);
        assert.equal(values.canonical, SITE_URL + path);
        assert.equal(one(/property="og:url" content="(.+?)"/), SITE_URL + path);
        const image = one(/property="og:image" content="(.+?)"/);
        assert.ok(image.startsWith(SITE_URL), image);
        const file = `${root}/public/${image.slice(SITE_URL.length)}`;
        assert.ok(statSync(file).size <= OG_BUDGET, file);
        images.set(image, [...(images.get(image) ?? []), ward]);

        const expected = spots.filter(s => s.wardId === ward).map(s => s.id).sort();
        assert.deepEqual([...html.matchAll(/data-spot="(.+?)"/g)].map(m => m[1]).sort(), expected, name);

        for (const [, href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
          if (!/^https:/.test(href)) assert.ok(exists(name, href), `${name} → ${href}`);
          else if (href.startsWith(SITE_URL)) assert.ok(exists('index.html', href.slice(SITE_URL.length) || './'), `${name} → ${href}`);
        }
        assert.equal(one(/class="open" href="([^"]+)"/).replaceAll('&#38;', '&').replace(/^(\.\.\/)+/, ''), `?ward=${ward}${dir ? '&lang=ja' : ''}`, name);
      }
    }
    for (const set of Object.values(seen)) assert.equal(set.size, wards.length * 2);
    // One picture per ward, shared by its two languages.
    assert.equal(images.size, wards.length);
    for (const owners of images.values()) assert.equal(new Set(owners).size, 1);

    const locs = [...files.get('sitemap.xml').matchAll(/<loc>(.+?)<\/loc>/g)].map(m => m[1]);
    assert.deepEqual(locs.sort(), [SITE_URL, ...pages.map(([name]) => SITE_URL + name.replace('index.html', ''))].sort());
    const home = [...noscriptLinks().matchAll(/href="\.\/([^"]+)"/g)].map(m => `${m[1]}index.html`);
    assert.deepEqual(home.sort(), pages.map(([name]) => name).sort());
  });
});
