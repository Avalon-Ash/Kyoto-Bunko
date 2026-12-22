import type { SpotSchema } from '../types';

/** After the lead places, these tags come first, in this order. */
export const LEAD_TAG_IDS = ['世界遺產', '經典'] as const;

type Orderable = Pick<SpotSchema, 'id' | 'tagIds'>;

/**
 * The reading order of a volume's cards: the lead places as listed (the card the reader came from, then the place on the lid),
 * then the lead tags, then the order the list already has (the sort is stable).
 */
export function readingOrder<T extends Orderable>(spots: readonly T[], leadIds: readonly (string | undefined)[]): T[] {
  const leads = leadIds.filter((id): id is string => Boolean(id));
  const rank = (spot: T) => {
    const lead = leads.indexOf(spot.id);
    if (lead >= 0) return lead;
    const tag = LEAD_TAG_IDS.findIndex(id => spot.tagIds?.includes(id));
    return leads.length + (tag >= 0 ? tag : LEAD_TAG_IDS.length);
  };
  return [...spots].sort((a, b) => rank(a) - rank(b));
}

/** Whether a ward's cards can differ in their area line: with one area it says no more than the volume's title. */
export function wardHasAreas(schemas: readonly Pick<SpotSchema, 'wardId' | 'areaId'>[], wardId: string): boolean {
  return new Set(schemas.filter(spot => spot.wardId === wardId).map(spot => spot.areaId)).size > 1;
}
