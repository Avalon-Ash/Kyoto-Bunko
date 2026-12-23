import type { FeatureCollection, Polygon } from 'geojson';
import type { WardGeometry } from '../data/geo/ward-boundaries';

/** Complement for validated, disjoint ward polygons. Interior holes remain masked. */
export function createOutsideMask(geometry: WardGeometry | null): FeatureCollection<Polygon> | null {
  if (!geometry) return null;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const world = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [world, ...polygons.map(rings => rings[0])] } },
      ...polygons.flatMap(rings => rings.slice(1).map(hole => ({
        type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [hole] },
      }))),
    ],
  };
}

/** Screen pixels. */
export type Point = [number, number];
/** Even-odd over all rings, so holes and multi-part wards work. */
export function insideRings([x, y]: Point, rings: Point[][]): boolean {
  let inside = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if ((ay > y) !== (by > y) && x < ax + (y - ay) / (by - ay) * (bx - ax)) inside = !inside;
  }
  return inside;
}

const PULL_STEP = 8;
/**
 * Display position for a seal whose anchor falls outside its ward (one inside stays): the nearest border point, walked
 * toward that ring's middle until the seal `fits`. A drawing position only, never written back (ADR 0004).
 */
export function pullInside(point: Point, rings: Point[][], fits: (p: Point) => boolean): Point {
  if (!rings.length || insideRings(point, rings)) return point;
  let best: { q: Point; d: number; ring: Point[] } | undefined;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], vx = ring[i][0] - ax, vy = ring[i][1] - ay;
    const t = Math.max(0, Math.min(1, ((point[0] - ax) * vx + (point[1] - ay) * vy) / (vx * vx + vy * vy || 1)));
    const q: Point = [ax + t * vx, ay + t * vy], d = Math.hypot(q[0] - point[0], q[1] - point[1]);
    if (!best || d < best.d) best = { q, d, ring };
  }
  const { q, ring } = best!;
  const middle: Point = [ring.reduce((n, p) => n + p[0], 0) / ring.length, ring.reduce((n, p) => n + p[1], 0) / ring.length];
  const length = Math.hypot(middle[0] - q[0], middle[1] - q[1]);
  let firstInside: Point | undefined;
  for (let walked = 0; walked <= length; walked += PULL_STEP) {
    const p: Point = [q[0] + (middle[0] - q[0]) * walked / (length || 1), q[1] + (middle[1] - q[1]) * walked / (length || 1)];
    if (fits(p)) return p;
    if (!firstInside && insideRings(p, rings)) firstInside = p;
  }
  // The ward is smaller than the seal at this zoom: at least its centre is inside.
  return firstInside ?? point;
}
