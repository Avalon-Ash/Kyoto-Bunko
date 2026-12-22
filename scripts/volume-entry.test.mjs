import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { act, createElement, useState } from 'react';
import { createServer } from 'vite';

test('a card tag switches the open volume without replaying the entry animation', async t => {
  const dom = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true });
  const { window } = dom;
  t.after(() => window.close());
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.CSS = { supports: () => true };
  window.HTMLElement.prototype.scrollTo = () => {};
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    return this.matches('button[data-tag-id]') ? new window.DOMRect(16, 240, 80, 24)
      : new window.DOMRect(0, 0, window.innerWidth, window.innerHeight);
  };
  const animate = t.mock.fn(() => ({ finished: Promise.resolve(), pause() {}, play() {}, cancel() {} }));
  window.Element.prototype.animate = animate;

  // Use Vite's SSR transform for the production spot loader's import.meta.glob, without listening on a port.
  const vite = await createServer({
    configFile: false,
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  t.after(() => vite.close());
  const { createRoot } = await import('react-dom/client');
  const { DetailView } = await vite.ssrLoadModule('/src/components/DetailView.tsx');
  const { WARD_KEYS, loadSpotsByWard } = await vite.ssrLoadModule('/src/data/index.ts');
  const { ALL_TYPES } = await vite.ssrLoadModule('/src/lib/spot-scope.ts');
  const ward = WARD_KEYS[0];
  const spot = (await loadSpotsByWard(ward, 'zh')).find(item => item.tagIds?.length);
  assert.ok(spot);
  const noop = () => {};
  const opened = t.mock.fn();
  function Reader() {
    const [scope, setScope] = useState({ kind: 'ward', id: ward });
    const engine = {
      scope, lang: 'zh', activeType: ALL_TYPES, localTags: [], tagCounts: {}, typeCounts: {},
      filteredSpots: [spot], t: key => key,
      openTag(tagId, chip) {
        opened(tagId, chip);
        setScope({ kind: 'tag', id: tagId });
      },
    };
    return createElement(DetailView, { engine, preferences: { night: true, paused: false }, onEntryComplete: noop });
  }

  const container = document.getElementById('root');
  const root = createRoot(container);
  try {
    await act(() => root.render(createElement(Reader)));
    const chip = Array.from(container.querySelectorAll('button')).find(button => button.matches('.spot-entry button[data-tag-id]'));
    assert.ok(chip);
    const tagId = chip.dataset.tagId;
    assert.equal(animate.mock.callCount(), 1, 'initial entry plays the no-origin fade');
    animate.mock.resetCalls();

    await act(() => chip.click());
    assert.deepEqual(opened.mock.calls[0].arguments, [tagId, { spotId: spot.id, tagId }]);
    assert.equal(container.querySelector('.detail-heading .ui-kicker').textContent, 'scope_all_kyoto');
    assert.equal(animate.mock.callCount(), 0, 'switching scopes must leave the volume fully visible');
  } finally {
    await act(() => root.unmount());
  }
});
