// Opened from a phone's home screen the site has no browser buttons (public/manifest.webmanifest): what only a reload puts right must offer one itself.
import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM, VirtualConsole } from 'jsdom';
import { readdirSync, readFileSync } from 'node:fs';
import { act, createElement, lazy } from 'react';
import { createServer } from 'vite';

/** A file the page asks for that does not come. */
const lost = file => ({ name: `lost ${file}`, transform(_code, id) { if (id.replaceAll('\\', '/').includes(file)) throw new Error(`${file} did not come`); } });

test('a list that did not load whole offers the reload that would mend it', { timeout: 60000 }, async t => {
  const virtualConsole = new VirtualConsole();
  let reloads = 0;
  // jsdom does not navigate; it says that it was asked to.
  virtualConsole.on('jsdomError', error => { if (/navigation/i.test(error.message)) reloads++; else throw error; });
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://kyoto.test/', virtualConsole });
  t.after(() => window.close());
  Object.assign(globalThis, { window, document: window.document, HTMLInputElement: window.HTMLInputElement, IS_REACT_ACT_ENVIRONMENT: true });
  t.mock.method(console, 'error', () => {}); // the loaders say what was lost
  const vite = await createServer({
    configFile: false, appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true, include: [] },
    plugins: [lost('/data/locales/ja/kita.ts')],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  t.after(() => vite.close());
  const { createRoot } = await import('react-dom/client');
  const { PlaceSearch } = await vite.ssrLoadModule('/src/components/PlaceSearch.tsx');
  const { SeasonalView } = await vite.ssrLoadModule('/src/components/SeasonalView.tsx');
  const { LatePart } = await vite.ssrLoadModule('/src/components/LatePart.tsx');
  const { translate } = await vite.ssrLoadModule('/src/data/i18n.ts');

  const root = createRoot(document.getElementById('root'));
  t.after(() => act(() => root.unmount()));
  for (const lang of ['zh', 'ja']) {
    const say = key => translate(key, lang);
    const pages = {
      part_failed: createElement(LatePart, { key: `part ${lang}`, t: say }, createElement(lazy(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module'))))),
      search_failed: createElement(PlaceSearch, { key: `search ${lang}`, engine: { lang, t: say, query: '清', setQuery() {}, tagCounts: {} } }),
      seasonal_load_failed: createElement(SeasonalView, { key: `almanac ${lang}`, lang, view: { browse: 'year', range: null }, onViewChange() {}, returnFocusId: null, onOpenVenue() {} }),
    };
    for (const [message, page] of Object.entries(pages)) {
      await act(() => root.render(page));
      while (!document.body.textContent.includes(say(message))) await act(() => new Promise(resolve => setTimeout(resolve, 20)));
      const button = [...document.querySelectorAll('button')].find(b => b.textContent === say('reload'));
      assert.ok(button, `${message} (${lang})`);
      const before = reloads;
      await act(() => button.click());
      assert.equal(reloads, before + 1, `${message} (${lang})`);
    }
  }
});

// A part whose code comes when it is opened leaves the page empty when that code is gone, as it is for a page left open over a new version.
test('every part whose code comes late is held by LatePart', () => {
  const folder = new URL('../src/components/', import.meta.url);
  const bare = readdirSync(folder).filter(name => name.endsWith('.tsx') && name !== 'LatePart.tsx' && /\bSuspense\b/.test(readFileSync(new URL(name, folder), 'utf8')));
  assert.deepEqual(bare, []);
});
