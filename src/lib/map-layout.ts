/**
 * One screen layout of the map's markers, in two layers (ADR 0049). The main landmarks and the seals are laid out
 * first, as if nothing else existed; the fill landmarks then take only the room they left.
 */
import { placeMapLabels, placeLandmarks, overlaps, nameBox, sealHit, MAP_ANCHOR_Y, MAP_CLUSTER_HEIGHT, MAP_SEAL_HEIGHT,
  MAP_LANDMARK_ICON, type Box, type LandmarkItem } from './map-labels';
import { mergeCrowdedClusters, type MergeItem, type MergedGroup } from './map-merge';

/**
 * What a seal pays for a spot, dearest first: covering the selected landmark, drawing its area on the wrong side of another (north/south),
 * its middle leaving the ward, each landmark icon it covers, a corner over the border (unavoidable when the
 * ward is narrower than the seal). Never a reason to merge (LabelItem.penalty).
 */
export const SEAL_COST = { selected: 128, swapped: 64, outside: 16, icon: 2, corner: 1 };

/** `fill`: not in the main layer. A pinned one (being read) is laid out with the main layer whichever it is. */
export type LayoutMark = LandmarkItem & { fill?: boolean };

export const sealBox = ([x, y]: [number, number], width: number): Box => ({ left: x - width / 2, top: y - MAP_SEAL_HEIGHT / 2, right: x + width / 2, bottom: y + MAP_SEAL_HEIGHT / 2 });
const square = (x: number, y: number, size: number): Box => ({ left: x - size / 2, top: y - size / 2, right: x + size / 2, bottom: y + size / 2 });

export function layoutMarkers({ clusters, marks, width, height, reserved, sealWidth, sealPenalty, mergedLabel, selected }: {
  clusters: MergeItem[]; marks: LayoutMark[]; width: number; height: number; reserved: Box[];
  sealWidth: (group: { label: string; count: number }) => number;
  /** What the seal's drawn box costs against the ward's border; 0 for one that belongs outside it. */
  sealPenalty: (key: string, drawn: Box) => number;
  mergedLabel: (members: MergeItem[]) => string; selected: string | null;
}) {
  const main = marks.filter(mark => !mark.fill || mark.pinned), fill = marks.filter(mark => mark.fill && !mark.pinned);
  const icons = main.map(({ x, y }) => square(x, y, MAP_LANDMARK_ICON));
  // Seals step around the main icons where they can, and stay inside the ward.
  const layout = (gs: MergedGroup[]) => placeMapLabels(gs.map(g => {
    const w = sealWidth(g);
    return { id: g.key, x: g.x, y: g.y, width: w, height: MAP_CLUSTER_HEIGHT, anchorY: MAP_ANCHOR_Y, penalty: (box: Box) => {
      const y = (box.top + box.bottom) / 2, drawn = sealBox([(box.left + box.right) / 2, y], w);
      // Stepping past another seal's anchor would draw a southern area north of a northern one: worst of all.
      const swapped = gs.some(o => o.key !== g.key && (o.y - g.y) * (y - o.y) > 0);
      return (swapped ? SEAL_COST.swapped : 0) + sealPenalty(g.key, drawn) + SEAL_COST.icon * icons.filter(icon => overlaps(drawn, icon, 0)).length
        + icons.filter((icon, i) => main[i].pinned && overlaps(drawn, icon, 0)).length * SEAL_COST.selected;
    } };
  }), width, height, reserved);
  // Clusters merge only when they cannot all be laid out at this zoom.
  const groups = mergeCrowdedClusters(clusters, mergedLabel, layout, selected);
  const placements = layout(groups);
  const sealBoxes = groups.map(g => sealBox([g.x + placements[g.key].dx, g.y + placements[g.key].dy], sealWidth(g)));
  const mainPlaces = placeLandmarks(main, width, height, [...reserved, ...sealBoxes]);
  // What each main landmark paints and answers to.
  const mainBoxes = main.flatMap(mark => {
    const { size, side, hit } = mainPlaces[mark.id];
    return size === 'none' ? [] : [square(mark.x, mark.y, hit), ...(side ? [nameBox(mark, side)] : [])];
  });
  const mainDrawn = main.flatMap(mark => {
    const { size, side } = mainPlaces[mark.id];
    return size === 'none' ? [] : [square(mark.x, mark.y, size === 'full' ? MAP_LANDMARK_ICON : MAP_LANDMARK_ICON / 2), ...(side ? [nameBox(mark, side)] : [])];
  });
  const sealHits = sealBoxes.map((box, i) => sealHit(box, [...sealBoxes.filter((_, j) => j !== i), ...mainDrawn]));
  // Fill landmarks keep off the touch boxes too, so nothing above changes because they exist.
  const sealTouch = sealBoxes.map((box, i) => {
    const grow = (sealHits[i] - MAP_SEAL_HEIGHT) / 2;
    return { ...box, top: box.top - grow, bottom: box.bottom + grow };
  });
  const places = { ...mainPlaces, ...placeLandmarks(fill, width, height, [...reserved, ...sealTouch, ...mainBoxes]) };
  return { groups, placements, places, sealHits };
}
