/** What a landmark looks like and which one keeps its place when two collide (ADR 0044, 0049). */
import { makieIcon, typeMotifs } from './makie-icons';

/** The type drawn as the pagoda; every other type wears its filter-row icon. */
const PAGODA_TYPE = 'T_TEMPLE';
const PAGODA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12,2L5,6V7H19V6L12,2M8,8V12H16V8H8M4,13V14H20V13H4M6,15V19H18V15H6M3,20V22H21V20H3Z" /></svg>';
/** Every tag that matters on the map is listed here (ADR 0049). Heritage keeps its place first, in this order, whatever the type. */
const HERITAGE_TAGS = ['世界遺產', '國寶'];
/** Joins temples and shrines in the main layer, for other types. */
const MAIN_TAGS = ['地標'];
/** Goes first within the fill layer. */
const FILL_FIRST_TAGS = ['打卡'];
/** Goes last within the fill layer. */
const FILL_LAST_TYPE = 'T_HUB';

export const landmarkArt = (typeId: string) => typeId === PAGODA_TYPE
  ? { line: false, svg: PAGODA }
  : { line: true, svg: makieIcon(typeMotifs[typeId] ?? 'all') };

interface Ranked { typeId: string; tagIds?: readonly string[] }
const has = (spot: Ranked, tags: readonly string[]) => tags.some(tag => spot.tagIds?.includes(tag));

/** The main layer is laid out with the seals; the rest only fills what that leaves free (map-layout.ts). */
export const isMainLandmark = (spot: Ranked) => spot.typeId === PAGODA_TYPE || has(spot, HERITAGE_TAGS) || has(spot, MAIN_TAGS);

/** Lower keeps its place. Main: world heritage, national treasure, the rest; then fill: tagged first, others, stations. */
export function landmarkRank(spot: Ranked): number {
  const heritage = HERITAGE_TAGS.findIndex(tag => spot.tagIds?.includes(tag));
  if (heritage >= 0) return heritage;
  const main = HERITAGE_TAGS.length;
  if (isMainLandmark(spot)) return main;
  return main + (spot.typeId === FILL_LAST_TYPE ? 3 : has(spot, FILL_FIRST_TAGS) ? 1 : 2);
}
