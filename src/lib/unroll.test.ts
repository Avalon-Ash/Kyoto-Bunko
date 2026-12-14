import test from 'node:test';
import assert from 'node:assert/strict';
import { rectQuad, rollQuad, setUnrollOrigin, takeUnrollOrigin, unrollKeyframes } from './unroll.ts';

test('the diagonal roll becomes a thin, level band before the page opens', () => {
  const view = { left: 100, top: 0, width: 375, height: 812 };
  const head = { left: 104, top: 196, width: 367, height: 12 };
  const tail = { ...head, top: 740 };
  const halfThickness = 7;
  const origin = rollQuad([[235, 480], [365, 515]], halfThickness);
  const { clip, head: headFrames, tail: tailFrames, words } = unrollKeyframes(origin, view, head, tail);
  const points = (path: string) => [...path.matchAll(/(-?[\d.]+)px (-?[\d.]+)px/g)]
    .map(([, x, y]) => [Number(x), Number(y)]);

  assert.deepEqual(points(clip[0].clipPath), origin.map(([x, y]) => [Number((x - view.left).toFixed(1)), Number(y.toFixed(1))]));
  const [topLeft, topRight, bottomRight, bottomLeft] = points(clip[1].clipPath);
  assert.equal(topLeft[1], topRight[1]);
  assert.equal(bottomLeft[1], bottomRight[1]);
  assert.equal(bottomLeft[1] - topLeft[1], 2 * halfThickness);
  assert.ok(clip[1].offset > .2, 'the 20% frame is still in the thin-band phase');
  const bandMiddle = (topLeft[1] + bottomLeft[1]) / 2, rollMiddle = (480 + 515) / 2, viewMiddle = view.top + view.height / 2;
  assert.ok(bandMiddle < rollMiddle && bandMiddle > viewMiddle, 'the band is lifted from the roll toward the middle of the view');
  assert.deepEqual(points(clip[2].clipPath), [[0, 0], [view.width, 0], [view.width, view.height], [0, view.height]]);
  for (const roller of [headFrames, tailFrames]) {
    assert.deepEqual(roller.map(frame => frame.offset), clip.map(frame => frame.offset));
    assert.deepEqual(roller.map(frame => frame.easing), clip.map(frame => frame.easing));
    assert.match(roller[1].transform, /rotate\(0deg\)/);
    assert.equal(roller.at(-1)?.transform, 'none');
  }
  assert.ok(words[1].offset >= .5);
});

test('the latest opener hands its origin off once', () => {
  const tag = { quad: rectQuad({ left: 14, top: 200, right: 98, bottom: 244 }), source: 'tag' } as const;
  setUnrollOrigin(tag);
  assert.equal(takeUnrollOrigin(), tag);
  assert.equal(takeUnrollOrigin(), null);
  setUnrollOrigin(tag);
  setUnrollOrigin(null);
  assert.equal(takeUnrollOrigin(), null);
});
