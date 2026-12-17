import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {CUES, cueDelay} from '../src/studies/toji/sound.js';

const dir = new URL('../src/studies/toji/sfx/', import.meta.url);
const ids = [...new Set(Object.values(CUES).map(cue => cue.id))].sort();

test('sound: every cue has its file and ledger row, and the folder holds nothing unused', () => {
  const files = readdirSync(dir).filter(name => name.endsWith('.ogg')).sort();
  assert.deepEqual(files, ids.map(id => `${id}.ogg`));
  const ledger = readFileSync(new URL('README.md', dir), 'utf8');
  for (const id of ids) assert.match(ledger, new RegExp(`^\\| ${id} \\| 1\\.0\\.0 \\| [0-9a-f]{64} \\| ${id}\\.ogg \\|`, 'm'));
});

test('sound: each sync point lands at its moment or at most 0.05 s late (sfx-kit "Place")', () => {
  for (const cue of Object.values(CUES)) {
    const late = cueDelay(cue) + cue.sync - cue.meetMs / 1000;
    assert.ok(late >= 0 && late <= .05, `${cue.id} lands ${late.toFixed(3)} s late`);
  }
});
