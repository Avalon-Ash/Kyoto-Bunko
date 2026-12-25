// The traced pictures of the room (scripts/bake-room.py) must have the pixels of the boxes the page lays them over, or they show stretched.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {ROOM_REF} from '../src/studies/toji/plate/static-layout.js';

const DIR = new URL('../src/studies/toji/plate/room/', import.meta.url);

/** An AVIF's width and height, from its `ispe` box: the type, 4 bytes of version and flags, then two big-endian numbers. */
function size(file) {
  const bytes = readFileSync(new URL(file, DIR)), at = bytes.indexOf('ispe');
  assert.ok(at > 0, `${file}: no ispe box`);
  return [bytes.readUInt32BE(at + 8), bytes.readUInt32BE(at + 12)];
}

test('every picture of the room has its box\'s pixels; the moon\'s is the same shape, smaller', () => {
  const files = readdirSync(DIR).filter(f => f.endsWith('.avif'));
  assert.ok(files.length, 'no pictures: bake them with scripts/bake-room.py');
  for (const file of files) {
    const [, light, shape] = file.split('.'), {w, h, texel} = ROOM_REF[shape], full = [w, h].map(v => Math.round(v * texel)), got = size(file);
    if (light !== 'moon') assert.deepEqual(got, full, `${file}: ROOM_REF moved, bake again`);
    else assert.ok(got[0] < full[0] && Math.abs(got[1] - got[0] * full[1] / full[0]) <= 1, `${file}: ${got} is not ${full} scaled down, bake again`);
  }
});
