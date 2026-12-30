// The PNG reader the page and the scripts share (src/studies/toji/plate/png.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {pngParts, readPng, unfilter} from '../src/studies/toji/plate/png.js';
import {writePng} from './lib/write-png.mjs';

test('every number comes back as it was written, whichever filter its row went through', async () => {
  for (const channels of /** @type {const} */ ([1, 3, 4])) {
    const width = 23, height = 15, data = Uint8Array.from({length: width * height * channels}, (_, i) => i * i * 31 + (i >> 3) * 7);
    const file = writePng(width, height, channels, data), {packed, ...shape} = pngParts(file);
    assert.deepEqual(shape, {width, height, channels});
    assert.deepEqual(unfilter(inflateSync(packed), shape), data);
    assert.deepEqual(await readPng(Uint8Array.from(file).buffer), {...shape, data}, 'as the page reads it');
  }
});

test('the maps of the room\'s planes name no plane that is not in the table, and have the paper and the desk', async () => {
  const room = name => readFileSync(new URL(`../src/studies/toji/plate/room/${name}`, import.meta.url)), {planes} = JSON.parse(room('bare.json').toString());
  for (const shape of ['wide', 'tall']) {
    const {data} = await readPng(Uint8Array.from(room(`bare.plane.${shape}.png`)).buffer), seen = new Set(data);
    assert.ok(Math.max(...seen) < planes.length, shape);
    for (const id of [0, planes.findIndex(([, y]) => y === 1)]) assert.ok(seen.has(id), `${shape}: ${id}`);
  }
});
