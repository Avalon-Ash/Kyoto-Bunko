import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutMarkers, type LayoutMark } from './map-layout';
import { mapSealWidth } from './map-labels';

const WIDTH = 375, HEIGHT = 550;
/** A crowded phone view, from a fixed pseudo-random sequence: seals to merge and temples that collide. */
function scene(seed: number) {
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const at = () => ({ x: 40 + next() * 280, y: 80 + next() * 380 });
  const clusters = Array.from({ length: 5 }, (_, i) => ({ key: `A${i}`, label: '烏丸・河原町', count: 3 + i, ...at() }));
  const marks = (prefix: string, count: number, fill: boolean): LayoutMark[] =>
    Array.from({ length: count }, (_, i) => ({ id: `${prefix}${i}`, nameWidth: 56, fill, ...at() }));
  return { clusters, main: marks('temple', 14, false), fill: marks('station', 30, true) };
}
const run = (clusters: ReturnType<typeof scene>['clusters'], marks: LayoutMark[]) => layoutMarkers({
  clusters, marks, width: WIDTH, height: HEIGHT, reserved: [{ left: 331, top: 12, right: 375, bottom: 150 }],
  sealWidth: g => mapSealWidth(g.label, String(g.count)), sealPenalty: () => 0, mergedLabel: m => m[0].label, selected: null,
});

test('adding the fill layer changes nothing in the main layer or the seals', () => {
  let filled = 0;
  for (let seed = 1; seed <= 50; seed++) {
    const { clusters, main, fill } = scene(seed);
    const without = run(clusters, main), with_ = run(clusters, [...main, ...fill]);
    assert.deepEqual([with_.groups, with_.placements, with_.sealHits], [without.groups, without.placements, without.sealHits], `seals, seed ${seed}`);
    for (const { id } of main) assert.deepEqual(with_.places[id], without.places[id], `${id}, seed ${seed}`);
    filled += fill.filter(mark => with_.places[mark.id].size !== 'none').length;
  }
  assert.ok(filled > 0, 'the fill layer drew nothing, so the check above proves nothing');
});
