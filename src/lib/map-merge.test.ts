import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCrowdedClusters, type MergeItem, type MergedGroup } from './map-merge';
import { placeMapLabels, mapLabelWidth, MAP_ANCHOR_Y, MAP_LANDMARK_HEIGHT, MAP_CLUSTER_HEIGHT, MAP_FULL_MAX_SHIFT, type Box, type LabelItem } from './map-labels';

// Approximate screen anchors read off a 540x820 "all Kyoto, hidden" map screenshot (+-10px);
// they reproduce the crowding, they are not geographic data.
const LANDMARKS: [string, number, number][] = [['大悲山 峰定寺',351,120],['真如堂',346,496],['崇道神社',361,424],['常照皇寺',193,186]];
const CLUSTERS: [string, number, number][] = [['伏見・桃山',305,668],['二条城・堀川',220,580],['向日・長岡京',182,690],['桂・洛西',170,600],['鞍馬・貴船',405,340],['山科・醍醐',389,634],['花背・久多',347,165],['祇園・清水寺',330,560],['烏丸・河原町',258,478],['東山・知恩院',337,543],['鷹峯・衣笠',182,522],['向日神社',209,706],['高雄・周山',175,415],['御所・西陣',277,494],['岡崎・平安神宮',305,504],['嵯峨野・嵐山',98,478],['大原・八瀬',505,375],['京北・周山街道',135,266],['楊谷寺 (柳谷觀音)',160,760],['東寺・九条',250,620]];
const counts = (i: number) => 1 + (i % 4);
const mergedLabel = (m: MergeItem[]) => `${m[0].label}等 ${m.length} 組`;
const SIZES = { 'desktop 540x820': { w: 540, h: 820, k: 1 }, 'phone 375x540': { w: 375, h: 540, k: 375 / 540 } };

// Clusters are laid out first (most spots first): landmarks are decoration and yield to them.
const layoutOf = (items: MergeItem[], landmarks: [string, number, number][], k: number, w: number, h: number) => {
  const marksOf = (gs: MergedGroup[]): LabelItem[] => [
    ...gs.map(g => ({ id: g.key, x: g.x, y: g.y, width: mapLabelWidth(g.label), height: MAP_CLUSTER_HEIGHT, anchorY: MAP_ANCHOR_Y })),
    ...landmarks.map(([id, x, y]) => ({ id, x: x * k, y: y * k, width: mapLabelWidth(id), height: MAP_LANDMARK_HEIGHT, anchorY: MAP_ANCHOR_Y })),
  ];
  const groups = mergeCrowdedClusters(items, mergedLabel, gs => placeMapLabels(marksOf(gs), w, h));
  const marks = marksOf(groups);
  return { items, groups, marks, placed: placeMapLabels(marks, w, h) };
};
const layout = (w: number, h: number, k: number) =>
  layoutOf(CLUSTERS.map(([label, x, y], i) => ({ key: label, label, x: x * k, y: y * k, count: counts(i) })), LANDMARKS, k, w, h);
const boxOf = (m: LabelItem, p: { dx: number; dy: number }): Box => {
  const left = m.x + p.dx - m.width / 2, top = m.y + p.dy - m.anchorY;
  return { left, top, right: left + m.width, bottom: top + m.height };
};
const apart = (a: Box, b: Box) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

for (const [name, { w, h, k }] of Object.entries(SIZES)) {
  test(`merged layout, ${name}: no overlap, near anchors, nothing lost`, () => {
    const { items, groups, marks, placed } = layout(w, h, k);
    // A landmark with no free spot is not drawn (ClusterMap); a cluster is always drawn and must have found one.
    for (const g of groups) assert.equal(placed[g.key].crowded, false, `${g.key} is crowded`);
    const drawn = marks.filter(m => !placed[m.id].crowded), boxes = drawn.map(m => boxOf(m, placed[m.id]));
    boxes.forEach((a, i) => boxes.forEach((b, j) => { if (i < j) assert.ok(apart(a, b), `${drawn[i].id} overlaps ${drawn[j].id}`); }));
    for (const g of groups) {
      const { dx, dy } = placed[g.key];
      assert.ok(Math.abs(dx) + Math.abs(dy) <= MAP_FULL_MAX_SHIFT, `${g.key} moved ${Math.abs(dx) + Math.abs(dy)}px`);
    }
    assert.equal(groups.reduce((n, g) => n + g.count, 0), items.reduce((n, i) => n + i.count, 0));
    assert.deepEqual(groups.flatMap(g => g.keys).sort(), items.map(i => i.key).sort());
    console.log(name, 'markers', groups.length,  'max shift', Math.max(...groups.map(g => Math.abs(placed[g.key].dx) + Math.abs(placed[g.key].dy))));
  });
}

test('distant clusters stay separate; zooming in x4 splits everything', () => {
  const far: MergeItem[] = [{ key: 'a', label: 'a', x: 50, y: 50, count: 1 }, { key: 'b', label: 'b', x: 450, y: 700, count: 2 }];
  assert.equal(mergeCrowdedClusters(far, mergedLabel, () => ({})).length, 2);
  const { groups } = layout(540, 820, 1);
  assert.ok(groups.length < CLUSTERS.length);
  // Closest pair of anchors is 17px apart (祇園・清水寺 / 東山・知恩院), so x4 still merges that pair (16 of 20); x8 splits all.
  assert.ok(layout(2160, 3280, 4).groups.length > groups.length);
  assert.equal(layout(4320, 6560, 8).groups.length, CLUSTERS.length);
});

// 西京區「寺社・名所」: anchors estimated from a 540x820 screenshot (+-10px); they reproduce the layout, they are not geographic data.
const XIJING_CLUSTERS: [string, number, number, number][] = [['桂・洛西',390,630,12],['向日・長岡京',378,712,2],['向日神社',408,700,1],['光明寺',312,734,1],['長岡天滿宮',345,780,1],['楊谷寺 (柳谷觀音)',247,790,1]];
const XIJING_LANDMARKS: [string, number, number][] = [['西芳寺 (苔寺)',340,540],['華嚴寺 鈴蟲寺',280,600],['桂離宮',483,490]];
const xijing = () => layoutOf(XIJING_CLUSTERS.map(([label, x, y, count]) => ({ key: label, label, x, y, count })), XIJING_LANDMARKS, 1, 540, 820);
test('single-ward map (西京區): laid out without overlap or long walks', () => {
  const { groups, marks, placed } = xijing();
  console.log('xijing markers', groups.length, 'max shift', Math.max(...groups.map(g => Math.abs(placed[g.key].dx) + Math.abs(placed[g.key].dy))));
  for (const g of groups) {
    assert.equal(placed[g.key].crowded, false);
    assert.ok(Math.abs(placed[g.key].dx) + Math.abs(placed[g.key].dy) <= MAP_FULL_MAX_SHIFT);
  }
  const drawn = marks.filter(m => !placed[m.id].crowded), boxes = drawn.map(m => boxOf(m, placed[m.id]));
  boxes.forEach((a, i) => boxes.forEach((b, j) => { if (i < j) assert.ok(apart(a, b), `${drawn[i].id} overlaps ${drawn[j].id}`); }));
});
