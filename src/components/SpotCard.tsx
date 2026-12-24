/**
 * @layer UI / SpotCard（景點卡片）
 * @module SpotCard
 *
 * 本元件負責單一 FlatSpot 的視覺渲染，採用「京都漆藝」風格設計。
 * 單點導航連結由 `src/lib/google-maps.ts` 的 `buildGoogleMapsUrl` 組裝並由本檔再匯出
 * （與收藏卷多站路線共用同一套查詢片段規則，ADR 0005、0038）。
 *
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Query Assembly System — 組裝流程
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * SSOT 原則：所有關鍵字組裝以 spot.jaName (JA locale name) 為唯一事實來源。
 *
 * Step 1 — Query 組裝：
 *   以 spot.jaName（JA locale name）為主詞，
 *   附加行政區日文名稱（wardJa）與「京都」為地域錨點。
 *   格式：{JA名稱}+{行政區日文}+京都；周邊跨市景點改用 {JA名稱}+{市}+{府縣}。
 *
 * Step 2 — URL 組裝：
 *   所有參數經 encodeURIComponent 處理後以 + 串接。
 *   固定使用 maps/search/?api=1&query=...
 *   ⚠️ 禁止使用 maps/dir/（點對點導航端點）
 *
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * 金銀圖紋與文庫條目共用呈現。
 *
 * SSOT 原則與禁則
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * - 禁止在本元件硬編碼任何標籤字串，一律透過 TAG_REGISTRY 查詢
 * - 禁止使用 maps/dir/ 端點
 * - reservationRequired badge 以 spot.reservationRequired 布林值為唯一判斷基準
 *   禁止用 tagIds 字串替代此欄位
 * - 一律附 Google Maps 導航連結（buildGoogleMapsUrl）
 */
import React, { useCallback, useEffect, useRef } from 'react';
import { animate } from 'motion/react';
import { ArrowDown, ArrowUp, Bookmark, Navigation } from 'lucide-react';
import { cardPose, createFrameGate, movedPastSlop, wantsPress, wantsTilt } from '../lib/card-fx';
import { buildGoogleMapsUrl } from '../lib/google-maps';
import { MakieIcon } from './MakieIcon';
import { typeMotifs } from '../lib/makie-icons';
import { FlatSpot, Lang } from '../types';
import { WARD_NAMES, AREA_NAMES, TYPE_NAMES } from '../data/index';
import { TAG_REGISTRY } from '../data/tags';
import { getSpotLocation } from '../data/municipalities';

export { buildGoogleMapsUrl };

interface SpotCardProps {
  spot: FlatSpot;
  lang: Lang;
  t: (key: string, dict?: Record<string, { zh: string; ja: string }>) => string;
  activeTag?: string | null;
  /** In a tag volume, that tag: it is on every card, so it is not a way out. */
  scopeTag?: string;
  /** Opens one of the card's tags across Kyoto; without it (the map panel) tags are plain labels. */
  onOpenTag?: (tagId: string, spotId: string) => void;
  /** In a ward's volume, that ward: the title already says it, so the card leaves it out. */
  volumeWard?: string;
  /** Whether the area line tells the cards of this volume apart. */
  showArea?: boolean;
  /** Whether this spot is in the reader's saved itinerary ("栞"). */
  saved?: boolean;
  /** Toggles this spot in the saved itinerary. */
  onToggleSave?: (spotId: string) => void;
  /** 0-based position within its day, when displayed in the unfiltered saved volume. */
  orderIndex?: number;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  /** The day a step up or down would put it in, when it stands at the edge of its own. */
  upDay?: string;
  downDay?: string;
  onMove?: (spotId: string, delta: -1 | 1) => void;
}

/** The app's own reduced-motion switch (data attribute on the app root) or the system setting. */
function reducedMotionNow(el: Element): boolean {
  return Boolean(el.closest('[data-reduced-motion="true"]')) || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const setTilt = (el: HTMLElement, rx: number, ry: number) => {
  el.style.setProperty('--tilt-x', `${rx.toFixed(2)}deg`);
  el.style.setProperty('--tilt-y', `${ry.toFixed(2)}deg`);
};
const setGlow = (el: HTMLElement, gx: number, gy: number) => {
  el.style.setProperty('--glow-x', `${gx.toFixed(1)}%`);
  el.style.setProperty('--glow-y', `${gy.toFixed(1)}%`);
};
const poseAt = (el: HTMLElement, clientX: number, clientY: number) => {
  const r = el.getBoundingClientRect();
  return cardPose({ x: clientX - r.left, y: clientY - r.top, width: r.width, height: r.height });
};

/**
 * Tilt and gloss for one card, driven by events only: CSS variables are written at most once per frame
 * while a mouse is over the card, and nothing runs when it is not. The return to rest is a short `motion` spring.
 * Touch gets a press (a small dip and a gloss under the finger) that is dropped the moment the touch becomes a scroll.
 */
function useCardFx() {
  const s = useRef<{ gate: ReturnType<typeof createFrameGate> | null; stop?: () => void; rx: number; ry: number; timer: number; end: number; x0: number; y0: number }>(
    { gate: null, rx: 0, ry: 0, timer: 0, end: 0, x0: 0, y0: 0 });
  const clearPress = (el: HTMLElement) => {
    const st = s.current;
    window.clearTimeout(st.timer);
    el.removeAttribute('data-pressed');
    window.clearTimeout(st.end);
    st.end = window.setTimeout(() => { if (!el.hasAttribute('data-pressed')) el.removeAttribute('data-fx'); }, 450);
  };
  const onPointerEnter = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const el = e.currentTarget, st = s.current;
    if (!wantsTilt(e.pointerType, reducedMotionNow(el))) return;
    st.stop?.(); st.stop = undefined;
    st.gate ??= createFrameGate(cb => requestAnimationFrame(cb), id => cancelAnimationFrame(id));
    el.setAttribute('data-fx', 'mouse');
  }, []);
  const onPointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const el = e.currentTarget, st = s.current;
    if (e.pointerType === 'touch') {
      if (el.hasAttribute('data-pressed') || st.timer) {
        if (movedPastSlop(e.clientX - st.x0, e.clientY - st.y0)) clearPress(el);
      }
      return;
    }
    if (el.getAttribute('data-fx') !== 'mouse' || !st.gate) return;
    const { clientX, clientY } = e;
    st.gate.push(() => {
      const p = poseAt(el, clientX, clientY);
      st.rx = p.rotateX; st.ry = p.rotateY;
      setTilt(el, p.rotateX, p.rotateY); setGlow(el, p.glowX, p.glowY);
    });
  }, []);
  const onPointerLeave = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const el = e.currentTarget, st = s.current;
    if (el.getAttribute('data-fx') !== 'mouse') return;
    st.gate?.cancel();
    const { rx, ry } = st;
    const controls = animate(1, 0, {
      type: 'spring', stiffness: 260, damping: 20,
      onUpdate: v => setTilt(el, rx * v, ry * v),
      onComplete: () => { el.removeAttribute('data-fx'); st.stop = undefined; },
    });
    st.stop = () => controls.stop();
  }, []);
  const onPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const el = e.currentTarget, st = s.current;
    if (!wantsPress(e.pointerType, reducedMotionNow(el))) return;
    const p = poseAt(el, e.clientX, e.clientY);
    setGlow(el, p.glowX, p.glowY);
    st.x0 = e.clientX; st.y0 = e.clientY;
    window.clearTimeout(st.timer); window.clearTimeout(st.end);
    // Wait a beat so a swipe that starts on a card never flashes the press.
    st.timer = window.setTimeout(() => { st.timer = 0; el.setAttribute('data-fx', 'touch'); el.setAttribute('data-pressed', ''); }, 70);
  }, []);
  const onPointerUp = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') clearPress(e.currentTarget);
  }, []);
  useEffect(() => () => { const st = s.current; st.stop?.(); st.gate?.cancel(); window.clearTimeout(st.timer); window.clearTimeout(st.end); }, []);
  return { onPointerEnter, onPointerLeave, onPointerMove, onPointerDown, onPointerUp, onPointerCancel: onPointerUp };
}

export const SpotCard = React.memo(function SpotCard({
  spot, lang, t, activeTag, scopeTag, volumeWard, showArea = true, onOpenTag, saved = false, onToggleSave, orderIndex, canMoveUp = false, canMoveDown = false, upDay, downDay, onMove,
}: SpotCardProps) {
  const location = getSpotLocation(spot);
  const area = location.isNearby ? t('nearby_trip') : t(spot.areaId, AREA_NAMES);
  const ward = location.isNearby ? `${location.prefecture[lang]} · ${location.city[lang]}` : t(spot.wardId, WARD_NAMES);
  const tags = spot.tagIds?.length
    ? spot.tagIds.map(id => ({ id, label: TAG_REGISTRY[id]?.label[lang] ?? id }))
    : spot.tags.split(',').filter(Boolean).map(label => ({ id: label, label: label.trim() }));
  const fx = useCardFx();
  const hasOrder = orderIndex !== undefined && onMove !== undefined;
  // At the edge of its day a step lands in the neighbouring day, and the control says which.
  const moveLabel = (day: string | undefined, key: string) => t(day ? 'saved_move_to_day' : key).replace('{name}', spot.name).replace('{day}', day ?? '');
  const inVolumeWard = !location.isNearby && spot.wardId === volumeWard;
  const place = [showArea && area, !inVolumeWard && ward].filter(Boolean).join(' · ');
  const mapLabel = t('btn_map_spot').replace('{name}', spot.name);
  const saveLabel = (saved ? t('save_remove_spot') : t('save_add_spot')).replace('{name}', spot.name);
  return <article className="spot-entry" aria-label={spot.name} data-spot-id={spot.id}
    data-saved={saved ? 'true' : 'false'} data-saved-order={hasOrder ? orderIndex + 1 : undefined} {...fx}>
    {(place || hasOrder) && (
      <div className="spot-place">
        {hasOrder && <span className="spot-order-badge">{t('saved_order_label').replace('{n}', String(orderIndex + 1))}</span>}
        {place && <span>{place}</span>}
      </div>
    )}
    <div className="spot-title">
    <h3><MakieIcon motif={typeMotifs[spot.typeId] ?? 'all'} /><span>{spot.name}</span></h3>
    <div className="spot-actions">
      {onToggleSave && (
        <button type="button" className="spot-save-button" aria-pressed={saved} aria-label={saveLabel} title={saveLabel}
          data-saved={saved ? 'true' : 'false'} onClick={() => onToggleSave(spot.id)}>
          <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      )}
      <a className="spot-navigation" href={buildGoogleMapsUrl(spot)} target="_blank" rel="noopener noreferrer" aria-label={mapLabel} title={mapLabel}>
        <Navigation size={18} aria-hidden="true" /><span aria-hidden="true">↗</span>
      </a>
    </div>
    </div>
    <p className="spot-description">{spot.desc}</p>
    <div className="spot-tags">
      <span className="spot-kind">{t(spot.typeId, TYPE_NAMES)}</span>
      {spot.reservationRequired && <span className="reservation">{t('reservation')}</span>}
      {tags.map(tag => onOpenTag && tag.id !== scopeTag && TAG_REGISTRY[tag.id]
        ? <button key={tag.id} type="button" data-tag-id={tag.id} data-active={activeTag === tag.id}
            aria-label={`${tag.label}・${t('scope_all_kyoto')}`} onClick={() => onOpenTag(tag.id, spot.id)}>{tag.label}</button>
        : <span key={tag.id} data-active={activeTag === tag.id || tag.id === scopeTag}>{tag.label}</span>)}
    </div>
    {hasOrder && (
      <div className="spot-order-controls">
        <button type="button" className="ui-button spot-move-button" data-move="up" disabled={!canMoveUp}
          aria-label={moveLabel(upDay, 'saved_move_up_spot')} onClick={() => onMove(spot.id, -1)}>
          <ArrowUp size={15} aria-hidden="true" /><span>{t('saved_move_up')}</span>
        </button>
        <button type="button" className="ui-button spot-move-button" data-move="down" disabled={!canMoveDown}
          aria-label={moveLabel(downDay, 'saved_move_down_spot')} onClick={() => onMove(spot.id, 1)}>
          <ArrowDown size={15} aria-hidden="true" /><span>{t('saved_move_down')}</span>
        </button>
      </div>
    )}
  </article>;
});
