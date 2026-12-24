/**
 * ==============================================================================
 * 【系統架構: 動態地圖視覺層】 (Dynamic Spatial Map View)
 * 負責渲染 Leaflet / React-Leaflet 真實地圖與景點資訊叢集的 React 元件。
 *
 * 架構特徵與技術棧：
 * - 真實坐標映射：透過 `src/data/map-centers.ts` SSOT 獲取所有叢集站點/獨立景點的真實經緯度。
 * - 地標 (Landmarks)：`SPOT_POSITIONS` 有查證座標的寺社（塔形）、車站、設施與自然景點（類別圖示），
 *   圖示釘在實際位置，是可點的按鈕；名稱與分區印的排版見 `src/lib/map-labels.ts`（ADR 0044）。
 * - OSM GeoJSON 邊界：使用 src/data/geo/ward-boundaries.ts 靜態邊界（scripts/fetch-ward-geo.mjs 產生），並自動適應縮放。
 * - 響應式日夜主題：日輪使用 OSM 標準圖磚；夜巡同樣使用 OSM 圖磚，再以 CSS 濾鏡 (`.map-tiles-night`)
 *   轉為暗色漆黑調（CARTO dark_all 已要求 API key，故不再使用）。
 * - UX 體驗：自定義 Marker 繪製數量群集標籤，點擊 Marker 後從下方滑出該區景點詳細列表，
 *   並支援單一卡片快速導航與 Google Maps API 深度整合。
 * ==============================================================================
 */
import React, { useMemo, useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useKyotoEngine } from '../hooks/useKyotoEngine';
import { SPOT_POSITIONS } from '../data/map-centers';
import { AREA_NAMES } from '../data/index';
import { WARD_BOUNDARIES } from '../data/geo/ward-boundaries';
import { MapPin, ChevronDown, Plus, Minus, LocateFixed } from 'lucide-react';
import { SpotCard } from './SpotCard';
import { scopeKey } from '../lib/spot-scope';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents, GeoJSON, AttributionControl } from 'react-leaflet';
import L from 'leaflet';
import { createOutsideMask, insideRings, pullInside, type Point } from '../lib/map-geometry';
import type { WardGeometry } from '../data/geo/ward-boundaries';
import type { FlatSpot } from '../types';
import { placeMapLabels, placeLandmarks, overlaps, mapSealWidth, mapTextWidth, escapeMapLabel, sealHit, MAP_ANCHOR_Y, MAP_CLUSTER_HEIGHT, MAP_SEAL_HEIGHT,
  MAP_LANDMARK_HIT, MAP_LANDMARK_ICON, MAP_LANDMARK_SMALL_ICON, nameBox, type Box, type LandmarkPlacement } from '../lib/map-labels';
import { mergeCrowdedClusters, type MergedGroup } from '../lib/map-merge';
import { toChineseNumerals } from '../lib/numerals';
import { buildMapClusters } from '../lib/map-clusters';
import { landmarkArt, landmarkRank, isMinorLandmark } from '../lib/map-landmarks';
import 'leaflet/dist/leaflet.css';

interface ClusterMapProps {
  engine: ReturnType<typeof useKyotoEngine>;
  night: boolean;
  paused: boolean;
}

/** Leaflet paints with literal colours; these mirror the --hira-gold / --entry-accent tokens in theme.css. */
const MAP_PALETTE = {
  light: { line: '#80602e', halo: '#a98545', mask: '#302c20', maskOpacity: .35, ground: '#eee8db' },
  dark: { line: '#d2bb89', halo: '#a98545', mask: '#000', maskOpacity: .6, ground: '#1b2228' },
} as const;

/** Stable identity for a view target, so re-renders (selection, theme) never snap the reader's pan and zoom back. */
function viewKey(center: [number, number], bounds: L.LatLngBoundsExpression | null) {
  return bounds ? (bounds instanceof L.LatLngBounds ? bounds : L.latLngBounds(bounds as L.LatLngBoundsLiteral)).toBBoxString() : center.join(',');
}

const MapController = ({ center, bounds, reduced }: { center: [number, number], bounds: L.LatLngBoundsExpression | null, reduced: boolean }) => {
  const map = useMap();
  const latest = useRef({ center, bounds, reduced });
  latest.current = { center, bounds, reduced };
  const key = viewKey(center, bounds);
  useEffect(() => {
    const { center, bounds, reduced } = latest.current;
    if (bounds) map.fitBounds(bounds, { animate: !reduced, padding: [40, 40] });
    else map.setView(center, map.getZoom(), { animate: !reduced });
  }, [key, map]);
  // Leaflet only watches the window; the header above the map can change its height too.
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
};

function MapControls({center,bounds,reduced,t}: {center:[number,number];bounds:L.LatLngBoundsExpression|null;reduced:boolean;t:(key:string)=>string}) {
  const map=useMap();
  const controls=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(controls.current){L.DomEvent.disableClickPropagation(controls.current);L.DomEvent.disableScrollPropagation(controls.current);}},[]);
  return <div className="map-controls" ref={controls}>
    <button type="button" className="ui-button icon-button" aria-label={t('map_zoom_in')} title={t('map_zoom_in')} onClick={()=>map.zoomIn(undefined,{animate:!reduced})}><Plus size={18}/></button>
    <button type="button" className="ui-button icon-button" aria-label={t('map_zoom_out')} title={t('map_zoom_out')} onClick={()=>map.zoomOut(undefined,{animate:!reduced})}><Minus size={18}/></button>
    <button type="button" className="ui-button icon-button" aria-label={t('map_fit')} title={t('map_fit')} onClick={()=>bounds?map.fitBounds(bounds,{padding:[40,40],animate:!reduced}):map.setView(center,12,{animate:!reduced})}><LocateFixed size={18}/></button>
  </div>;
}

const createClusterIcon = (count: number, label: string, selected: boolean, dx: number, dy: number, hit: number) => {
  const width = mapSealWidth(label, toChineseNumerals(count));
  return L.divIcon({
    html: `<div class="map-cluster ${selected ? 'is-selected' : ''}"><span class="map-cluster-seal"><span class="map-marker-caption">${escapeMapLabel(label)}</span><span class="map-cluster-count">${toChineseNumerals(count)}</span></span></div>`,
    className: 'map-cluster-icon', iconSize: [width, hit], iconAnchor: [width / 2 - dx, hit / 2 - dy],
  });
};

const createLandmarkIcon = (label: string, typeId: string, night: boolean, selected: boolean, { size, side, hit }: LandmarkPlacement) => {
  const art = landmarkArt(typeId);
  const classes = ['map-landmark', `is-${size}`, art.line && 'is-line', night && 'is-night', selected && 'is-selected', side && `name-${side}`].filter(Boolean).join(' ');
  return L.divIcon({
    html: `<div class="${classes}">${art.svg}${side ? `<span>${escapeMapLabel(label)}</span>` : ''}</div>`,
    className: 'map-landmark-icon', iconSize: [hit, hit], iconAnchor: [hit / 2, hit / 2],
  });
};

/**
 * What a seal pays for a spot, dearest first: covering the selected landmark, drawing its area on the wrong side of another (north/south),
 * its middle leaving the ward, each landmark icon it covers, a corner over the border (unavoidable when the
 * ward is narrower than the seal). A station, facility or nature icon (isMinorLandmark) counts
 * only between spots that cost nothing else, so that adding them never moves a seal onto a temple.
 * Never a reason to merge (LabelItem.penalty).
 */
const SEAL_COST = { selected: 128, swapped: 64, outside: 16, icon: 2, corner: 1, minorIcon: .05 };

/** Seals ride above every landmark; Leaflet otherwise stacks by latitude. */
const SEAL_Z = 2000;
const onActivate = (activate: () => void) => ({
  click: activate,
  keydown: (event: L.LeafletKeyboardEvent) => {
    const key = event.originalEvent.key;
    if (key === 'Enter' || key === ' ') {
      event.originalEvent.preventDefault();
      activate();
    }
  },
});

type MapCluster = { key: string; label: string; pos: [number, number]; spots: { id: string }[]; nearby: boolean };
type MapLandmark = FlatSpot & { pos: [number, number] };
type Selection = { key: string; at: [number, number] };
function MapMarkers({ clusters, landmarks, geometry, selected, night, reduced, t, markers, onSelect }: {
  clusters: MapCluster[]; landmarks: MapLandmark[]; geometry: WardGeometry | null; selected: string | null;
  night: boolean; reduced: boolean; t: (key: string) => string;
  /** The drawn marker of each cluster and landmark key, for handing focus back. */
  markers: React.RefObject<Map<string, L.Marker>>; onSelect: (selection: Selection | null) => void;
}) {
  const [, setRevision] = useState(0);
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    // Only when focus was dropped (the activated marker was replaced), never taken from another control.
    const frame = requestAnimationFrame(() => {
      if (refocus.current && document.activeElement === document.body) markers.current.get(refocus.current)?.getElement()?.focus();
    });
    return () => cancelAnimationFrame(frame);
  });
  // The note is a sibling of the map element and mounts after the first render: lay out again once it exists.
  useEffect(() => setRevision(v => v + 1), []);
  const map = useMapEvents({
    zoomend: () => setRevision(v => v + 1), moveend: () => setRevision(v => v + 1), resize: () => setRevision(v => v + 1),
  });
  const size = map.getSize();
  // Overlays drawn on top of the map: markers must not hide under them.
  const container = map.getContainer(), origin = container.getBoundingClientRect();
  const reserved: Box[] = Array.from(container.parentElement?.querySelectorAll('.nearby-map-note, .map-controls, .leaflet-control-attribution') ?? []).map(el => {
    const r = el.getBoundingClientRect();
    return { left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top };
  });
  // The scroll's roller lies over the bottom of the map.
  const roller = parseFloat(getComputedStyle(container).getPropertyValue('--roller-diameter')) || 0;
  if (roller) reserved.push({ left: 0, top: size.y - roller, right: size.x, bottom: size.y });
  const toScreen = (pos: [number, number]): Point => { const p = map.latLngToContainerPoint(pos); return [p.x, p.y]; };
  const toLatLng = (point: Point): [number, number] => { const p = map.containerPointToLatLng(point); return [p.lat, p.lng]; };

  // GeoJSON is [lng, lat]; Leaflet points are [lat, lng] (ADR 0004).
  const rings = (!geometry ? [] : geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat())
    .map(ring => ring.map(([lng, lat]) => toScreen([lat, lng])));
  const sealFits = ({ left, top, right, bottom }: Box) => !rings.length ? 0
    : !insideRings([(left + right) / 2, (top + bottom) / 2], rings) ? SEAL_COST.outside
    : ([[left, top], [right, top], [left, bottom], [right, bottom]] as Point[]).every(p => insideRings(p, rings)) ? 0 : SEAL_COST.corner;
  const sealBox = ([x, y]: Point, width: number): Box => ({ left: x - width / 2, top: y - MAP_SEAL_HEIGHT / 2, right: x + width / 2, bottom: y + MAP_SEAL_HEIGHT / 2 });

  // The selected one first, then by rank: that is who keeps a full icon when icons collide.
  const ordered = [...landmarks].sort((a, b) => Number(selected === `spot:${b.id}`) - Number(selected === `spot:${a.id}`) || landmarkRank(a) - landmarkRank(b));
  const marks = ordered.map(spot => { const [x, y] = toScreen(spot.pos); return { id: spot.id, x, y, nameWidth: mapTextWidth(spot.name), pinned: selected === `spot:${spot.id}`, minor: isMinorLandmark(spot) }; });
  const half = MAP_LANDMARK_ICON / 2;
  const icons: Box[] = marks.map(({ x, y }) => ({ left: x - half, top: y - half, right: x + half, bottom: y + half }));

  const clusterByKey = new Map(clusters.map(cluster => [cluster.key, cluster]));
  const sealWidth = (g: { label: string; count: number }) => mapSealWidth(g.label, toChineseNumerals(g.count));
  // Seals step around the icons where they can, and stay inside the ward; nearby towns are outside it by nature.
  const layout = (gs: MergedGroup[]) => placeMapLabels(gs.map(g => {
    const nearby = clusterByKey.get(g.key)?.nearby, width = sealWidth(g);
    return { id: g.key, x: g.x, y: g.y, width, height: MAP_CLUSTER_HEIGHT, anchorY: MAP_ANCHOR_Y, penalty: (box: Box) => {
      const y = (box.top + box.bottom) / 2, drawn = sealBox([(box.left + box.right) / 2, y], width);
      // Stepping past another seal's anchor would draw a southern area north of a northern one: worst of all.
      const swapped = gs.some(o => o.key !== g.key && (o.y - g.y) * (y - o.y) > 0);
      const covered = marks.filter((_, i) => overlaps(drawn, icons[i], 0)), minor = covered.filter(mark => mark.minor).length;
      const cost = (swapped ? SEAL_COST.swapped : 0) + (nearby ? 0 : sealFits(drawn)) + SEAL_COST.icon * (covered.length - minor)
        + covered.filter(mark => mark.pinned).length * SEAL_COST.selected;
      return cost || SEAL_COST.minorIcon * minor;
    } };
  }), size.x, size.y, reserved);
  // Clusters merge only when they cannot all be laid out at this zoom; recomputed on every zoom/move/resize.
  const groups = mergeCrowdedClusters(clusters.map(cluster => {
    const count = cluster.spots.length;
    let point = toScreen(cluster.pos);
    if (!cluster.nearby) {
      const width = sealWidth({ label: cluster.label, count });
      point = pullInside(point, rings, p => sealFits(sealBox(p, width)) === 0);
    }
    return { key: cluster.key, x: point[0], y: point[1], count, label: cluster.label };
  }), members => t('map_merged_label').replace('{name}', members[0].label).replace('{n}', String(members.length)), layout, selected);
  const placements = layout(groups);
  const seals = groups.map(group => {
    const { dx, dy } = placements[group.key];
    return { group, dx, dy, pos: toLatLng([group.x, group.y]), at: [group.x + dx, group.y + dy] as Point };
  });
  const sealBoxes = seals.map(s => sealBox(s.at, sealWidth(s.group)));
  const landmarkPlaces = placeLandmarks(marks, size.x, size.y, [...reserved, ...sealBoxes]);
  const landmarkBoxes = marks.flatMap(mark => {
    const { size: drawn, side } = landmarkPlaces[mark.id];
    const r = drawn === 'full' ? half : drawn === 'small' ? MAP_LANDMARK_SMALL_ICON / 2 : 0;
    return r ? [{ left: mark.x - r, top: mark.y - r, right: mark.x + r, bottom: mark.y + r }, ...(side ? [nameBox(mark, side)] : [])] : [];
  });

  const zoomToGroup = (keys: string[]) => {
    const bounds = L.latLngBounds(keys.map(key => clusterByKey.get(key)!.pos));
    const zoom = Math.min(map.getMaxZoom(), Math.max(map.getZoom() + 1, map.getBoundsZoom(bounds, false, L.point(40, 40))));
    map.setView(bounds.getCenter(), zoom, { animate: !reduced });
  };
  return <>
    {ordered.map((spot, index) => {
      const place = landmarkPlaces[spot.id];
      // Its icon would cover a more important one at this zoom: left out rather than moved.
      if (place.size === 'none') return null;
      const key = `spot:${spot.id}`;
      // Keyed with the name too: Leaflet fixes the title at creation, and the language can change under the map.
      return <Marker key={`${key}|${spot.name}`} ref={marker => { if (marker) markers.current.set(key, marker); }} position={spot.pos} title={spot.name} zIndexOffset={selected === key ? SEAL_Z * 2 : SEAL_Z / 2 - index}
        icon={createLandmarkIcon(spot.name, spot.typeId, night, selected === key, place)}
        eventHandlers={onActivate(() => onSelect({ key, at: spot.pos }))} />;
    })}
    {seals.map(({ group, dx, dy, pos, at }, index) => {
      const activate = () => {
        if (group.keys.length === 1) return onSelect({ key: group.key, at: toLatLng(at) });
        // A merged seal is a new question: the sheet would go on answering the old one.
        onSelect(null);
        // Zooming replaces this marker: hand focus to whichever marker holds its biggest member afterwards.
        refocus.current = group.key;
        zoomToGroup(group.keys);
      };
      // Keyed by all its title says: Leaflet fixes the title when a marker is created, so a merge, a split or another count needs a new one.
      const hit = sealHit(sealBoxes[index], [...sealBoxes.filter((_, i) => i !== index), ...landmarkBoxes]);
      return <Marker key={`${group.keys.join('|')}|${group.label}|${group.count}`} ref={marker => { if (marker) for (const key of group.keys) markers.current.set(key, marker); }} position={pos} title={`${group.label} (${group.count})`}
        zIndexOffset={SEAL_Z} icon={createClusterIcon(group.count, group.label, group.keys.length === 1 && selected === group.key, dx, dy, hit)}
        eventHandlers={onActivate(activate)} />;
    })}
  </>;
}

/** Room kept around the tapped place when the map pans it clear of the sheet. */
const REVEAL_PAD = 48;
function RevealSelected({ selection, sheet, reduced }: { selection: Selection | null; sheet: React.RefObject<HTMLDivElement | null>; reduced: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (!selection) return;
    const reveal = () => {
      const panel = sheet.current;
      if (!panel) return;
      // offset* ignore the slide-in transform. A full-width sheet covers the bottom, otherwise the right.
      const size = map.getSize(), bottomSheet = panel.offsetWidth > size.x * .9;
      const right = bottomSheet ? 0 : size.x - panel.offsetLeft, bottom = bottomSheet ? size.y - panel.offsetTop : 0;
      // What stays visible; with less than a marker's touch box left there is nowhere worth panning to.
      const w = size.x - right, h = size.y - bottom;
      if (w < MAP_LANDMARK_HIT || h < MAP_LANDMARK_HIT) return;
      const x = Math.min(REVEAL_PAD, w / 2), y = Math.min(REVEAL_PAD, h / 2);
      map.panInside(selection.at, { paddingTopLeft: [x, y], paddingBottomRight: [right + x, bottom + y], animate: !reduced });
    };
    reveal();
    // Rotating or resizing lays the sheet out again, possibly over the place.
    map.on('resize', reveal);
    return () => { map.off('resize', reveal); };
  }, [selection, sheet, map, reduced]);
  return null;
}

export const ClusterMap: React.FC<ClusterMapProps> = ({ engine, night, paused }) => {
  const { lang, scope, filteredSpots, savedIds = [], toggleSaved, t } = engine;
  const volumeKey = scopeKey(scope);
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const systemReducedMotion = useReducedMotion();
  const reducedMotion = systemReducedMotion || paused;
  const [selection, setSelection] = useState<Selection | null>(null);
  const selectedKey = selection?.key ?? null;
  /** Whose marker gets focus when the sheet closes; the element itself may be redrawn or gone by then. */
  const returnTo = useRef<string | null>(null);
  // 切換行政區／分區時關閉面板。
  useEffect(() => {
    returnTo.current = null;
    setSelection(null);
  }, [volumeKey]);

  const mapTheme = night ? 'dark' : 'light';
  const palette = MAP_PALETTE[mapTheme];
  const panelRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const select = (next: Selection | null) => {
    // Cleared by a merged seal: focus goes to the zoomed markers instead.
    returnTo.current = next?.key ?? null;
    setSelection(next);
  };
  const closePanel = () => { setSelection(null); };
  useEffect(() => {
    // preventScroll: the sheet is still sliding in from below the clipped map.
    if (selectedKey) { panelRef.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true }); return; }
    const key = returnTo.current, root = rootRef.current, active = document.activeElement;
    // Never taken from a control outside the map.
    if (!key || !root || (active !== document.body && !root.contains(active))) return;
    const marker = markers.current.get(key)?.getElement();
    (marker?.isConnected ? marker : root.querySelector<HTMLElement>('.leaflet-container'))?.focus({ preventScroll: true });
  }, [selectedKey]);
  // On the document: a tap on plain text in the sheet or the header leaves focus on <body>, outside every React handler.
  useEffect(() => {
    if (!selectedKey) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as Element;
      if (event.key !== 'Escape' || (target !== document.body && !target.closest('.detail-view'))) return;
      // Capture phase and stopped: the volume must not close on the same key.
      event.preventDefault(); event.stopPropagation(); closePanel();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [selectedKey]);
  const geoJsonData = useMemo(
    () => scope?.kind === 'ward' ? WARD_BOUNDARIES[scope.id] ?? null : null,
    [scope]
  );
  const dynamicBounds = useMemo<L.LatLngBounds | null>(() => {
    if (!geoJsonData) return null;
    const bounds = L.geoJSON(geoJsonData).getBounds();
    return bounds.isValid() ? bounds : null;
  }, [geoJsonData]);

  const clusters = useMemo(() => buildMapClusters(filteredSpots, id => t(id, AREA_NAMES)), [filteredSpots, t]);
  const nearbyClusters = useMemo(() => clusters.filter(cluster => cluster.nearby), [clusters]);
  // Keep the Kyoto boundary, but do not dim legitimate nearby-city destinations.
  const outsideMask = useMemo(() => nearbyClusters.length ? null : createOutsideMask(geoJsonData), [geoJsonData, nearbyClusters.length]);

  const landmarks = useMemo(() => {
    return filteredSpots
      .filter(spot => SPOT_POSITIONS[spot.id] && !nearbyClusters.some(cluster => cluster.key === `spot:${spot.id}`))
      .map(spot => ({
        ...spot,
        pos: [SPOT_POSITIONS[spot.id].lat, SPOT_POSITIONS[spot.id].lng] as [number, number]
      }));
  }, [filteredSpots, nearbyClusters]);

  const selected = useMemo(() => {
    const cluster = clusters.find(c => c.key === selectedKey);
    if (cluster) return { title: cluster.label, spots: cluster.spots, count: cluster.spots.length };
    const spot = landmarks.find(l => `spot:${l.id}` === selectedKey);
    return spot ? { title: spot.name, spots: [spot], count: null } : null;
  }, [clusters, landmarks, selectedKey]);

  // 篩選後叢集消失時清除選取，避免空面板殘留。
  useEffect(() => {
    if (selectedKey && !selected) setSelection(null);
  }, [selectedKey, selected]);

  // Center map on average or default Kyoto
  const mapCenter = useMemo<[number, number]>(() => {
    if (clusters.length === 0) return [35.00, 135.74];
    const avgLat = clusters.reduce((s, c) => s + c.pos[0], 0) / clusters.length;
    const avgLng = clusters.reduce((s, c) => s + c.pos[1], 0) / clusters.length;
    return [avgLat, avgLng];
  }, [clusters]);

  const effectiveBounds = useMemo<L.LatLngBoundsExpression | null>(() => {
    if (dynamicBounds) {
      const bounds = L.latLngBounds(dynamicBounds.getSouthWest(), dynamicBounds.getNorthEast());
      nearbyClusters.forEach(cluster => bounds.extend(cluster.pos));
      return bounds;
    }
    if (clusters.length > 0) {
      const positions = [...clusters, ...landmarks];
      const lats = positions.map(c => c.pos[0]);
      const lngs = positions.map(c => c.pos[1]);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      return [[minLat - 0.003, minLng - 0.003], [maxLat + 0.003, maxLng + 0.003]];
    }
    return null;
  }, [dynamicBounds, clusters, landmarks, nearbyClusters]);

  // 日夜共用 OSM 圖磚；夜巡由 TileLayer className 套用 CSS 濾鏡轉暗
  const tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const attribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

  return (
    <div ref={rootRef} className="cluster-map" data-theme={mapTheme}>
      <div className="map-viewport">
        <MapContainer 
          center={mapCenter} 
          zoom={12.5} 
          zoomControl={false}
          attributionControl={false}
          style={{ height: '100%', width: '100%', background: palette.ground }}
        >
          {/* Top left: the sheet, the roller and the nearby note all take the bottom or the right. */}
          {/* No Leaflet prefix: with it the 14px credit does not fit a 320px screen. */}
          <AttributionControl position="topleft" prefix={false} />
          <TileLayer
            key={mapTheme}
            url={tileUrl}
            attribution={attribution}
            className={mapTheme === 'dark' ? 'map-tiles-night' : 'map-tiles-day'}
          />
          <MapController center={mapCenter} bounds={effectiveBounds} reduced={reducedMotion} />
          <MapControls center={mapCenter} bounds={effectiveBounds} reduced={reducedMotion} t={t} />
          
          {outsideMask && (
            <GeoJSON key={`mask-${volumeKey}`} data={outsideMask} interactive={false}
              style={{ className: 'ward-outside-mask', stroke: false, fillColor: palette.mask, fillOpacity: palette.maskOpacity, fillRule: 'evenodd' }} />
          )}
          {geoJsonData && <>
            <GeoJSON key={`halo-${volumeKey}`} data={geoJsonData} interactive={false}
              style={{ className: 'ward-boundary-halo', color: palette.halo, weight: 7, opacity: 0.3, fill: false }} />
            <GeoJSON key={`line-${volumeKey}`} data={geoJsonData} interactive={false}
              style={{ className: 'ward-boundary-line', color: palette.line, weight: 1.5, opacity: 0.95, fill: false }} />
          </>}

          <MapMarkers clusters={clusters} landmarks={landmarks} geometry={geoJsonData} selected={selectedKey}
            night={night} reduced={reducedMotion} t={t} markers={markers} onSelect={select} />
          <RevealSelected selection={selection} sheet={panelRef} reduced={reducedMotion} />
        </MapContainer>

        {nearbyClusters.length > 0 && <div className="nearby-map-note" role="note">{t('nearby_map_note')}</div>}
        {clusters.length === 0 && (
          <div className="map-empty-layer">
            <div className="map-empty ui-muted">{scope?.kind === 'saved' && scope.ids.length === 0 ? t('saved_empty') : t('empty_msg')}</div>
          </div>
        )}
      </div>

      <AnimatePresence>
        {selected && (
          <motion.div 
            initial={reducedMotion ? false : { y: '100%' }}
            animate={{ y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { y: '100%' }}
            transition={reducedMotion ? { duration: 0 } : { type: 'spring', damping: 25, stiffness: 200 }}
            ref={panelRef} className="map-sheet" role="dialog" aria-modal="false" aria-labelledby="map-sheet-title"
          >
            <div className="map-sheet-heading">
               <div className="map-sheet-title">
                 <MapPin size={18} />
                 <h3 id="map-sheet-title">{selected.title}{selected.count !== null && <small> ({selected.count})</small>}</h3>
               </div>
               <button type="button" onClick={closePanel} className="ui-button">
                 {t('btn_back_map')} <ChevronDown size={14} />
               </button>
            </div>
            
            {/* Keyed: another marker swaps the content, which starts from its top. */}
            <div className="map-sheet-body" key={selectedKey}>
              {selected.spots.map(spot => <SpotCard key={spot.id} spot={spot} lang={lang} t={t}
                saved={savedSet.has(spot.id)} onToggleSave={toggleSaved} />)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
