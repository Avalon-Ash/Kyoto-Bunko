import assert from 'node:assert/strict';
import test from 'node:test';
import { readAddress, writeAddress, type Address } from './page-address';

const home: Address = { ward: null, volume: null, lang: 'zh' };

test('an address reads back as it was written', () => {
  const cases: Address[] = [
    home,
    { ward: 'W_KITA', volume: null, lang: 'ja' },
    { ward: 'W_SAKYO', volume: { kind: 'ward', id: 'W_SAKYO' }, lang: 'zh' },
    { ward: 'W_KITA', volume: { kind: 'tag', id: '喫茶' }, lang: 'zh' },
    { ward: null, volume: { kind: 'saved' }, lang: 'zh' },
  ];
  for (const address of cases) assert.deepEqual(readAddress(writeAddress('', address)), address);
});

test('unknown and malformed values are the home page', () => {
  for (const search of ['', '?volume=W_NOWHERE', '?tag=constructor', '?tag=', '?ward=%E0%A4%A', '?lang=fr', '?volume=__proto__']) {
    assert.deepEqual(readAddress(search), home, search);
  }
});

test('other parameters stay and stale address keys go', () => {
  const written = writeAddress('?season=spring&age=40&volume=W_KITA&tag=x&lang=ja', home);
  assert.equal(written, '?season=spring&age=40');
});
