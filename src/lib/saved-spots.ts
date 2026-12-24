/**
 * Local-only saved itinerary store ("栞", ADR 0038, 0048): stores only spot IDs, in user-chosen order and grouped
 * into days, with a schema version. Pure data transformations and safe storage helpers live here so React components
 * only read/dispatch through the engine. Every edit returns the same array when it changes nothing.
 */

export const SAVED_STORAGE_KEY = 'kyoto-bunko:saved-spots';
export const SAVED_STORAGE_VERSION = 1;

/** The saved IDs day by day; always at least one day, and an added day may still be empty. */
export type SavedDays = readonly (readonly string[])[];

export interface SavedSpotsPayload {
  version: typeof SAVED_STORAGE_VERSION;
  /** Every saved spot in order: all that a page from before the days reads, so the version stays 1. */
  ids: string[];
  /** Where in `ids` each later day starts; equal neighbours, or ids.length, are an empty day. Absent for one day. */
  dayStarts?: number[];
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof globalThis !== 'undefined' && 'localStorage' in globalThis ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

const oneEmptyDay = (): SavedDays => [[]];
/** With nothing saved there is no itinerary to split: back to one day. */
const settle = (days: SavedDays): SavedDays => (days.some(day => day.length > 0) ? days : oneEmptyDay());

/**
 * Parses stored JSON, dropping corrupt payloads, unknown versions, duplicates, and retired/unknown spot IDs.
 * A list without usable day starts is all the first day.
 */
export function parseSavedSpots(raw: string | null, validIds: ReadonlySet<string>): SavedDays {
  if (!raw) return oneEmptyDay();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return oneEmptyDay();
    const record = parsed as Record<string, unknown>;
    const { ids, dayStarts } = record;
    if (record.version !== SAVED_STORAGE_VERSION || !Array.isArray(ids)) return oneEmptyDay();
    const seen = new Set<string>();
    // Cut into days first and filter each day after, so a dropped entry never moves another spot to a different day.
    const cuts: number[] = Array.isArray(dayStarts) && dayStarts.every((start, i) =>
      Number.isInteger(start) && start >= (dayStarts[i - 1] ?? 0) && start <= ids.length) ? dayStarts : [];
    return settle([0, ...cuts].map((start, i) => ids.slice(start, cuts[i] ?? ids.length).filter((item): item is string => {
      if (typeof item !== 'string' || seen.has(item) || !validIds.has(item)) return false;
      seen.add(item);
      return true;
    })));
  } catch {
    return oneEmptyDay();
  }
}

export function serializeSavedSpots(days: SavedDays): string {
  const payload: SavedSpotsPayload = { version: SAVED_STORAGE_VERSION, ids: days.flat() };
  if (days.length > 1) payload.dayStarts = days.slice(1).map((_, i) => days.slice(0, i + 1).flat().length);
  return JSON.stringify(payload);
}

/** Loads saved days safely; one empty day when storage is unavailable, blocked (private mode), or corrupted. */
export function loadSavedSpots(validIds: ReadonlySet<string>, storage: StorageLike | null = defaultStorage()): SavedDays {
  if (!storage) return oneEmptyDay();
  try {
    return parseSavedSpots(storage.getItem(SAVED_STORAGE_KEY), validIds);
  } catch {
    return oneEmptyDay();
  }
}

/** Persists saved days; returns false instead of throwing when storage is unavailable or full. */
export function saveSavedSpots(days: SavedDays, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVED_STORAGE_KEY, serializeSavedSpots(days));
    return true;
  } catch {
    return false;
  }
}

const isSaved = (days: SavedDays, spotId: string) => days.some(day => day.includes(spotId));

/** A newly saved spot joins the last day. */
export function addSavedSpot(days: SavedDays, spotId: string, validIds?: ReadonlySet<string>): SavedDays {
  if ((validIds && !validIds.has(spotId)) || isSaved(days, spotId)) return days;
  return [...days.slice(0, -1), [...(days.at(-1) ?? []), spotId]];
}

export function removeSavedSpot(days: SavedDays, spotId: string): SavedDays {
  if (!isSaved(days, spotId)) return days;
  return settle(days.map(day => day.filter(id => id !== spotId)));
}

export function toggleSavedSpot(days: SavedDays, spotId: string, validIds?: ReadonlySet<string>): SavedDays {
  return isSaved(days, spotId) ? removeSavedSpot(days, spotId) : addSavedSpot(days, spotId, validIds);
}

// Moving works on one flat list in which a null stands where each later day starts.
const toRows = (days: SavedDays): (string | null)[] => days.flatMap((day, i) => (i ? [null, ...day] : [...day]));
const fromRows = (rows: readonly (string | null)[]): SavedDays => rows.reduce<string[][]>((days, row) => {
  if (row === null) days.push([]);
  else days[days.length - 1].push(row);
  return days;
}, [[]]);
function swapRows(rows: (string | null)[], from: number, to: number): SavedDays {
  [rows[from], rows[to]] = [rows[to], rows[from]];
  return fromRows(rows);
}

/** Moves a saved spot one step (-1 up, +1 down); a step past the edge of its day puts it in the neighbouring day. */
export function moveSavedSpot(days: SavedDays, spotId: string, delta: -1 | 1): SavedDays {
  const rows = toRows(days), from = rows.indexOf(spotId), to = from + delta;
  return from < 0 || to < 0 || to >= rows.length ? days : swapRows(rows, from, to);
}

/** Appends an empty day, unless the last one is still empty. */
export function addSavedDay(days: SavedDays): SavedDays {
  return days.at(-1)?.length ? [...days, []] : days;
}

/** Merges a later day into the one before it. */
export function removeSavedDay(days: SavedDays, index: number): SavedDays {
  if (index < 1 || index >= days.length) return days;
  return [...days.slice(0, index - 1), [...days[index - 1], ...days[index]], ...days.slice(index + 1)];
}

/** Moves where a later day starts by one spot: -1 takes the last of the day before, +1 gives its first back. */
export function moveSavedDayStart(days: SavedDays, index: number, delta: -1 | 1): SavedDays {
  if (index < 1 || index >= days.length) return days;
  if (!days[delta < 0 ? index - 1 : index].length) return days;
  const rows = toRows(days), start = days.slice(0, index).flat().length + index - 1;
  return swapRows(rows, start, start + delta);
}

/** Splits already ordered spots into the saved days. */
export function groupByDay<S extends { id: string }>(days: SavedDays, spots: readonly S[]): S[][] {
  return days.map(day => spots.filter(spot => day.includes(spot.id)));
}
