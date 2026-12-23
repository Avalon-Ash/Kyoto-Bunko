import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { act, createElement, StrictMode } from 'react';
import { createServer } from 'vite';

// docs/adr/0043: one history entry per volume, 「歸、」 is Back, and the address says what is shown.
test('volumes are history entries', async t => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test/kyoto/?season=spring' });
  const { window } = dom;
  t.after(() => window.close());
  Object.assign(globalThis, { window, document: window.document, localStorage: window.localStorage, IS_REACT_ACT_ENVIRONMENT: true });

  const vite = await createServer({
    configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  t.after(() => vite.close());
  const { createRoot } = await import('react-dom/client');
  const { useKyotoEngine } = await vite.ssrLoadModule('/src/hooks/useKyotoEngine.ts');

  /** @type {ReturnType<typeof import('../src/hooks/useKyotoEngine').useKyotoEngine>} */
  let engine;
  let root;
  const Reader = () => { engine = useKyotoEngine(); return null; };
  const mount = async () => {
    root = createRoot(document.getElementById('root'));
    await act(() => root.render(createElement(StrictMode, null, createElement(Reader))));
  };
  t.after(() => act(() => root.unmount()));
  const run = fn => act(async () => { fn(); });
  // history traversal is asynchronous: wait for its popstate.
  const traverse = fn => act(() => new Promise(resolve => {
    window.addEventListener('popstate', () => resolve(), { once: true });
    fn();
  }));
  const query = () => decodeURIComponent(window.location.search);
  const idOf = scope => scope && ('id' in scope ? scope.id : scope.kind);
  const open = () => idOf(engine.scope);

  await mount();
  const start = window.history.length;

  await run(() => engine.setCabinetWard('W_KITA'));
  assert.equal(window.history.length, start, 'another ward on the box adds no entry');
  assert.equal(query(), '?season=spring&ward=W_KITA');

  await run(() => engine.openWard('W_KITA'));
  assert.equal(window.history.length, start + 1);
  assert.equal(query(), '?season=spring&volume=W_KITA');
  await run(() => engine.setActiveType('T_TEMPLE'));
  await run(() => engine.openTag('喫茶', { spotId: 'x', tagId: '喫茶' }));
  await run(() => engine.openTag('正餐', { spotId: 'y', tagId: '正餐' }));
  assert.equal(window.history.length, start + 2, 'a tag from a tag volume reuses its entry: 「歸、」 goes to the ward');

  // Two presses before the first lands are one step, and the ward's tabs and chip come back.
  await traverse(() => { engine.goBack(); engine.goBack(); });
  assert.deepEqual([open(), engine.activeType, engine.returnChip?.spotId], ['W_KITA', 'T_TEMPLE', 'x']);
  await traverse(() => window.history.back());
  assert.deepEqual([open(), engine.returnFocusId, query()], [null, 'W_KITA', '?season=spring&ward=W_KITA']);
  await traverse(() => window.history.forward());
  assert.equal(open(), 'W_KITA');
  await run(() => engine.openWard('W_KITA'));
  assert.equal(window.history.length, start + 2, 'the box handing over late adds nothing');

  // A reload keeps the way back.
  await traverse(() => window.history.forward());
  await act(() => root.unmount());
  await mount();
  assert.deepEqual([open(), idOf(engine.origin), engine.cabinetWard], ['正餐', 'W_KITA', 'W_KITA']);
  await traverse(() => engine.goBack());
  assert.equal(open(), 'W_KITA');

  // Another box chosen after coming home is not lost by going forward and back.
  await traverse(() => engine.goBack());
  await run(() => engine.setCabinetWard('W_NAKAGYO'));
  await traverse(() => window.history.forward());
  await traverse(() => window.history.back());
  assert.deepEqual([open(), engine.cabinetWard, query()], [null, 'W_NAKAGYO', '?season=spring&ward=W_NAKAGYO']);
  await run(() => engine.openWard('W_KITA'));

  // The other ways in: the 御秘帖 index, and the saved list from home and from inside a volume.
  await traverse(() => engine.goBack());
  await run(() => engine.switchMode('tag'));
  await run(() => engine.openTag('喫茶'));
  await traverse(() => engine.goBack());
  assert.deepEqual([open(), engine.mode, engine.returnFocusId], [null, 'tag', '喫茶']);
  // A search result opens its ward with that card leading; Back shows the same words again (not written in the address).
  await run(() => engine.setQuery('稻荷'));
  const searching = window.history.length;
  // (one entry, which takes the place of the tag volume's still ahead: the length does not change)
  await run(() => engine.openWard('W_FUSHIMI', { spotId: 'FS-009', focus: 'FS-009' }));
  await act(() => new Promise(resolve => setTimeout(resolve, 500)));
  assert.deepEqual([open(), engine.filteredSpots[0]?.id, window.history.length], ['W_FUSHIMI', 'FS-009', searching]);
  await traverse(() => engine.goBack());
  assert.deepEqual([open(), engine.mode, engine.query, engine.returnFocusId], [null, 'tag', '稻荷', 'FS-009']);
  assert.doesNotMatch(query(), /稻荷/);
  // Words changed or cleared after coming back replace the entry's, so a reload does not bring the old ones.
  for (const words of ['清水', '']) {
    const length = window.history.length;
    await run(() => engine.setQuery(words));
    await act(() => root.unmount());
    await mount();
    assert.deepEqual([engine.query, engine.mode, window.history.length], [words, 'tag', length]);
    assert.doesNotMatch(query(), /清水/);
  }
  await run(() => engine.openSaved());
  assert.match(query(), /volume=saved/);
  const depth = window.history.length;
  await traverse(() => engine.openSaved());
  assert.deepEqual([open(), window.history.length], [null, depth]);
  await run(() => engine.openWard('W_KITA'));
  await run(() => engine.openSaved());
  await traverse(() => engine.goBack());
  assert.equal(open(), 'W_KITA');

  // An almanac venue: its card leads the volume, through a reload, and the way back keeps the reader's season and event.
  await traverse(() => engine.goBack());
  await run(() => engine.switchMode('seasonal'));
  await run(() => engine.setAlmanac({ browse: 'autumn', range: null }));
  await run(() => engine.openWard('W_KITA', { spotId: 'KT-015', focus: 'EV-012/KT-015' }));
  await act(() => new Promise(resolve => setTimeout(resolve, 500)));
  assert.equal(engine.filteredSpots[0]?.id, 'KT-015');
  await act(() => root.unmount());
  await mount();
  await act(() => new Promise(resolve => setTimeout(resolve, 500)));
  assert.equal(engine.filteredSpots[0]?.id, 'KT-015');
  await traverse(() => engine.goBack());
  assert.deepEqual([open(), engine.mode, engine.almanac.browse, engine.returnFocusId], [null, 'seasonal', 'autumn', 'EV-012/KT-015']);
  await run(() => engine.switchMode('ward'));
  assert.deepEqual([engine.almanac.browse, engine.returnFocusId], ['year', null]);

  // Opened from an address: 「歸、」 closes onto the box without leaving.
  await act(() => root.unmount());
  window.history.pushState(null, '', '?volume=W_SAKYO&season=spring&lang=ja');
  const direct = window.history.length;
  await mount();
  assert.deepEqual([open(), engine.lang, engine.cabinetWard], ['W_SAKYO', 'ja', 'W_SAKYO']);
  await run(() => engine.goBack());
  assert.deepEqual([open(), window.history.length, engine.returnFocusId], [null, direct, 'W_SAKYO']);
  assert.equal(query(), '?season=spring&ward=W_SAKYO&lang=ja');

  // From a tag opened by its address, another tag is a step of its own: Back stays on the site.
  await act(() => root.unmount());
  window.history.pushState(null, '', '?tag=喫茶');
  await mount();
  const shared = window.history.length;
  await run(() => engine.openTag('正餐', { spotId: 'x', tagId: '正餐' }));
  assert.deepEqual([open(), idOf(engine.origin), window.history.length], ['正餐', '喫茶', shared + 1]);
  await traverse(() => engine.goBack());
  assert.deepEqual([open(), engine.returnChip?.spotId], ['喫茶', 'x']);
});
