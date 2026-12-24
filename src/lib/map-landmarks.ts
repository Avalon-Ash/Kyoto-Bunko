/** What a landmark looks like and which one keeps its place when two collide (ADR 0044, 0049). */
import { makieIcon, typeMotifs } from './makie-icons';

/** The type drawn as the pagoda; every other type wears its filter-row icon. */
const PAGODA_TYPE = 'T_TEMPLE';
const PAGODA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12,2L5,6V7H19V6L12,2M8,8V12H16V8H8M4,13V14H20V13H4M6,15V19H18V15H6M3,20V22H21V20H3Z" /></svg>';
/** The tags that decide who keeps its place (ADR 0049). Heritage first, in this order, whatever the type… */
const HERITAGE_TAGS = ['世界遺產', '國寶'];
/** …then temples, shrines and any other type carrying one of these; everything else comes last. */
const TEMPLE_LEVEL_TAGS = ['打卡'];

export const landmarkArt = (typeId: string) => typeId === PAGODA_TYPE
  ? { line: false, svg: PAGODA }
  : { line: true, svg: makieIcon(typeMotifs[typeId] ?? 'all') };

/** Lower keeps its place. */
export function landmarkRank({ typeId, tagIds }: { typeId: string; tagIds?: readonly string[] }): number {
  const heritage = HERITAGE_TAGS.findIndex(t => tagIds?.includes(t));
  if (heritage >= 0) return heritage;
  return HERITAGE_TAGS.length + (typeId === PAGODA_TYPE || TEMPLE_LEVEL_TAGS.some(t => tagIds?.includes(t)) ? 0 : 1);
}

/** The last rank: not a temple or shrine, and none of the tags above. */
export const isMinorLandmark = (spot: Parameters<typeof landmarkRank>[0]) => landmarkRank(spot) > HERITAGE_TAGS.length;
