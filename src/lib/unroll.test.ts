import test from 'node:test';
import assert from 'node:assert/strict';
import { rectQuad, rollQuad, setUnrollOrigin, takeUnrollOrigin, unrollKeyframes } from './unroll.ts';

const points = (path: string) => [...path.matchAll(/(-?[\d.]+)px (-?[\d.]+)px/g)].map(([, x, y]) => [Number(x), Number(y)]);

test('what was opened rises to the top of the view, widens there, and the paper comes down its whole width', () => {
  const view = { left: 100, top: 0, width: 375, height: 812 };
  const head = { left: 104, top: 196, width: 367, height: 12 };
  const tail = { ...head, top: 740 };
  const halfThickness = 7;
  const origin = rollQuad([[235, 480], [365, 515]], halfThickness);
  const all = unrollKeyframes({ quad: origin }, view, head, tail);
  for (const [still, first] of [all.clip, all.head, all.tail, all.words]) assert.deepEqual({ ...first, offset: 0 }, still, 'nothing moves during the first paint');
  const [clip, headFrames, tailFrames] = [all.clip, all.head, all.tail].map(frames => frames.slice(1)) as [typeof all.clip, typeof all.head, typeof all.tail], { words } = all;

  assert.deepEqual(points(clip[0].clipPath), origin.map(([x, y]) => [Number((x - view.left).toFixed(1)), Number(y.toFixed(1))]));
  const band = 2 * halfThickness + tail.height / 2, [level, wide, down, open] = clip.slice(1).map(frame => points(frame.clipPath));
  assert.deepEqual([level[0][1], level[1][1], level[2][1], level[3][1]], [0, 0, band, band], 'level along the top edge');
  assert.ok(level[0][0] > 0 && level[0][0] + level[1][0] === view.width, 'in the middle, not yet as wide as the view');
  assert.deepEqual(wide, [[0, 0], [view.width, 0], [view.width, band], [0, band]]);
  assert.equal(down[2][1], tail.top + tail.height, 'nothing shows under the roller on its way down');
  assert.deepEqual(open, [[0, 0], [view.width, 0], [view.width, view.height], [0, view.height]]);
  for (const roller of [headFrames, tailFrames]) {
    assert.deepEqual(roller.map(frame => frame.offset), clip.map(frame => frame.offset));
    assert.deepEqual(roller.map(frame => frame.easing), clip.map(frame => frame.easing));
    assert.match(roller[1].transform, /rotate\(0deg\)/);
    // A layer that grows past its own size is painted at an odd scale, with pipelines the warm-up has not built.
    for (const { transform } of roller) assert.ok(Number(/scaleX\(([\d.]+)\)/.exec(transform)?.[1] ?? 1) <= 1, transform);
    assert.equal(roller.at(-1)?.transform, 'none');
  }
  // No word is seen before the paper has its whole width, so none is cut at the sides.
  assert.ok(words.filter(frame => frame.opacity === 0).at(-1)!.offset <= clip[2].offset);
  assert.ok(words.find(frame => frame.opacity === 1)!.offset > clip[2].offset);
});

test('the roll from the box keeps its shape on its way up, hides the paper, and gives way to the tail roller in the same place', () => {
  const view = { left: 100, top: 0, width: 1440, height: 900 };
  const head = { left: 104, top: 0, width: 1432, height: 6 }, tail = { ...head, top: 834, height: 12 };
  const quad = rollQuad([[700, 480], [960, 550]], 17);
  const picture = { style: { width: '290px', height: '38px' } } as HTMLCanvasElement;
  const all = unrollKeyframes({ quad, picture }, view, head, tail), clip = all.clip.slice(1), roll = all.roll.slice(1), tailFrames = all.tail.slice(1);
  const numbers = (frame: Keyframe) => [...String(frame.transform).matchAll(/-?[\d.]+/g)].map(Number);

  const [x, y, angle, sx, sy] = numbers(roll[0]);
  assert.ok(Math.abs(x + 145 + view.left - 830) < .1 && Math.abs(y + 19 - 515) < .1, 'it starts centred on the roll in the box');
  assert.ok(Math.abs(angle - Math.atan2(70, 260) * 180 / Math.PI) < .01);
  assert.deepEqual([sx, sy], [1, 1]);
  const gone = roll.find(frame => frame.transform && frame.opacity === 0)!, level = numbers(gone);
  assert.equal(gone.offset, clip[1].offset, 'gone once it lies level');
  assert.equal(level[2], 0);
  assert.equal(level[3], level[4], 'it grows evenly');
  assert.ok(level[3] > 1 && level[3] <= 1.6, 'a wide view does not blow the roll up');
  const wound = points(clip[0].clipPath);
  assert.deepEqual([wound[0], wound[1]], [wound[3], wound[2]], 'no paper shows in the box');
  const [dx, dy] = numbers(tailFrames[1]);
  assert.ok(Math.abs(tail.left + tail.width / 2 + dx - (level[0] + 145 + view.left)) < .1 && Math.abs(tail.top + tail.height / 2 + dy - (level[1] + 19)) < .1);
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
