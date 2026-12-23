import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { act, createElement, useState } from 'react';
import { createServer } from 'vite';

// GitHub issue 2: dates the wrong way round were refused, but the last search stayed below as if it still held.
test('a refused date range takes the last results down with it', { timeout: 60000 }, async t => {
  const dom = new JSDOM('<div id="root"></div>');
  const { window } = dom;
  t.after(() => window.close());
  Object.assign(globalThis, { window, document: window.document, HTMLInputElement: window.HTMLInputElement, IS_REACT_ACT_ENVIRONMENT: true });
  const vite = await createServer({
    configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  t.after(() => vite.close());
  const { createRoot } = await import('react-dom/client');
  const { SeasonalView } = await vite.ssrLoadModule('/src/components/SeasonalView.tsx');
  const { translate } = await vite.ssrLoadModule('/src/data/i18n.ts');

  /** @type {import('../src/lib/seasonal-query').AlmanacView} */
  let view = { browse: 'autumn', range: null };
  const Page = () => {
    const [almanac, setAlmanac] = useState(view);
    view = almanac;
    return createElement(SeasonalView, { lang: 'zh', view: almanac, onViewChange: setAlmanac, returnFocusId: null, onOpenVenue() {} });
  };
  const root = createRoot(document.getElementById('root'));
  t.after(() => act(() => root.unmount()));
  await act(() => root.render(createElement(Page)));
  const rows = () => document.querySelectorAll('.seasonal-results > li').length;
  while (!rows()) await act(() => new Promise(resolve => setTimeout(resolve, 20)));
  const inAutumn = rows();

  /** @returns {HTMLInputElement} */
  const field = name => document.querySelector(`input[name=${name}]`);
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  const search = async (from, to) => {
    for (const [name, value] of Object.entries({ from, to })) await act(() => {
      setValue.call(field(name), value);
      field(name).dispatchEvent(new window.Event('input', { bubbles: true }));
    });
    await act(() => { document.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); });
  };
  const heading = () => document.querySelector('.seasonal-summary h3').textContent;
  const refusal = () => document.querySelector('.seasonal-error')?.textContent ?? null;
  const autumn = translate('seasonal_autumn', 'zh');
  const early = '2027-04-01', late = '2027-04-07';

  await search(early, late);
  assert.deepEqual([view.range, refusal()], [{ from: early, to: late }, null]);
  assert.notEqual(heading(), autumn);

  // Back to the season the reader was browsing; the dates stay in the boxes to be put right.
  await search(late, early);
  assert.equal(refusal(), translate('seasonal_error_end-before-start', 'zh'));
  assert.deepEqual([view, heading(), rows()], [{ browse: 'autumn', range: null }, autumn, inAutumn]);
  assert.deepEqual([field('from').value, field('to').value, document.activeElement], [late, early, field('to')]);

  await search(early, late);
  assert.deepEqual([view.range, refusal()], [{ from: early, to: late }, null]);
});
