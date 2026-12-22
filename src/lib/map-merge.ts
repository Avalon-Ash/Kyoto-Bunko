import { MAP_FULL_MAX_SHIFT, type LabelPlacement } from './map-labels';

export interface MergeItem { key: string; x: number; y: number; count: number; label: string }
/** One drawn marker: a single cluster, or several merged. `x`/`y` are screen pixels. */
export interface MergedGroup extends MergeItem { keys: string[] }

/** How many nearest neighbours each unsettled group tries to merge with. */
const MERGE_CANDIDATES = 3;

/**
 * Merge clusters only when they cannot all be laid out. Start with every cluster on its own, lay them out with
 * `place` (given the groups, most spots first; returns a placement per group key), and while some group is
 * crowded merge the crowded group with the fewest spots into its nearest neighbour and lay out again.
 * A merged marker sits at the count-weighted centroid of its members' screen anchors and is named by the member
 * with the most spots. That is a display position for the aggregate only, never a spot coordinate (ADR 0004).
 * Screen-space and recomputed per zoom, so zooming in splits them again.
 * `keep` (the one being read) never merges: it is laid out first and the others give way.
 */
export function mergeCrowdedClusters(
  items: MergeItem[],
  mergedLabel: (members: MergeItem[]) => string,
  place: (groups: MergedGroup[]) => Record<string, LabelPlacement>,
  keep: string | null = null,
): MergedGroup[] {
  type Group = { members: MergeItem[] };
  const total = (g: Group) => g.members.reduce((n, m) => n + m.count, 0);
  const marker = (g: Group): MergedGroup => {
    const { members } = g, count = total(g);
    return members.length === 1 ? { ...members[0], keys: [members[0].key] } : { key: members[0].key, label: mergedLabel(members), count, keys: members.map(m => m.key),
      x: members.reduce((n, m) => n + m.x * m.count, 0) / count, y: members.reduce((n, m) => n + m.y * m.count, 0) / count };
  };
  // Most spots first (ties keep input order): the busiest are laid out first, the smallest give way.
  const kept = (g: Group) => g.members.some(m => m.key === keep);
  const byCount = (gs: Group[]) => gs.sort((a, b) => Number(kept(b)) - Number(kept(a)) || total(b) - total(a));
  // Unsettled: no free spot at all, or one farther from its anchor than MAP_FULL_MAX_SHIFT (edge clamping can do that).
  const unsettledKeys = (markers: MergedGroup[]) => {
    const placed = place(markers);
    return markers.filter(m => { const p = placed[m.key]; return !!p && m.key !== keep && (p.crowded || Math.abs(p.dx) + Math.abs(p.dy) > MAP_FULL_MAX_SHIFT); }).map(m => m.key);
  };
  let groups = byCount([...items].map(m => ({ members: [m] })));
  for (;;) {
    const markers = groups.map(marker), bad = unsettledKeys(markers);
    if (!bad.length || groups.length < 2) return markers;
    // Try merging each unsettled group into each of its nearest neighbours; keep the merge that leaves the fewest unsettled
    // (ties: the smaller merged total), so only what cannot be laid out is merged and nothing more.
    let best: { groups: Group[]; left: number; size: number } | undefined;
    for (const key of bad) {
      const from = markers.findIndex(m => m.key === key);
      const dist = (i: number) => Math.hypot(markers[i].x - markers[from].x, markers[i].y - markers[from].y);
      for (const to of markers.map((_, i) => i).filter(i => i !== from && !kept(groups[i])).sort((a, b) => dist(a) - dist(b)).slice(0, MERGE_CANDIDATES)) {
      const merged: Group = { members: [...groups[to].members, ...groups[from].members].sort((a, b) => b.count - a.count) };
      const next = byCount([...groups.filter((_, i) => i !== from && i !== to), merged]);
      const left = unsettledKeys(next.map(marker)).length, size = total(merged);
      if (!best || left < best.left || (left === best.left && size < best.size)) best = { groups: next, left, size };
      }
    }
    // Nothing left that may merge: only the kept one is beside it.
    if (!best) return markers;
    groups = best.groups;
  }
}
