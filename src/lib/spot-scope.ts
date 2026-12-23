import type { WardKey } from '../types';
import { WARD_KEY_LIST } from './ward-keys';

/**
 * What a volume shows: one ward, one tag across all of Kyoto (ADR 0032), or the reader's saved itinerary (ADR 0038).
 * This file is the one place that decides whether a spot is in a volume; useKyotoEngine and its views read these
 * functions and never compare ids themselves.
 * src/lib/spot-scope.test.ts checks them against the engine's code from before the split, for every ward and tag.
 */
export type SpotScope =
  | { kind: 'ward'; id: WardKey }
  | { kind: 'tag'; id: string }
  | { kind: 'saved'; ids: readonly string[] };

/** The fields the scope and the filters read; FlatSpot and the schema rows both have them. */
export interface ScopedSpot { id?: string; wardId: string; typeId: string; tagIds?: readonly string[] }

/** The type tab that filters nothing. */
export const ALL_TYPES = 'T_ALL';

export const inScope = (spot: ScopedSpot, scope: SpotScope): boolean => {
  if (scope.kind === 'ward') return spot.wardId === scope.id;
  if (scope.kind === 'tag') return spot.tagIds?.includes(scope.id) ?? false;
  return Boolean(spot.id && scope.ids.includes(spot.id));
};

export const sameScope = (a: SpotScope | null, b: SpotScope | null): boolean => {
  if (a === b) return true;
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === 'saved') return true;
  return a.id === (b as { id: string }).id;
};

/** A key that changes exactly when the scope does, for effects and React keys. */
export const scopeKey = (scope: SpotScope | null): string => {
  if (!scope) return '';
  if (scope.kind === 'saved') return 'saved';
  return `${scope.kind}:${scope.id}`;
};

/** The wards whose spot files a scope needs: its own ward, every ward for a tag/non-empty saved list, or none when empty. */
export const wardsToLoad = (scope: SpotScope): readonly WardKey[] => {
  if (scope.kind === 'ward') return [scope.id];
  if (scope.kind === 'saved' && scope.ids.length === 0) return [];
  return WARD_KEY_LIST;
};

/** Orders spots in the saved itinerary strictly by their position in `savedIds`. */
export function orderSavedSpots<S extends { id: string }>(spots: readonly S[], savedIds: readonly string[]): S[] {
  const rank = new Map<string, number>();
  savedIds.forEach((id, index) => {
    if (!rank.has(id)) rank.set(id, index);
  });
  return [...spots].sort((a, b) => (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER));
}

/** The spots in scope that pass the type tab and the tag chip (unsorted). */
export function filterSpots<S extends ScopedSpot>(spots: readonly S[], scope: SpotScope, type: string, tag: string | null): S[] {
  return spots.filter(spot => inScope(spot, scope)
    && (type === ALL_TYPES || spot.typeId === type)
    && (!tag || (spot.tagIds?.includes(tag) ?? false)));
}

/** How many spots in scope each type tab holds, with the total under ALL_TYPES; empty when nothing is in scope. */
export function countTypes(spots: readonly ScopedSpot[], scope: SpotScope): Record<string, number> {
  const base = spots.filter(spot => inScope(spot, scope));
  if (base.length === 0) return {};
  const counts: Record<string, number> = { [ALL_TYPES]: base.length };
  for (const spot of base) counts[spot.typeId] = (counts[spot.typeId] ?? 0) + 1;
  return counts;
}

/** The wards the in-scope spots are in, in the cabinet's order, each with how many. */
export function countWards(spots: readonly ScopedSpot[], scope: SpotScope): [WardKey, number][] {
  const base = spots.filter(spot => inScope(spot, scope));
  return WARD_KEY_LIST
    .map((id): [WardKey, number] => [id, base.filter(spot => inScope(spot, { kind: 'ward', id })).length])
    .filter(([, count]) => count > 0);
}

/** The tags the in-scope spots of the chosen type carry, in first-seen order; a tag volume leaves out its own tag. */
export function tagsInScope(spots: readonly ScopedSpot[], scope: SpotScope, type: string): string[] {
  const tags = new Set<string>();
  for (const spot of spots) {
    if (!inScope(spot, scope) || (type !== ALL_TYPES && spot.typeId !== type)) continue;
    spot.tagIds?.forEach(tag => tags.add(tag));
  }
  if (scope.kind === 'tag') tags.delete(scope.id);
  return Array.from(tags);
}
