/** What a landmark looks like and which one keeps its place when two collide (ADR 0044). */
import { makieIcon, typeMotifs } from './makie-icons';

/** The type drawn as the pagoda; every other type wears its filter-row icon. */
const PAGODA_TYPE = 'T_TEMPLE';
const PAGODA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12,2L5,6V7H19V6L12,2M8,8V12H16V8H8M4,13V14H20V13H4M6,15V19H18V15H6M3,20V22H21V20H3Z" /></svg>';
/** Heritage first, whatever its type; anything else comes after these. */
const TAG_RANK = ['世界遺產', '國寶'];

export const landmarkArt = (typeId: string) => typeId === PAGODA_TYPE
  ? { line: false, svg: PAGODA }
  : { line: true, svg: makieIcon(typeMotifs[typeId] ?? 'all') };

/** Lower keeps its place: world heritage, national treasure, then temples and shrines, then the rest. */
export function landmarkRank({ typeId, tagIds }: { typeId: string; tagIds?: readonly string[] }): number {
  const tag = TAG_RANK.findIndex(t => tagIds?.includes(t));
  if (tag >= 0) return tag;
  return TAG_RANK.length + (typeId === PAGODA_TYPE ? 0 : 1);
}

/** A station, facility or nature spot without a heritage tag: the last rank. */
export const isMinorLandmark = (spot: Parameters<typeof landmarkRank>[0]) => landmarkRank(spot) > TAG_RANK.length;
