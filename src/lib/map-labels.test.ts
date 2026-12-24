import test from 'node:test';
import assert from 'node:assert/strict';
import { placeMapLabels, placeLandmarks, escapeMapLabel, sealHit, MAP_SEAL_HEIGHT, MAP_ANCHOR_Y, MAP_LANDMARK_HIT, MAP_LANDMARK_ICON, MAP_CLUSTER_HEIGHT, MAP_FULL_MAX_SHIFT, type LabelItem, type LabelPlacement, type Box } from './map-labels';

test('coincident seals get distinct, non-overlapping boxes within the cap', () => {
  const items = ['a', 'b'].map(id => ({ id, x: 170, y: 250, width: 60, height: MAP_CLUSTER_HEIGHT, anchorY: 22 }));
  const before = JSON.stringify(items), result = placeMapLabels(items, 342, 500);
  for (const item of items) {
    assert.equal(result[item.id].crowded, false);
    assert.ok(Math.abs(result[item.id].dx) + Math.abs(result[item.id].dy) <= MAP_FULL_MAX_SHIFT);
  }
  assert.ok(apart(boxOf(items[0], result.a), boxOf(items[1], result.b)));
  assert.equal(JSON.stringify(items), before);
});
test('a penalty moves a free seal but never makes it crowded', () => {
  const item = { id: 'a', x: 170, y: 250, width: 88, height: 44, anchorY: 22 };
  const moved = placeMapLabels([{ ...item, penalty: (box: Box) => box.top < 250 ? 1 : 0 }], 342, 500).a;
  assert.deepEqual([moved.dy > 0, moved.crowded], [true, false]);
  assert.equal(placeMapLabels([{ ...item, penalty: () => 1 }], 342, 500).a.crowded, false);
});
const mark = (id: string, x: number, y: number) => ({ id, x, y, nameWidth: 56 });
test('a name takes a free side, is dropped when none is free, and the icon stays', () => {
  assert.deepEqual(placeLandmarks([mark('a', 170, 250)], 342, 500).a, { size: 'full', side: 'right', hit: MAP_LANDMARK_HIT });
  assert.equal(placeLandmarks([mark('a', 330, 250)], 342, 500).a.side, 'left');
  const around: Box[] = [{ left: 0, top: 0, right: 342, bottom: 237 }, { left: 0, top: 263, right: 342, bottom: 500 },
    { left: 0, top: 237, right: 157, bottom: 263 }, { left: 183, top: 237, right: 342, bottom: 263 }];
  assert.deepEqual(placeLandmarks([mark('a', 170, 250)], 342, 500, around).a, { size: 'full', side: null, hit: MAP_LANDMARK_ICON });
});
test('of two colliding icons the later one is drawn small or left out', () => {
  const near = placeLandmarks([mark('first', 170, 250), mark('second', 189, 250)], 342, 500);
  assert.deepEqual([near.first.size, near.second.size], ['full', 'small']);
  assert.equal(placeLandmarks([mark('first', 170, 250), mark('second', 170, 250)], 342, 500).second.size, 'none');
});
test('edge labels stay visible, offscreen anchors stay offscreen and zoom changes rerun layout', () => {
  const item={id:'a',x:8,y:8,width:160,height:70,anchorY:22};
  const placed=placeMapLabels([item],342,500).a;
  assert.ok(item.x+placed.dx-item.width/2>=0);
  assert.ok(item.y+placed.dy-item.anchorY>=0);
  assert.deepEqual(placeMapLabels([{...item,x:-100}],342,500).a,{dx:0,dy:0,crowded:false});
  assert.notDeepEqual(placeMapLabels([{...item,x:170,y:200}],342,500).a,placed);
});
test('HTML marker text escapes markup and quotes',()=>assert.equal(escapeMapLabel('<寺 & "川">'), '&lt;寺 &amp; &quot;川&quot;&gt;'));

test('partially visible labels with offscreen anchors participate in collision avoidance', () => {
  const items = [
    { id: 'off', x: -1, y: 100, width: 160, height: 44, anchorY: 22 },
    { id: 'on', x: 8, y: 100, width: 160, height: 70, anchorY: 22 },
  ];
  const result = placeMapLabels(items, 342, 500);
  const boxes = items.map(item => ({
    x: item.x + result[item.id].dx - item.width / 2,
    y: item.y + result[item.id].dy - item.anchorY,
    w: item.width, h: item.height,
  }));
  const [a, b] = boxes;
  assert.equal(result.off.crowded, false);
  assert.equal(result.on.crowded, false);
  assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
});

const boxOf = (item: LabelItem, p: LabelPlacement): Box => {
  const left = item.x + p.dx - item.width / 2, top = item.y + p.dy - item.anchorY;
  return { left, top, right: left + item.width, bottom: top + item.height };
};
const apart = (a: Box, b: Box) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

test('reserved boxes are avoided', () => {
  const item = { id: 'a', x: 100, y: 100, width: 88, height: 44, anchorY: 22 };
  const reserved = { left: 50, top: 70, right: 150, bottom: 130 };
  const placed = placeMapLabels([item], 540, 820, [reserved]).a;
  assert.ok(apart(boxOf(item, placed), reserved));
});
test('the selected landmark is full size even where a seal or a map control already stands', () => {
  const under: Box[] = [{ left: 120, top: 230, right: 220, bottom: 270 }];
  assert.equal(placeLandmarks([mark('a', 170, 250)], 342, 500, under).a.size, 'none');
  assert.equal(placeLandmarks([{ ...mark('a', 170, 250), pinned: true }], 342, 500, under).a.size, 'full');
});
test('the touch area grows past the drawing only where nothing else is drawn', () => {
  assert.equal(placeLandmarks([mark('a', 170, 250)], 342, 500).a.hit, MAP_LANDMARK_HIT);
  // Two icons side by side: 44px boxes would reach into each other's drawing.
  const near = placeLandmarks([mark('a', 170, 250), mark('b', 170, 282)], 342, 500);
  assert.deepEqual([near.a.hit, near.b.hit], [MAP_LANDMARK_ICON, MAP_LANDMARK_ICON]);
  // A seal drawn just under the icon, clear of the drawing but inside the 44px box.
  const seal: Box = { left: 140, top: 264, right: 240, bottom: 296 };
  assert.equal(placeLandmarks([mark('a', 170, 250)], 342, 500, [seal]).a.hit, MAP_LANDMARK_ICON);
  const drawn: Box = { left: 120, top: 200, right: 220, bottom: 200 + MAP_SEAL_HEIGHT };
  assert.equal(sealHit(drawn, []), MAP_CLUSTER_HEIGHT);
  assert.equal(sealHit(drawn, [{ left: 160, top: 234, right: 184, bottom: 258 }]), MAP_SEAL_HEIGHT);
});
test('a seal the overlay column leaves no near spot for steps beside it', () => {
  const column: Box = { left: 319, top: 12, right: 363, bottom: 152 };
  const item = { id: 'a', x: 330, y: 60, width: 232, height: MAP_CLUSTER_HEIGHT, anchorY: MAP_ANCHOR_Y };
  const placed = placeMapLabels([item], 375, 551, [column]).a;
  assert.equal(placed.crowded, false);
  assert.ok(apart(boxOf(item, placed), column));
});

test('a minor landmark takes only what the others leave, their names included, unless it is the one being read', () => {
  // The station sits where the temple's name goes (right of it).
  const temple = { id: 'temple', x: 100, y: 100, nameWidth: 56 };
  const station = { id: 'station', x: 140, y: 100, nameWidth: 42, minor: true };
  const alone = placeLandmarks([temple], 400, 400);
  const both = placeLandmarks([temple, station], 400, 400);
  assert.deepEqual(both.temple.side, alone.temple.side);
  assert.equal(both.temple.side, 'right');
  assert.notEqual(both.station.size, 'full');
  assert.equal(placeLandmarks([{ ...station, pinned: true }, temple], 400, 400).station.size, 'full');
});
