/** Screen-space label layout. Only names and seals move; geographical coordinates never do (ADR 0044). */
/** Sizes of the map markers (px). index.css `.map-cluster` / `.map-landmark` mirror these; this file is the source. */
export const MAP_FONT_SIZE = 14; // the smallest text the reader accepts
export const MAP_CLUSTER_HEIGHT = 44; // touch box of a one-line seal; the drawn seal is MAP_SEAL_HEIGHT
export const MAP_SEAL_HEIGHT = 32;
export const MAP_ANCHOR_Y = MAP_CLUSTER_HEIGHT / 2; // a seal is centred on its anchor
export const MAP_LANDMARK_HIT = 44;
export const MAP_LANDMARK_ICON = 24;
export const MAP_LANDMARK_SMALL_HIT = 24;
export const MAP_LANDMARK_SMALL_ICON = 12;
export const MAP_NAME_HEIGHT = 20;
/** Crowded clusters are merged (map-merge.ts) so that no seal has to sit farther than this from its anchor (ADR 0037: 70px; kept when seals became one line). */
export const MAP_FULL_MAX_SHIFT = 70;
const SEARCH_STEP = MAP_FULL_MAX_SHIFT / 6;
/** Room a seal keeps from the map's edges (px). */
const EDGE_MARGIN = 6;
const within = (at: number, size: number, room: number) => Math.max(EDGE_MARGIN, Math.min(room - size - EDGE_MARGIN, at));

export interface LabelItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  anchorY: number;
  /** Cost of a free spot (0 = ideal); a wish, never a reason to merge. */
  penalty?: (box: Box) => number;
}
export interface LabelPlacement { dx: number; dy: number; crowded: boolean }
export type Box = { left: number; top: number; right: number; bottom: number };
/** Minimum clear space between two markers (px). */
export const MAP_LABEL_GAP = 7;
export const overlaps = (a: Box, b: Box, gap = MAP_LABEL_GAP) => a.left < b.right + gap && a.right + gap > b.left && a.top < b.bottom + gap && a.bottom + gap > b.top;

// Candidate offsets: every grid cell whose walk |dx|+|dy| is within the limit, nearest first.
const OFFSETS: [number, number][] = [];
for (let x = -MAP_FULL_MAX_SHIFT; x <= MAP_FULL_MAX_SHIFT; x += SEARCH_STEP) for (let y = -MAP_FULL_MAX_SHIFT; y <= MAP_FULL_MAX_SHIFT; y += SEARCH_STEP) {
  if (Math.abs(x) + Math.abs(y) <= MAP_FULL_MAX_SHIFT + 1e-9) OFFSETS.push([x, y]);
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
    let best: { box: Box; dx: number; dy: number; conflicts: number; penalty: number } | undefined;
    for (const [dx, dy] of OFFSETS) {
      const left = within(item.x + dx - item.width / 2, item.width, width);
      const top = within(item.y + dy - item.anchorY, item.height, height);
      const box = { left, top, right: left + item.width, bottom: top + item.height };
      const conflicts = occupied.filter(other => overlaps(box, other)).length;
      const penalty = item.penalty?.(box) ?? 0;
      if (!best || conflicts < best.conflicts || (conflicts === best.conflicts && penalty < best.penalty)) best = { box, dx: left + item.width / 2 - item.x, dy: top + item.anchorY - item.y, conflicts, penalty };
      if (conflicts === 0 && penalty === 0) break;
    }
    // Crowded everywhere in reach (nothing left to merge with): step left of or under an overlay, however far; a covered seal cannot be read.
    for (const over of best?.conflicts ? reserved.filter(r => overlaps(best!.box, r)) : []) {
      for (const [x, y] of [[over.left - MAP_LABEL_GAP - item.width, best!.box.top], [best!.box.left, over.bottom + MAP_LABEL_GAP]]) {
        const left = within(x, item.width, width), top = within(y, item.height, height);
        const box = { left, top, right: left + item.width, bottom: top + item.height };
        if (best!.conflicts && !occupied.some(other => overlaps(box, other))) best = { box, dx: left + item.width / 2 - item.x, dy: top + item.anchorY - item.y, conflicts: 0, penalty: 0 };
      }
    }
    if (best) {
      // A crowded item is merged away or left undrawn by the caller: it must not block the items after it.
      if (best.conflicts === 0) occupied.push(best.box);
      result[item.id] = { dx: best.dx, dy: best.dy, crowded: best.conflicts > 0 };
    }
  }
  return result;
}

/** One line of CJK text is as wide as its characters; Latin text is narrower, so this never cuts. */
export const mapTextWidth = (text: string) => Array.from(text).length * MAP_FONT_SIZE;
const SEAL_CHROME = 36; // .map-cluster-seal: border 2, padding 18, gap 8, the count's rule and padding 8
export const mapSealWidth = (label: string, count: string) => mapTextWidth(label + count) + SEAL_CHROME;

export type NameSide = 'right' | 'left' | 'below' | 'above';
/** `pinned`: the one being read, drawn full whatever stands there. `minor`: takes only what the others, names included, leave. */
export interface LandmarkItem { id: string; x: number; y: number; nameWidth: number; pinned?: boolean; minor?: boolean }
/** `hit`: side of the touch square. */
export interface LandmarkPlacement { size: 'full' | 'small' | 'none'; side: NameSide | null; hit: number }
const NAME_GAP = 2;
/** An enlarged touch box is allowed only where nothing else is drawn: what is under the finger is what opens. */
const clearOf = (box: Box, drawn: Box[]) => !drawn.some(other => overlaps(box, other, 0));
/** Height of a seal's touch box, given its drawn box and everything else that is drawn. */
export function sealHit({ left, top, right, bottom }: Box, others: Box[]): number {
  const grow = (MAP_CLUSTER_HEIGHT - (bottom - top)) / 2;
  return clearOf({ left, right, top: top - grow, bottom: bottom + grow }, others) ? MAP_CLUSTER_HEIGHT : MAP_SEAL_HEIGHT;
}
const square = (x: number, y: number, size: number): Box => ({ left: x - size / 2, top: y - size / 2, right: x + size / 2, bottom: y + size / 2 });
/** Where a name goes beside a full icon; `.map-landmark.name-*` mirrors these. */
export function nameBox({ x, y, nameWidth: w }: LandmarkItem, side: NameSide): Box {
  const half = MAP_LANDMARK_ICON / 2 + NAME_GAP, h = MAP_NAME_HEIGHT;
  const left = side === 'right' ? x + half : side === 'left' ? x - half - w : x - w / 2;
  const top = side === 'below' ? y + half : side === 'above' ? y - half - h : y - h / 2;
  return { left, top, right: left + w, bottom: top + h };
}

/**
 * Icons never move. `items` come most important first: where two would collide the later one is drawn
 * small, or left out at this zoom. Names then take a free side, or are left out. The `minor` ones go through
 * both steps after the rest, so that they never cost another its icon or its name.
 */
export function placeLandmarks(items: LandmarkItem[], width: number, height: number, taken: Box[] = []): Record<string, LandmarkPlacement> {
  const occupied = [...taken], result: Record<string, LandmarkPlacement> = {};
  const yields = (item: LandmarkItem) => Boolean(item.minor && !item.pinned);
  for (const tier of [items.filter(item => !yields(item)), items.filter(yields)]) {
    for (const item of tier) {
      const size = ([['full', MAP_LANDMARK_ICON], ['small', MAP_LANDMARK_SMALL_ICON]] as const)
        .find(([, px]) => item.pinned || clearOf(square(item.x, item.y, px), occupied));
      result[item.id] = { size: size?.[0] ?? 'none', side: null, hit: 0 };
      if (size) occupied.push(square(item.x, item.y, size[1]));
    }
    for (const item of tier) {
      if (result[item.id].size !== 'full') continue;
      const side = (['right', 'left', 'below', 'above'] as const).find(candidate => {
        const box = nameBox(item, candidate);
        return box.left >= 0 && box.top >= 0 && box.right <= width && box.bottom <= height && clearOf(box, occupied);
      });
      if (side) { result[item.id].side = side; occupied.push(nameBox(item, side)); }
    }
  }
  const drawn = items.flatMap(item => {
    const { size, side } = result[item.id];
    if (size === 'none') return [];
    const icon = square(item.x, item.y, size === 'full' ? MAP_LANDMARK_ICON : MAP_LANDMARK_SMALL_ICON);
    return [{ id: item.id, box: icon }, ...(side ? [{ id: item.id, box: nameBox(item, side) }] : [])];
  });
  for (const item of items) {
    const place = result[item.id], full = place.size === 'full';
    if (place.size === 'none') continue;
    const big = full ? MAP_LANDMARK_HIT : MAP_LANDMARK_SMALL_HIT;
    const others = [...taken, ...drawn.filter(d => d.id !== item.id).map(d => d.box)];
    place.hit = clearOf(square(item.x, item.y, big), others) ? big : full ? MAP_LANDMARK_ICON : MAP_LANDMARK_SMALL_ICON;
  }
  return result;
}
export const escapeMapLabel = (text: string) => text.replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]!);
