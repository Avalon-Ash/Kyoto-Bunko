import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GOOGLE_MAPS_MAX_ROUTE_STOPS,
  GOOGLE_MAPS_MAX_WAYPOINTS,
  GOOGLE_MAPS_MIN_ROUTE_STOPS,
  GOOGLE_MAPS_MOBILE_BROWSER_MAX_ROUTE_STOPS,
  GOOGLE_MAPS_MOBILE_BROWSER_MAX_WAYPOINTS,
  buildGoogleMapsRoute,
  buildGoogleMapsUrl,
  buildSpotMapsQueryParts,
  type MapsSpot,
} from './google-maps';

const spot = (jaName: string, wardId = 'W_HIGASHIYAMA', municipalityId?: string): MapsSpot => ({
  jaName,
  wardId,
  municipalityId,
});

test('single-spot search URL and multi-stop route share the exact same query rules', () => {
  const nijo = spot('二条城', 'W_NAKAGYO');
  const pontocho = spot('先斗町 (花街)', 'W_NAKAGYO');
  const enryakuji = spot('比叡山 延暦寺', 'W_SAKYO', 'M_OTSU');

  assert.deepEqual(buildSpotMapsQueryParts(nijo), ['二条城', '中京区', '京都']);
  assert.equal(new URL(buildGoogleMapsUrl(nijo)).searchParams.get('query'), '二条城 中京区 京都');
  assert.equal(new URL(buildGoogleMapsUrl(pontocho)).searchParams.get('query'), '先斗町公園 京都');
  assert.equal(new URL(buildGoogleMapsUrl(enryakuji)).searchParams.get('query'), '比叡山 延暦寺 大津市 滋賀県');

  const route = buildGoogleMapsRoute([nijo, pontocho, enryakuji]);
  assert.ok(route);
  const parsed = new URL(route.url);
  assert.equal(parsed.pathname, '/maps/dir/');
  assert.equal(parsed.searchParams.get('api'), '1');
  assert.equal(parsed.searchParams.get('origin'), '二条城 中京区 京都');
  assert.equal(parsed.searchParams.get('waypoints'), '先斗町公園 京都');
  assert.equal(parsed.searchParams.get('destination'), '比叡山 延暦寺 大津市 滋賀県');
  assert.equal(route.truncated, false);
  assert.equal(route.includedCount, 3);
  assert.equal(route.omittedCount, 0);
});

test('buildGoogleMapsRoute returns null below minimum stops and omits waypoints for 2 stops', () => {
  assert.equal(GOOGLE_MAPS_MIN_ROUTE_STOPS, 2);
  assert.equal(buildGoogleMapsRoute([]), null);
  assert.equal(buildGoogleMapsRoute([spot('清水寺')]), null);

  const two = buildGoogleMapsRoute([spot('清水寺'), spot('八坂神社')]);
  assert.ok(two);
  const parsed = new URL(two.url);
  assert.equal(parsed.searchParams.get('origin'), '清水寺 東山区 京都');
  assert.equal(parsed.searchParams.get('destination'), '八坂神社 東山区 京都');
  assert.equal(parsed.searchParams.has('waypoints'), false);
  assert.equal(two.truncated, false);
});

test('buildGoogleMapsRoute caps stops at GOOGLE_MAPS_MAX_ROUTE_STOPS and reports truncation', () => {
  assert.equal(GOOGLE_MAPS_MAX_ROUTE_STOPS, GOOGLE_MAPS_MAX_WAYPOINTS + 2);
  assert.equal(GOOGLE_MAPS_MOBILE_BROWSER_MAX_ROUTE_STOPS, GOOGLE_MAPS_MOBILE_BROWSER_MAX_WAYPOINTS + 2);
  assert.ok(GOOGLE_MAPS_MOBILE_BROWSER_MAX_ROUTE_STOPS < GOOGLE_MAPS_MAX_ROUTE_STOPS);
  const many = Array.from({ length: GOOGLE_MAPS_MAX_ROUTE_STOPS + 3 }, (_, i) => spot(`名所${i + 1}`, 'W_SAKYO'));

  const exact = buildGoogleMapsRoute(many.slice(0, GOOGLE_MAPS_MAX_ROUTE_STOPS));
  assert.ok(exact);
  assert.equal(exact.truncated, false);
  assert.equal(exact.omittedCount, 0);
  assert.equal(new URL(exact.url).searchParams.get('waypoints')?.split('|').length, GOOGLE_MAPS_MAX_WAYPOINTS);

  const over = buildGoogleMapsRoute(many);
  assert.ok(over);
  assert.equal(over.truncated, true);
  assert.equal(over.includedCount, GOOGLE_MAPS_MAX_ROUTE_STOPS);
  assert.equal(over.totalCount, many.length);
  assert.equal(over.omittedCount, 3);

  const parsed = new URL(over.url);
  assert.equal(parsed.searchParams.get('origin'), '名所1 左京区 京都');
  assert.equal(parsed.searchParams.get('destination'), `名所${GOOGLE_MAPS_MAX_ROUTE_STOPS} 左京区 京都`);
  const waypoints = parsed.searchParams.get('waypoints')?.split('|') ?? [];
  assert.equal(waypoints.length, GOOGLE_MAPS_MAX_WAYPOINTS);
  assert.equal(waypoints[0], '名所2 左京区 京都');
  assert.equal(waypoints[waypoints.length - 1], `名所${GOOGLE_MAPS_MAX_ROUTE_STOPS - 1} 左京区 京都`);
});
