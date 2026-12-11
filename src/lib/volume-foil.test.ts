import test from 'node:test';
import assert from 'node:assert/strict';
import { makeVolumeFoil, volumeFoil } from './volume-foil.ts';

test('the fixed seed makes stable paths with distinct fields at each end', () => {
  assert.deepEqual(makeVolumeFoil(), volumeFoil);
  assert.deepEqual(makeVolumeFoil(42), makeVolumeFoil(42));
  assert.notDeepEqual(makeVolumeFoil(42), makeVolumeFoil(43));
  assert.notDeepEqual(volumeFoil.head, volumeFoil.tail);
});

test('dust and cut foil stay inside the strip and concentrate along its outer edge', () => {
  const width = 720; // Inspect at the same reference width, using the renderer's percentage anchors.
  for (const [edge, { height, clouds }] of Object.entries(volumeFoil)) {
    for (const cut of [false, true]) {
      const depths = clouds.flatMap(({ position, dust, cut: small, large }) => {
        const layer = cut ? small + large : dust;
        return layer.split('Z').filter(Boolean).map(flake => {
          const vertices = [...flake.matchAll(/(-?[\d.]+) ([\d.]+)/g)]
            .map(([, x, y]) => [Number(x) + width * position / 100, Number(y)]);
          assert.equal(vertices.length, 4);
          assert.ok(vertices.every(([x, y]) => x >= 0 && x <= width && y >= 0 && y <= height));
          const center = vertices.reduce((sum, [, y]) => sum + y, 0) / vertices.length;
          return edge === 'head' ? center : height - center;
        });
      });
      assert.ok(depths.some(depth => depth >= height / 3), 'flakes trail away from the rim');
      assert.ok(depths.filter(depth => depth < height / 3).length > depths.length / 2, 'most flakes stay near the rim');
    }
  }
});
