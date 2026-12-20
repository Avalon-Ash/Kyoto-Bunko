import test from 'node:test';
import assert from 'node:assert/strict';
import { placeMapLabels, escapeMapLabel, mapLabelWidth, MAP_ANCHOR_Y, MAP_LANDMARK_HEIGHT, MAP_CLUSTER_HEIGHT, MAP_CLUSTER_COMPACT, type LabelItem, type LabelPlacement, type Box } from './map-labels';

test('coincident landmarks and cluster get distinct, non-overlapping boxes on mobile', () => {
  const items = ['temple','garden','cluster'].map((id,i)=>({id,x:170,y:250,width:150,height:i===2?70:44,anchorY:22}));
  const before=JSON.stringify(items), result=placeMapLabels(items,342,500);
  for(const a of items) {
    assert.equal(result[a.id].crowded,false);
    for(const b of items) if(a.id!==b.id) {
      const ax=a.x+result[a.id].dx,ay=a.y+result[a.id].dy-a.anchorY;
      const bx=b.x+result[b.id].dx,by=b.y+result[b.id].dy-b.anchorY;
      assert.ok(Math.abs(ax-bx)>=(a.width+b.width)/2 || ay+a.height<=by || by+b.height<=ay);
    }
  }
  assert.equal(JSON.stringify(items),before);
  assert.deepEqual(result,placeMapLabels(items,342,500));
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

// Approximate screen anchors read off a 540x820 "all Kyoto, hidden" map screenshot (+-10px);
// they reproduce the crowding, they are not geographic data.
const CROWDED_LANDMARKS: [string, number, number][] = [['大悲山 峰定寺',351,120],['真如堂',346,496],['崇道神社',361,424],['常照皇寺',193,186]];
const CROWDED_CLUSTERS: [string, number, number][] = [['伏見・桃山',305,668],['二条城・堀川',220,580],['向日・長岡京',182,690],['桂・洛西',170,600],['鞍馬・貴船',405,340],['山科・醍醐',389,634],['花背・久多',347,165],['祇園・清水寺',330,560],['烏丸・河原町',258,478],['東山・知恩院',337,543],['鷹峯・衣笠',182,522],['向日神社',209,706],['高雄・周山',175,415],['御所・西陣',277,494],['岡崎・平安神宮',305,504],['嵯峨野・嵐山',98,478],['大原・八瀬',505,375],['京北・周山街道',135,266],['楊谷寺 (柳谷觀音)',160,760],['東寺・九条',250,620]];
const crowdedItems = (): LabelItem[] => [
  ...CROWDED_LANDMARKS.map(([id,x,y]) => ({ id, x, y, width: mapLabelWidth(id), height: MAP_LANDMARK_HEIGHT, anchorY: MAP_ANCHOR_Y })),
  ...CROWDED_CLUSTERS.map(([id,x,y]) => ({ id, x, y, width: mapLabelWidth(id), height: MAP_CLUSTER_HEIGHT, anchorY: MAP_ANCHOR_Y, compact: MAP_CLUSTER_COMPACT })),
];
const boxOf = (item: LabelItem, p: LabelPlacement) => {
  const size = p.compact && item.compact ? item.compact : item;
  const left = item.x + p.dx - size.width / 2, top = item.y + p.dy - size.anchorY;
  return { left, top, right: left + size.width, bottom: top + size.height };
};
const apart = (a: Box, b: Box) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
/** Allowed |dx|+|dy| for a cluster seal: four seal heights (old layout reached 362), so it still reads as belonging to its anchor. */
const MAX_SEAL_SHIFT = MAP_CLUSTER_COMPACT.height * 4;

test('crowded all-Kyoto map keeps every cluster seal near its anchor without overlap', () => {
  const items = crowdedItems(), result = placeMapLabels(items, 540, 820);
  const boxes = items.map(i => boxOf(i, result[i.id]));
  boxes.forEach((a, i) => boxes.forEach((b, j) => { if (i < j) assert.ok(apart(a, b), `${items[i].id} overlaps ${items[j].id}`); }));
  for (const [id] of CROWDED_CLUSTERS) {
    const { dx, dy } = result[id];
    assert.ok(Math.abs(dx) + Math.abs(dy) <= MAX_SEAL_SHIFT, `${id} moved ${Math.abs(dx) + Math.abs(dy)}px`);
  }
});

test('reserved boxes are avoided', () => {
  const item = { id: 'a', x: 100, y: 100, width: 88, height: 44, anchorY: 22 };
  const reserved = { left: 50, top: 70, right: 150, bottom: 130 };
  const placed = placeMapLabels([item], 540, 820, [reserved]).a;
  assert.ok(apart(boxOf(item, placed), reserved));
});
