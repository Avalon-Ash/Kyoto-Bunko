// The traced pictures of the room (scripts/bake-room.py): they have the pixels of the boxes the page lays them over, or they show
// stretched; and they were traced from the site's numbers as they are now (manifest.json beside them), every picture of a season.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readdirSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {ROOM_REF} from '../src/studies/toji/plate/static-layout.js';
import {SKY_SLOTS} from '../src/studies/toji/plate/room-sky.js';

const DIR = new URL('../src/studies/toji/plate/room/', import.meta.url);
const allFiles = readdirSync(DIR);
const files = allFiles.filter(f => f.endsWith('.avif') && !f.startsWith('bare.') && f !== 'flame.avif');
const bareFiles = allFiles.filter(f => f.startsWith('bare.'));
const manifest = JSON.parse(readFileSync(new URL('manifest.json', DIR), 'utf8'));

/** An AVIF's width and height, from its `ispe` box: the type, 4 bytes of version and flags, then two big-endian numbers. */
function size(file) {
  const bytes = readFileSync(new URL(file, DIR)), at = bytes.indexOf('ispe');
  assert.ok(at > 0, `${file}: no ispe box`);
  return [bytes.readUInt32BE(at + 8), bytes.readUInt32BE(at + 12)];
}

/** A PNG's width, height, bit depth and colour type, from its IHDR chunk. */
function pngInfo(file) {
  const bytes = readFileSync(new URL(file, DIR));
  assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a', `${file}: not a PNG`);
  assert.equal(bytes.toString('ascii', 12, 16), 'IHDR', `${file}: missing IHDR`);
  return {size: [bytes.readUInt32BE(16), bytes.readUInt32BE(20)], bitDepth: bytes[24], colorType: bytes[25]};
}

const roomDigest = () => JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('./room-places.mjs', import.meta.url))], {encoding: 'utf8'})).digest;

test('every picture of the room has its box\'s pixels; the moon\'s is the same shape, smaller', () => {
  assert.ok(files.length, 'no pictures: bake them with scripts/bake-room.py');
  for (const file of files) {
    const [, light, , shape] = file.split('.'), {w, h, texel} = ROOM_REF[shape], full = [w, h].map(v => Math.round(v * texel)), got = size(file);
    if (light !== 'moon') assert.deepEqual(got, full, `${file}: ROOM_REF moved, bake again`);
    else assert.ok(got[0] < full[0] && Math.abs(got[1] - got[0] * full[1] / full[0]) <= 1, `${file}: ${got} is not ${full} scaled down, bake again`);
  }
});

test('every season has all its pictures, traced from the site as it is now', () => {
  const digest = roomDigest();
  const shots = [...SKY_SLOTS.day.map(slot => ['day', slot]), ...SKY_SLOTS.night.flatMap(slot => [['night', slot], ['moon', slot]])];
  const all = season => shots.flatMap(([light, slot]) => ['wide', 'tall'].map(shape => `${season}.${light}.${slot}.${shape}.avif`)).sort();
  assert.ok(Object.keys(manifest).length, 'manifest.json names no season');
  assert.deepEqual([...files].sort(), Object.keys(manifest).flatMap(all).sort(), 'a season lacks a picture, or a picture is in no season');
  for (const [season, pictures] of Object.entries(manifest)) {
    assert.deepEqual(Object.keys(pictures).sort(), all(season), `${season}: manifest.json lacks a picture`);
    for (const [file, from] of Object.entries(pictures)) assert.equal(from, digest, `${file}: the site's numbers have changed since it was traced, bake again (scripts/bake-room.py ${season})`);
  }
});

test('the flame has a picture for every place its light is at, all of one size in the one file', () => {
  const {pictures, columns, rows, sway, still} = JSON.parse(readFileSync(new URL('flame.json', DIR), 'utf8')), [w, h] = size('flame.avif');
  assert.ok(pictures <= columns * rows && pictures > columns * (rows - 1), `${pictures} pictures in ${columns}x${rows}`);
  assert.deepEqual([w % columns, h % rows], [0, 0], `flame.avif: ${w}x${h} is not ${columns}x${rows} pictures, bake again (scripts/bake-flame.py)`);
  assert.equal(sway.length, pictures); assert.ok(still < pictures);
});

test('bare room data, when present, has full-size albedo and lossless plane maps matching the site', () => {
  if (!bareFiles.length) return;
  const shapes = ['wide', 'tall'];
  const expected = ['bare.json', ...shapes.flatMap(s => [`bare.albedo.${s}.avif`, `bare.plane.${s}.png`, `bare.relief.${s}.avif`])].sort();
  assert.deepEqual([...bareFiles].sort(), expected, 'bare room data is incomplete or has unexpected files');
  for (const shape of shapes) {
    const {w, h, texel} = ROOM_REF[shape], full = [w, h].map(v => Math.round(v * texel));
    assert.deepEqual(size(`bare.albedo.${shape}.avif`), full, `bare.albedo.${shape}.avif: ROOM_REF moved, bake again (--bare)`);
    assert.deepEqual(size(`bare.relief.${shape}.avif`), full.map(v => Math.ceil(v / 2)), `bare.relief.${shape}.avif: a texel is two pixels (RELIEF_SHRINK), bake again (--bare)`);
    const plane = pngInfo(`bare.plane.${shape}.png`);
    assert.deepEqual(plane.size, full, `bare.plane.${shape}.png: ROOM_REF moved, bake again (--bare)`);
    assert.equal(plane.bitDepth, 8, `bare.plane.${shape}.png: expected 8-bit`);
    assert.equal(plane.colorType, 0, `bare.plane.${shape}.png: expected grayscale (lossless index)`);
  }
  const meta = JSON.parse(readFileSync(new URL('bare.json', DIR), 'utf8'));
  assert.equal(meta.site, roomDigest(), 'bare.json: the site\'s numbers have changed since it was baked, run scripts/bake-room.py --bare');
  assert.equal(meta.encoding, 'srgb', 'bare.json: expected srgb albedo encoding');
  assert.ok(Array.isArray(meta.planes) && meta.planes.length >= 2 && meta.planes.length <= 256, 'bare.json: invalid planes table');
  assert.deepEqual(meta.planes[0], [0, 0, 0, 0], 'bare.json: index 0 must be empty');
  for (let i = 1; i < meta.planes.length; i++) {
    const p = meta.planes[i];
    assert.ok(Array.isArray(p) && p.length === 4 && p.every(Number.isFinite), `bare.json: plane ${i} is not 4 numbers`);
    assert.ok(Math.abs(Math.hypot(p[0], p[1], p[2]) - 1) < 1e-3, `bare.json: plane ${i} normal is not unit length`);
  }
  assert.deepEqual(meta.finishes[0], {}, 'bare.json: finish 0 is the matte one');
  assert.equal(meta.finish.length, meta.planes.length, 'bare.json: every plane needs its finish');
  assert.ok(meta.finish.every(f => meta.finishes[f]), 'bare.json: a finish the table does not have');
  assert.ok('share' in meta.finishes[meta.finish[meta.planes.findIndex(([, y]) => y === 1)]], 'bare.json: the desk has lost its film');
  assert.ok([meta.shoji.z, meta.shoji.right, meta.shoji.foot, ...meta.shoji.color].every(Number.isFinite), 'bare.json: the shoji the desk mirrors is missing');
});
