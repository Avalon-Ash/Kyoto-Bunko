/**
 * Query Assembly System SSOT for Google Maps URLs (ADR 0005, ADR 0038).
 * Single-spot navigation (`buildGoogleMapsUrl`) and multi-stop saved-itinerary routes (`buildGoogleMapsRoute`)
 * share `buildSpotMapsQueryParts` so place anchoring rules are never duplicated.
 */
import type { FlatSpot } from '../types';
import { WARD_NAMES } from '../data/wards';
import { getSpotLocation } from '../data/municipalities';

const MAPS_SEARCH = 'https://www.google.com/maps/search/?api=1&query=';
const MAPS_DIR = 'https://www.google.com/maps/dir/?api=1';
const STANDALONE_NAMES = ['先斗町公園', '嵐山', '祇園', '哲学の道', '鴨川'];

/**
 * Maximum intermediate `waypoints` supported by Google Maps Directions URLs on desktop and native Maps apps.
 * Source: Google Maps Platform — Maps URLs (Directions action), verified 2026-12-21:
 * https://developers.google.com/maps/documentation/urls/get-started#directions-action
 * ("The number of waypoints allowed varies by the platform where the link opens, with up to three waypoints
 * supported on mobile browsers, and a maximum of nine waypoints supported otherwise.")
 */
export const GOOGLE_MAPS_MAX_WAYPOINTS = 9;
/** Waypoints a phone browser accepts when the link does not open in the Google Maps app (same source sentence). */
export const GOOGLE_MAPS_MOBILE_BROWSER_MAX_WAYPOINTS = 3;
/** Total stops in a phone browser: origin + GOOGLE_MAPS_MOBILE_BROWSER_MAX_WAYPOINTS + destination. */
export const GOOGLE_MAPS_MOBILE_BROWSER_MAX_ROUTE_STOPS = GOOGLE_MAPS_MOBILE_BROWSER_MAX_WAYPOINTS + 2;
/** Total stops per Directions URL: origin + GOOGLE_MAPS_MAX_WAYPOINTS + destination. */
export const GOOGLE_MAPS_MAX_ROUTE_STOPS = GOOGLE_MAPS_MAX_WAYPOINTS + 2;
/** Minimum stops required to build a multi-stop route (origin + destination). */
export const GOOGLE_MAPS_MIN_ROUTE_STOPS = 2;

export type MapsSpot = Pick<FlatSpot, 'jaName' | 'wardId' | 'municipalityId'>;

/**
 * Derives the ordered Japanese search query fragments from `spot.jaName`.
 * 1. Strips half-/full-width parenthetical disambiguation notes and trims.
 * 2. Replaces standalone "先斗町" with "先斗町公園" for reliable anchoring.
 * 3. Appends real city + prefecture for nearby-city trips, "京都" for standalone areas, else ward + "京都".
 */
export function buildSpotMapsQueryParts(spot: MapsSpot): string[] {
  const wardJa = WARD_NAMES[spot.wardId]?.ja ?? '';
  const location = getSpotLocation(spot);

  let queryName = spot.jaName || '';
  queryName = queryName.replace(/[\(（].*?[\)）]/g, '').trim();

  if (queryName === '先斗町') {
    queryName = '先斗町公園';
  }

  const isStandalone = STANDALONE_NAMES.some(name => queryName.includes(name));
  const queryParts = location.isNearby
    ? [queryName, location.city.ja, location.prefecture.ja]
    : isStandalone ? [queryName, '京都'] : [queryName, wardJa, '京都'];

  return queryParts.map(p => p.trim()).filter(Boolean);
}

function encodeSpotQuery(spot: MapsSpot): string {
  return buildSpotMapsQueryParts(spot).map(p => encodeURIComponent(p)).join('+');
}

/**
 * Single-spot Google Maps Search URL (ADR 0005).
 * Fixed to `maps/search/?api=1&query=...` (never `maps/dir/`).
 */
export function buildGoogleMapsUrl(spot: MapsSpot): string {
  return MAPS_SEARCH + encodeSpotQuery(spot);
}

export interface GoogleMapsRoute {
  url: string;
  includedCount: number;
  totalCount: number;
  truncated: boolean;
  omittedCount: number;
}

/**
 * Multi-stop Google Maps Directions URL in the caller's spot order (ADR 0038).
 * Returns null when fewer than GOOGLE_MAPS_MIN_ROUTE_STOPS spots are provided.
 * Caps at GOOGLE_MAPS_MAX_ROUTE_STOPS and reports truncation explicitly so the UI informs the reader.
 */
export function buildGoogleMapsRoute(spots: readonly MapsSpot[]): GoogleMapsRoute | null {
  const totalCount = spots.length;
  if (totalCount < GOOGLE_MAPS_MIN_ROUTE_STOPS) return null;

  const included = spots.slice(0, GOOGLE_MAPS_MAX_ROUTE_STOPS);
  const includedCount = included.length;
  const omittedCount = totalCount - includedCount;
  const origin = encodeSpotQuery(included[0]);
  const destination = encodeSpotQuery(included[includedCount - 1]);
  const middle = included.slice(1, -1).map(encodeSpotQuery);

  let url = `${MAPS_DIR}&origin=${origin}&destination=${destination}`;
  if (middle.length > 0) {
    url += `&waypoints=${middle.join('%7C')}`;
  }

  return {
    url,
    includedCount,
    totalCount,
    truncated: omittedCount > 0,
    omittedCount,
  };
}
