import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { act, createElement, useState } from 'react';
import { createServer } from 'vite';

// Input methods: nothing is searched until the word is composed. Enter only puts the keyboard away.
test('the place search waits for the composition to end', async t => {
  const dom = new JSDOM('<div id="root"></div>');
  const { window } = dom;
  t.after(() => window.close());
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const vite = await createServer({
    configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  t.after(() => vite.close());
  const { createRoot } = await import('react-dom/client');
  const { PlaceSearch } = await vite.ssrLoadModule('/src/components/PlaceSearch.tsx');

  let searched = '';
  const Page = () => {
    const [query, setQuery] = useState('');
    searched = query;
    const engine = { lang: 'zh', t: key => key, query, setQuery, tagCounts: {} };
    return createElement(PlaceSearch, { engine }, createElement('nav', { id: 'index' }));
  };
  const root = createRoot(document.getElementById('root'));
  t.after(() => act(() => root.unmount()));
  await act(() => root.render(createElement(Page)));

  // The box is not focused here, so the wards are not loaded.
  const input = document.querySelector('input');
  const press = async selector => {
    const down = new window.MouseEvent('mousedown', { bubbles: true, cancelable: true });
    await act(() => { document.querySelector(selector).dispatchEvent(down); });
    return down.defaultPrevented;
  };
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  const fire = event => act(() => { input.dispatchEvent(event); });
  const compose = type => fire(new window.CompositionEvent(type, { bubbles: true }));
  const type = async (value, isComposing = false) => { setValue.call(input, value); await fire(new window.InputEvent('input', { bubbles: true, isComposing })); };

  // Chrome and Safari send the last input before compositionend, Firefox after it.
  for (const inputLast of [false, true]) {
    await type('');
    await compose('compositionstart');
    await type('ㄑㄧㄥ', true);
    assert.deepEqual([searched, input.value, !!document.querySelector('#index')], ['', 'ㄑㄧㄥ', true]);
    assert.equal(await press('#index'), true);
    if (inputLast) { setValue.call(input, '清'); await compose('compositionend'); await type('清'); }
    else { await type('清', true); await compose('compositionend'); }
    assert.deepEqual([searched, input.value, !!document.querySelector('#index')], ['清', '清', false]);
  }

  // A tap on a result or an index entry must not end the composition first (the list would change under the finger).
  assert.equal(await press('.search-results'), false);
  await compose('compositionstart');
  await type('清てら', true);
  assert.equal(await press('.search-results'), true);

  // The clear cross empties the box without any compositionend: the search must not stay stuck.
  setValue.call(input, '');
  await fire(new window.Event('input', { bubbles: true }));
  assert.deepEqual([searched, input.value], ['', '']);
  await type('cafe');
  assert.deepEqual([searched, input.value], ['cafe', 'cafe']);
  await type('清');

  // Enter puts the phone's keyboard away, except while it is choosing a composed word.
  const enter = isComposing => fire(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing }));
  let blurred = 0;
  input.blur = () => { blurred++; };
  await enter(true);
  assert.equal(blurred, 0);
  await enter(false);
  assert.deepEqual([blurred, searched], [1, '清']);
});
