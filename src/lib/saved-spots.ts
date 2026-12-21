/**
 * Local-only saved itinerary store ("栞", ADR 0038): stores only spot IDs in user-chosen order with a schema version.
 * Pure data transformations and safe storage helpers live here so React components only read/dispatch through the engine.
 */

export const SAVED_STORAGE_KEY = 'kyoto-bunko:saved-spots';
export const SAVED_STORAGE_VERSION = 1;

export interface SavedSpotsPayload {
  version: typeof SAVED_STORAGE_VERSION;
  ids: string[];
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof globalThis !== 'undefined' && 'localStorage' in globalThis ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

/** Parses stored JSON, dropping corrupt payloads, unknown versions, duplicates, and retired/unknown spot IDs. */
export function parseSavedSpots(raw: string | null, validIds: ReadonlySet<string>): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return [];
    const record = parsed as Record<string, unknown>;
    if (record.version !== SAVED_STORAGE_VERSION || !Array.isArray(record.ids)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of record.ids) {
      if (typeof item !== 'string' || seen.has(item) || !validIds.has(item)) continue;
      seen.add(item);
      result.push(item);
    }
    return result;
  } catch {
    return [];
  }
}

export function serializeSavedSpots(ids: readonly string[]): string {
  const payload: SavedSpotsPayload = { version: SAVED_STORAGE_VERSION, ids: [...ids] };
  return JSON.stringify(payload);
}

/** Loads saved IDs safely; returns [] when storage is unavailable, blocked (private mode), or corrupted. */
export function loadSavedSpots(validIds: ReadonlySet<string>, storage: StorageLike | null = defaultStorage()): string[] {
  if (!storage) return [];
  try {
    return parseSavedSpots(storage.getItem(SAVED_STORAGE_KEY), validIds);
  } catch {
    return [];
  }
}

/** Persists saved IDs; returns false instead of throwing when storage is unavailable or full. */
export function saveSavedSpots(ids: readonly string[], storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVED_STORAGE_KEY, serializeSavedSpots(ids));
    return true;
  } catch {
    return false;
  }
}

export function addSavedSpot(ids: readonly string[], spotId: string, validIds?: ReadonlySet<string>): string[] {
  if (validIds && !validIds.has(spotId)) return [...ids];
  if (ids.includes(spotId)) return [...ids];
  return [...ids, spotId];
}

export function removeSavedSpot(ids: readonly string[], spotId: string): string[] {
  if (!ids.includes(spotId)) return [...ids];
  return ids.filter(id => id !== spotId);
}

export function toggleSavedSpot(ids: readonly string[], spotId: string, validIds?: ReadonlySet<string>): string[] {
  return ids.includes(spotId) ? removeSavedSpot(ids, spotId) : addSavedSpot(ids, spotId, validIds);
}

/** Moves a saved spot by delta (-1 up, +1 down); returns an equal copy when out of bounds or absent. */
export function moveSavedSpot(ids: readonly string[], spotId: string, delta: -1 | 1): string[] {
  const from = ids.indexOf(spotId);
  if (from < 0) return [...ids];
  const to = from + delta;
  if (to < 0 || to >= ids.length) return [...ids];
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
