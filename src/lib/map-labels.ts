/** Screen-space label layout. Only icons move; geographical coordinates never do. */
/** Sizes of the map markers (px). index.css `.map-cluster` / `.map-landmark` mirror these; this file is the source. */
export const MAP_ANCHOR_Y = 22; // distance from a marker's top edge to its geographic anchor
export const MAP_LANDMARK_HEIGHT = 44;
export const MAP_CLUSTER_HEIGHT = 70; // seal + caption
/** Crowded clusters are merged (map-merge.ts) so that no marker has to sit farther than this from its anchor. Depends on MAP_CLUSTER_HEIGHT. */
export const MAP_FULL_MAX_SHIFT = MAP_CLUSTER_HEIGHT;
// A marker that finds no free spot this close stays by its anchor and overlaps: flying across the map misplaces it.
const SEARCH_MAX = MAP_FULL_MAX_SHIFT, SEARCH_STEP = SEARCH_MAX / 3;

export interface LabelItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  anchorY: number;
}
export interface LabelPlacement { dx: number; dy: number; crowded: boolean }
export type Box = { left: number; top: number; right: number; bottom: number };
/** Minimum clear space between two markers (px). */
export const MAP_LABEL_GAP = 7;
const overlaps = (a: Box, b: Box) => a.left < b.right + MAP_LABEL_GAP && a.right + MAP_LABEL_GAP > b.left && a.top < b.bottom + MAP_LABEL_GAP && a.bottom + MAP_LABEL_GAP > b.top;

// Candidate offsets: every grid cell whose walk |dx|+|dy| is within MAP_FULL_MAX_SHIFT, nearest first.
const OFFSETS: [number, number][] = [];
for (let x = -SEARCH_MAX; x <= SEARCH_MAX; x += SEARCH_STEP) for (let y = -SEARCH_MAX; y <= SEARCH_MAX; y += SEARCH_STEP) {
  if (Math.abs(x) + Math.abs(y) <= SEARCH_MAX + 1e-9) OFFSETS.push([x, y]);
}
OFFSETS.sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1]));

/** `reserved` boxes (map controls, notes) are treated as already occupied. */
export function placeMapLabels(items: LabelItem[], width: number, height: number, reserved: Box[] = []): Record<string, LabelPlacement> {
  const occupied: Box[] = [...reserved], result: Record<string, LabelPlacement> = {};
  for (const item of items) {
    // Only wholly invisible labels are skipped. A label whose anchor is just
    // outside the viewport can still overlap visible labels and must participate.
    if (item.x + item.width / 2 < 0 || item.x - item.width / 2 > width ||
        item.y - item.anchorY + item.height < 0 || item.y - item.anchorY > height) {
      result[item.id] = { dx: 0, dy: 0, crowded: false };
      continue;
    }
    let best: { box: Box; dx: number; dy: number; conflicts: number } | undefined;
    for (const [dx, dy] of OFFSETS) {
      const left = Math.max(6, Math.min(width - item.width - 6, item.x + dx - item.width / 2));
      const top = Math.max(6, Math.min(height - item.height - 6, item.y + dy - item.anchorY));
      const box = { left, top, right: left + item.width, bottom: top + item.height };
      const conflicts = occupied.filter(other => overlaps(box, other)).length;
      if (!best || conflicts < best.conflicts) best = { box, dx: left + item.width / 2 - item.x, dy: top + item.anchorY - item.y, conflicts };
      if (conflicts === 0) break;
    }
    if (best) {
      occupied.push(best.box);
      result[item.id] = { dx: best.dx, dy: best.dy, crowded: best.conflicts > 0 };
    }
  }
  return result;
}

export const mapLabelWidth = (text: string) => Math.min(240, Math.max(88, Array.from(text).length * 12 + 20));
export const escapeMapLabel = (text: string) => text.replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]!);
