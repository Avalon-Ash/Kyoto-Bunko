// The loading page (docs/adr/0061): what it waits for, and that whatever does not come cannot hold it up for good. The page is index.html itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');

/** A visit: a fresh opening.ts on index.html, with a clock the test turns. */
async function visit(t) {
  const {window} = new JSDOM(html, {url: 'http://localhost/'}), {document} = window;
  Object.defineProperty(document, 'fonts', {value: {ready: Promise.resolve()}});
  window.HTMLElement.prototype.animate = () => ({finished: Promise.resolve()});
  t.mock.timers.enable({apis: ['setTimeout']});
  const globals = {window, document, matchMedia: () => ({matches: false}), requestAnimationFrame: callback => queueMicrotask(callback), performance: {now: () => 0}};
  const own = Object.keys(globals).map(key => /** @type {const} */ ([key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, {configurable: true, writable: true, value});
  // Nothing watched, so without the site's config, whose list a null does not take away: the watcher clears timers of its own, and the clock here is the test's.
  const server = await createServer({configFile: false, server: {middlewareMode: true, hmr: false, watch: null}, appType: 'custom', logLevel: 'silent'});
  t.after(async () => { await server.close(); window.close(); for (const [key, was] of own) if (was) Object.defineProperty(globalThis, key, was); else Reflect.deleteProperty(globalThis, key); });
  const opening = /** @type {typeof import('../src/lib/opening')} */ (await server.ssrLoadModule('/src/lib/opening.ts'));
  const {UI_DICT} = /** @type {typeof import('../src/data/i18n')} */ (await server.ssrLoadModule('/src/data/i18n.ts'));
  const turn = () => new Promise(resolve => setImmediate(resolve));
  return {
    ...opening, UI_DICT, document,
    isOpen: async () => { await turn(); return !document.getElementById('opening') && !document.getElementById('root').hasAttribute('inert'); },
    come: () => document.querySelector('[role=progressbar]').getAttribute('aria-valuenow'),
    sheet: () => document.querySelector('link[media=print]'),
    after: ms => t.mock.timers.tick(ms),
  };
}

test('the page opens once every part of the first view has come, in any order, and the line says how many have', async t => {
  const page = await visit(t);
  page.arrived('room'); // before the page has said what it waits for
  page.openWith(['words', 'room', 'engine', 'box']);
  assert.equal(page.come(), '40'); assert.equal(await page.isOpen(), false);
  page.arrived('engine'); page.arrived('engine'); page.arrived('words');
  assert.equal(page.come(), '80'); assert.equal(await page.isOpen(), false);
  page.arrived('box');
  assert.equal(await page.isOpen(), true);
  await page.opened;
});

test('the title is the site\'s, as its four characters of type were cut for it', async t => {
  const {document, UI_DICT} = await visit(t);
  for (const lang of /** @type {const} */ (['zh', 'ja'])) assert.equal(document.querySelector('#opening b').textContent, UI_DICT.app_title[lang].replace(' ', ''));
});

test('a screen reader hears that it is loading and that it is done, unless it was done at once', async t => {
  for (const [slow, said] of /** @type {const} */ ([[true, '載入完成・読み込みました'], [false, '']])) {
    const page = await visit(t), status = page.document.getElementById('opening-said');
    if (slow) status.textContent = status.dataset.loading; // index.html's own script, left out here
    page.openWith(['words']); page.arrived('words');
    assert.equal(await page.isOpen(), true); assert.equal(status.textContent, said);
    t.mock.timers.reset();
  }
});

test('a part that never comes holds the page up for twenty seconds, no longer', async t => {
  const page = await visit(t);
  page.openWith(['words', 'box']); page.arrived('words');
  page.after(19_999); assert.equal(await page.isOpen(), false);
  page.after(1); assert.equal(await page.isOpen(), true);
});

for (const [name, event] of [['comes', 'load'], ['cannot be had', 'error']]) test(`the words wait for the type's own style sheet, until it ${name}`, async t => {
  const page = await visit(t);
  assert.ok(page.sheet(), 'the sheet does not hold up the first paint');
  page.openWith(['words']); void page.typeArrived();
  assert.equal(await page.isOpen(), false);
  page.sheet().dispatchEvent(new page.document.defaultView.Event(event));
  assert.equal(await page.isOpen(), true);
});
