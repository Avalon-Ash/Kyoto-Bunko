import test from 'node:test';
import assert from 'node:assert/strict';
import { rectQuad, rollQuad, setUnrollOrigin, takeUnrollOrigin, unrollKeyframes } from './unroll.ts';

test('the diagonal roll becomes a thin, level band before the page opens', () => {
  const view = { left: 100, top: 0, width: 375, height: 812 };
  const head = { left: 104, top: 196, width: 367, height: 12 };
  const tail = { ...head, top: 740 };
  const halfThickness = 7;
  const origin = rollQuad([[235, 480], [365, 515]], halfThickness);
  const { clip, head: headFrames, tail: tailFrames, words } = unrollKeyframes({ quad: origin }, view, head, tail);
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

test('the roll from the box keeps its shape while it levels, hides the paper, and ends on the tail roller', () => {
  const view = { left: 100, top: 0, width: 1440, height: 900 };
  const head = { left: 104, top: 0, width: 1432, height: 6 }, tail = { ...head, top: 834, height: 12 };
  const quad = rollQuad([[700, 480], [960, 550]], 17);
  const picture = { style: { width: '290px', height: '38px' } } as HTMLCanvasElement;
  const { clip, roll } = unrollKeyframes({ quad, picture }, view, head, tail);
  const numbers = (frame: Keyframe) => [...String(frame.transform).matchAll(/-?[\d.]+/g)].map(Number);

  const [x, y, angle, sx, sy] = numbers(roll[0]);
  assert.ok(Math.abs(x + 145 + view.left - 830) < .1 && Math.abs(y + 19 - 515) < .1, 'it starts centred on the roll in the box');
  assert.ok(Math.abs(angle - Math.atan2(70, 260) * 180 / Math.PI) < .01);
  assert.deepEqual([sx, sy], [1, 1]);
  const level = numbers(roll[1]);
  assert.equal(level[2], 0);
  assert.equal(level[3], level[4], 'it grows evenly');
  assert.ok(level[3] > 1 && level[3] <= 1.6, 'a wide view does not blow the roll up');
  for (const frame of clip.slice(0, 2)) {
    const points = frame.clipPath.match(/[\d.-]+px [\d.-]+px/g);
    assert.equal(points?.[0], points?.[3], 'the paper stays wound up until the roll is level');
    assert.equal(points?.[1], points?.[2]);
  }
  const end = numbers(roll.at(-1)!);
  assert.ok(Math.abs(end[1] + 19 - (tail.top + tail.height / 2)) < .1, 'it goes where the tail roller rests');
  assert.equal(roll.at(-1)?.opacity, 0);
});

test('the latest opener hands its origin off once', () => {
  const tag = { quad: rectQuad({ left: 14, top: 200, right: 98, bottom: 244 }) };
  setUnrollOrigin(tag);
  assert.equal(takeUnrollOrigin(), tag);
  assert.equal(takeUnrollOrigin(), null);
  setUnrollOrigin(tag);
  setUnrollOrigin(null);
  assert.equal(takeUnrollOrigin(), null);
});
