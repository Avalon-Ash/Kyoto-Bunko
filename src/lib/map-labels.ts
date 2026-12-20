/** Screen-space label layout. Only icons move; geographical coordinates never do. */
/** Sizes of the map markers (px). index.css `.map-cluster*` / `.map-landmark` mirror these; this file is the source. */
export const MAP_ANCHOR_Y = 22; // distance from a marker's top edge to its geographic anchor
export const MAP_LANDMARK_HEIGHT = 44;
export const MAP_CLUSTER_HEIGHT = 70; // seal + caption
export const MAP_CLUSTER_COMPACT = { width: 54, height: 44, anchorY: MAP_ANCHOR_Y }; // seal only
/** A full-size marker may sit at most this far from its anchor (Chebyshev); beyond it the compact seal is used. Depends on MAP_CLUSTER_HEIGHT. */
export const MAP_FULL_MAX_SHIFT = MAP_CLUSTER_HEIGHT;
const SEARCH_STEP = 54, SEARCH_MAX = 270; // ring search for full-size boxes
const COMPACT_STEP = MAP_CLUSTER_COMPACT.height / 4; // fine grid so compact seals stay close

export interface LabelSize { width: number; height: number; anchorY: number }
export interface LabelItem extends LabelSize {
  id: string;
  x: number;
  y: number;
  /** Smaller fallback used when the full size cannot be placed within MAP_FULL_MAX_SHIFT. */
  compact?: LabelSize;
}
export interface LabelPlacement { dx: number; dy: number; crowded: boolean; compact?: true }
export type Box = { left: number; top: number; right: number; bottom: number };
const overlaps = (a: Box, b: Box) => a.left < b.right + 7 && a.right + 7 > b.left && a.top < b.bottom + 7 && a.bottom + 7 > b.top;

const ring = (step: number, max: number): [number, number][] => {
  const offsets: [number, number][] = [[0, 0]];
  for (let d = step; d <= max; d += step) offsets.push([0,-d],[d,0],[-d,0],[0,d],[d,-d],[-d,-d],[d,d],[-d,d]);
  return offsets;
};
const FULL_OFFSETS = ring(SEARCH_STEP, SEARCH_MAX);
// Compact seals try every grid cell, nearest first, so the closest free spot wins.
const COMPACT_OFFSETS: [number, number][] = [];
for (let x = -SEARCH_MAX; x <= SEARCH_MAX; x += COMPACT_STEP) for (let y = -SEARCH_MAX; y <= SEARCH_MAX; y += COMPACT_STEP) COMPACT_OFFSETS.push([x, y]);
COMPACT_OFFSETS.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);

/** `reserved` boxes (map controls, notes) are treated as already occupied. */
export function placeMapLabels(items: LabelItem[], width: number, height: number, reserved: Box[] = []): Record<string, LabelPlacement> {
  const occupied: Box[] = [...reserved], result: Record<string, LabelPlacement> = {};
  const tryOffsets = (item: LabelItem, size: LabelSize, offsets: [number, number][], maxShift: number) => {
    let best: { box: Box; dx: number; dy: number; conflicts: number } | undefined;
    for (const [dx, dy] of offsets) {
      const left = Math.max(6, Math.min(width - size.width - 6, item.x + dx - size.width / 2));
      const top = Math.max(6, Math.min(height - size.height - 6, item.y + dy - size.anchorY));
      const box = { left, top, right: left + size.width, bottom: top + size.height };
      const ndx = left + size.width / 2 - item.x, ndy = top + size.anchorY - item.y;
      if (Math.max(Math.abs(ndx), Math.abs(ndy)) > maxShift) continue;
      const conflicts = occupied.filter(other => overlaps(box, other)).length;
      if (!best || conflicts < best.conflicts) best = { box, dx: ndx, dy: ndy, conflicts };
      if (conflicts === 0) break;
    }
    return best;
  };
  for (const item of items) {
    // Only wholly invisible labels are skipped. A label whose anchor is just
    // outside the viewport can still overlap visible labels and must participate.
    if (item.x + item.width / 2 < 0 || item.x - item.width / 2 > width ||
        item.y - item.anchorY + item.height < 0 || item.y - item.anchorY > height) {
      result[item.id] = { dx: 0, dy: 0, crowded: false };
      continue;
    }
    let best = tryOffsets(item, item, FULL_OFFSETS, item.compact ? MAP_FULL_MAX_SHIFT : Infinity);
    let compact = false;
    if (item.compact && (!best || best.conflicts > 0)) {
      const small = tryOffsets(item, item.compact, COMPACT_OFFSETS, Infinity);
      if (small) { best = small; compact = true; }
    }
    if (best) {
      occupied.push(best.box);
      result[item.id] = { dx: best.dx, dy: best.dy, crowded: best.conflicts > 0, ...(compact && { compact: true as const }) };
    }
  }
  return result;
}

export const mapLabelWidth = (text: string) => Math.min(240, Math.max(88, Array.from(text).length * 12 + 20));
export const escapeMapLabel = (text: string) => text.replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]!);
