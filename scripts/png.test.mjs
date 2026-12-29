// The PNG reader the page and the scripts share (src/studies/toji/plate/png.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {crc32, deflateSync, inflateSync} from 'node:zlib';
import {pngParts, readPng, unfilter} from '../src/studies/toji/plate/png.js';

const chunk = (type, body) => {
  const said = Buffer.concat([Buffer.from(type, 'latin1'), body]), out = Buffer.alloc(said.length + 8);
  out.writeUInt32BE(body.length, 0); said.copy(out, 4); out.writeUInt32BE(crc32(said), said.length + 4);
  return out;
};
/** A PNG whose rows go through the five filters in turn, written after the PNG specification (9.2) and not after the reader; its data in two chunks. */
function write(width, height, channels, data) {
  const stride = width * channels, rows = [], at = (x, y) => x < 0 || y < 0 ? 0 : data[y * stride + x];
  for (let y = 0; y < height; y++) {
    const filter = y % 5; rows.push(filter);
    for (let x = 0; x < stride; x++) {
      const a = at(x - channels, y), b = at(x, y - 1), c = x < channels ? 0 : at(x - channels, y - 1), p = a + b - c;
      const paeth = [a, b, c].reduce((best, v) => Math.abs(p - v) < Math.abs(p - best) ? v : best);
      rows.push(data[y * stride + x] - [0, a, b, Math.floor((a + b) / 2), paeth][filter] & 255);
    }
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = {1: 0, 3: 2, 4: 6}[channels];
  const packed = deflateSync(Buffer.from(rows)), half = packed.length >> 1;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', packed.subarray(0, half)), chunk('IDAT', packed.subarray(half)), chunk('IEND', Buffer.alloc(0))]);
}

test('every number comes back as it was written, whichever filter its row went through', async () => {
  for (const channels of [1, 3, 4]) {
    const width = 23, height = 15, data = Uint8Array.from({length: width * height * channels}, (_, i) => i * i * 31 + (i >> 3) * 7);
    const file = write(width, height, channels, data), {packed, ...shape} = pngParts(file);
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
