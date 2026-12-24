/**
 * The one reading view for every list of spots (ADR 0032): a ward's volume, one tag across Kyoto,
 * or the reader's saved itinerary ("栞", ADR 0038).
 * Guidance is by tabs and cards only: type tabs → tag chips → cards, with a list/map switch below.
 * Filtering lives in useKyotoEngine; this component only narrows the tag chips to the groups a type
 * allows (TYPE_TAG_GROUP_MAP in src/data/type-tag-groups.ts) and drops a tag the new type cannot have.
 */
import React, { useRef, useMemo, useState, useCallback, useSyncExternalStore } from 'react';

import { loadAllSchemasSync } from '../data/spots-loader';
import { wardHasAreas } from '../lib/spot-order';
import { toChineseNumerals } from '../lib/numerals';
import { addSavedDay, groupByDay, moveSavedDayStart, moveSavedSpot, removeSavedDay, type SavedDays } from '../lib/saved-spots';
import { motion, useIsPresent, useReducedMotion } from 'motion/react';
import { listMotion } from '../lib/card-fx';
import { firstBatchSize, renderCount, nextUnlocked } from '../lib/batch-render';
import { ArrowDown, ArrowUp, Bookmark, ChevronLeft, List, Filter, Map, Navigation, Plus, X } from 'lucide-react';
import { useKyotoEngine } from '../hooks/useKyotoEngine';
import { mapStaysWhileLoading } from '../lib/map-mount';
import { TYPES, TYPE_NAMES, WARD_NAMES, getWardStats } from '../data/index';
import { ALL_TYPES, scopeKey, type SpotScope } from '../lib/spot-scope';
import { DEFAULT_NAV_MODE, navModeLabelKey } from '../lib/nav-modes';
import { buildGoogleMapsRoute, GOOGLE_MAPS_MAX_ROUTE_STOPS, GOOGLE_MAPS_MIN_ROUTE_STOPS, GOOGLE_MAPS_MOBILE_BROWSER_MAX_ROUTE_STOPS } from '../lib/google-maps';
import { INITIAL_HEADER_SCROLL, stepHeaderCollapse, watchLowWindow, isLowWindow, type HeaderScrollState } from '../lib/header-collapse';
import type { Lang } from '../types';

const WARD_STATS = getWardStats();
import { SpotCard } from './SpotCard';
import { ScrollRoller } from './ScrollRoller';
import { BunkoTools } from './BunkoTools';
import { MakieIcon } from './MakieIcon';
import { typeMotifs } from '../lib/makie-icons';
import type { BunkoPreferences } from './BunkoEntrance';
import { CoverArt } from './CoverArt';
import { FilterRow, TagSelector } from './TagSelector';
import { TAG_REGISTRY } from '../data/tags';
import { TYPE_TAG_GROUP_MAP, DEFAULT_TAG_GROUPS } from '../data/type-tag-groups';
import { takeUnrollOrigin, unrollKeyframes, UNROLL_MS, VOLUME_FADE_MS, type UnrollOrigin } from '../lib/unroll';
import { volumeFoil, type FoilEdge } from '../lib/volume-foil';

const ClusterMap = React.lazy(() =>
  import('./ClusterMap').then(module => ({ default: module.ClusterMap }))
);

export function volumeTitle(
  scope: SpotScope,
  lang: Lang,
  t: (key: string, dict?: Record<string, Partial<Record<Lang, string>>>) => string
): string {
  if (scope.kind === 'ward') return t(scope.id, WARD_NAMES);
  if (scope.kind === 'tag') return TAG_REGISTRY[scope.id]?.label[lang] ?? scope.id;
  return t('saved_title');
}

/** 「開路線」 for one stretch of 栞 (the whole list, or one day of it), with what the reader should know about it. */
function SavedRoute({ spots, t, day }: {
  spots: Parameters<typeof buildGoogleMapsRoute>[0];
  t: ReturnType<typeof useKyotoEngine>['t'];
  /** The day's name, once the list is split. */
  day?: string;
}) {
  const route = buildGoogleMapsRoute(spots);
  const label = day ? t('saved_day_route_aria').replace('{day}', day) : undefined;
  return <div className="saved-route-bar" data-route-truncated={route ? String(route.truncated) : 'false'}
    data-route-included={route ? route.includedCount : 0}>
    {route ? (
      <a className="ui-button saved-route-button" href={route.url} target="_blank" rel="noopener noreferrer" aria-label={label}>
        <Navigation size={16} aria-hidden="true" />
        <span>{t('saved_open_route')}</span>
        <span aria-hidden="true">↗</span>
      </a>
    ) : (
      <button type="button" className="ui-button saved-route-button" disabled aria-label={label}>
        <Navigation size={16} aria-hidden="true" />
        <span>{t('saved_open_route')}</span>
      </button>
    )}
    {route?.truncated && (
      <p className="saved-route-note" role="status">
        {t('saved_route_truncated')
          .replaceAll('{max}', String(GOOGLE_MAPS_MAX_ROUTE_STOPS))
          .replace('{total}', String(route.totalCount))}
      </p>
    )}
    {route && route.includedCount > GOOGLE_MAPS_MOBILE_BROWSER_MAX_ROUTE_STOPS && (
      <p className="saved-route-note" data-route-note="mobile">
        {t('saved_route_mobile_note').replace('{n}', String(GOOGLE_MAPS_MOBILE_BROWSER_MAX_ROUTE_STOPS))}
      </p>
    )}
    {!route && spots.length === 1 && (
      <p className="saved-route-note">
        {t(day ? 'saved_day_route_min' : 'saved_route_min').replace('{min}', String(GOOGLE_MAPS_MIN_ROUTE_STOPS))}
      </p>
    )}
  </div>;
}

function VolumeFoil({ edge }: { edge: FoilEdge }) {
  const { height, clouds } = volumeFoil[edge];
  return <svg className="volume-foil" data-edge={edge} aria-hidden="true" focusable="false" height={height}>
    {clouds.map(({ position, dust, cut, large }) =>
      <svg key={position} className="volume-foil-cloud" x={`${position}%`} width="1" height={height}>
        <path className="volume-foil-dust" d={dust} />
        <path className="volume-foil-cut" d={cut} />
        <path className="volume-foil-large" d={large} />
      </svg>)}
  </svg>;
}

interface DetailViewProps {
  engine: ReturnType<typeof useKyotoEngine>;
  preferences: BunkoPreferences;
  onPreferencesChange: (value: BunkoPreferences) => void;
  onEntryComplete: () => void;
}

/**
 * A scrap of the volume's paper, foil and roller, painted under the page from the start and never seen. The first time a browser
 * paints each kind of gradient, blend and mask it builds a GPU pipeline for it (about 0.4 s in all, in the GPU process), and
 * that froze the first unroll. Here it happens while the cabinet is still loading. It wears the volume's own classes, so it follows them.
 */
export const VolumePaintWarmup = () => <div inert className="volume-paint-warmup" aria-hidden="true">
  <div className="volume-hasso" />
  <header className="detail-header" />
  <div className="detail-content"><div className="spot-grid"><VolumeFoil edge="head" /></div></div>
  <ScrollRoller />
</div>;

export const DetailView: React.FC<DetailViewProps> = ({ engine, preferences, onPreferencesChange, onEntryComplete }) => {
  const {
    lang, mode = DEFAULT_NAV_MODE, scope, origin, activeType, isLoading, activeTag, setActiveTag, localTags, tagCounts,
    t, toggleLang, goBack, openTag, openSaved, savedIds = [], savedDays = [[]], toggleSaved, editSaved,
    returnChip, chipReturned, filteredSpots, typeCounts, activeWard, wardCounts = [], chooseWard,
  } = engine;
  const volumeKey = scopeKey(scope);
  /** The last volume whose spots were all in. */
  const loadedVolume = useRef<string | null>(null);
  if (!isLoading) loadedVolume.current = volumeKey;
  const isPresent = useIsPresent();
  const systemReducedMotion = useReducedMotion();
  const reduceMotion = Boolean(preferences.paused || systemReducedMotion);
  const list = listMotion(filteredSpots.length, reduceMotion);
  const [viewMode, setViewMode] = useState<'card' | 'map'>('card');
  const scrollRef = useRef<HTMLDivElement>(null);
  const collapsibleRef = useRef<HTMLDivElement>(null);
  const expandedCollapsibleHeight = useRef(0);
  const viewRef = useRef<HTMLDivElement>(null), hassoRef = useRef<HTMLDivElement>(null), tailRef = useRef<HTMLDivElement>(null);
  const coverWordsRef = useRef<HTMLDivElement>(null), switchRef = useRef<HTMLElement>(null);

  const collapseResetKey = `${volumeKey}|${activeWard ?? ''}|${activeType}|${activeTag ?? ''}|${viewMode}`;
  const [collapseState, setCollapseState] = useState<{ key: string; scroll: HeaderScrollState }>({
    key: collapseResetKey,
    scroll: INITIAL_HEADER_SCROLL,
  });
  if (collapseState.key !== collapseResetKey) {
    setCollapseState({ key: collapseResetKey, scroll: INITIAL_HEADER_SCROLL });
  }
  const lowWindow = useSyncExternalStore(watchLowWindow, isLowWindow);
  // On a low window the map has no room under the full header: it folds as it does when the list is scrolled.
  const mapCollapsed = viewMode === 'map' && lowWindow;
  const headerCollapsed = mapCollapsed || (viewMode === 'card' && collapseState.key === collapseResetKey && collapseState.scroll.collapsed);

  const expandHeader = useCallback(() => {
    setCollapseState(prev => prev.scroll.collapsed
      ? { key: prev.key, scroll: { ...prev.scroll, collapsed: false, travel: 0 } }
      : prev);
  }, []);

  const handleListScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
    if (viewMode !== 'card') return;
    const el = event.currentTarget;
    const measured = collapsibleRef.current?.offsetHeight ?? 0;
    if (!headerCollapsed && measured > 0) expandedCollapsibleHeight.current = measured;
    const collapsibleHeight = expandedCollapsibleHeight.current || measured;
    setCollapseState(prev => {
      if (prev.key !== collapseResetKey) return prev;
      const next = stepHeaderCollapse(prev.scroll, {
        scrollTop: el.scrollTop,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        collapsibleHeight,
      });
      return next === prev.scroll ? prev : { key: prev.key, scroll: next };
    });
  }, [viewMode, headerCollapsed, collapseResetKey]);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const isSavedVolume = scope?.kind === 'saved';
  const savedEmpty = isSavedVolume && scope.ids.length === 0;
  const canReorder = isSavedVolume && !activeWard && activeType === ALL_TYPES && !activeTag && Boolean(editSaved);
  const splitDays = isSavedVolume && savedDays.length > 1;
  const dayName = useCallback((day: number) =>
    t('saved_day').replace('{n}', toChineseNumerals(day + 1)), [t]);

  // Keyboard focus follows what the reader just moved, added or removed: the first of these still able to take it.
  const pendingFocus = useRef<string[] | null>(null);
  const [announcement, setAnnouncement] = useState('');
  /** Tells a screen reader where a spot went when it changed days: the pressed control may read the same as before. */
  const announceMoved = useCallback((spotId: string | undefined, day: number) => {
    const name = filteredSpots.find(spot => spot.id === spotId)?.name;
    setAnnouncement(name ? t('saved_moved').replace('{name}', name).replace('{day}', dayName(day)) : '');
  }, [filteredSpots, t, dayName]);
  const changeSaved = useCallback((edit: (days: SavedDays) => SavedDays, focus: string[]) => {
    pendingFocus.current = focus;
    editSaved?.(edit);
  }, [editSaved]);
  const handleMoveSaved = useCallback((spotId: string, delta: -1 | 1) => {
    const dirs = delta < 0 ? ['up', 'down'] : ['down', 'up'];
    const dayOf = (days: SavedDays) => days.findIndex(day => day.includes(spotId));
    const to = dayOf(moveSavedSpot(savedDays, spotId, delta));
    announceMoved(to === dayOf(savedDays) ? undefined : spotId, to);
    changeSaved(days => moveSavedSpot(days, spotId, delta), [
      ...dirs.map(dir => `[data-spot-id="${spotId}"] button[data-move="${dir}"]`), `[data-spot-id="${spotId}"] .spot-save-button`,
    ]);
  }, [changeSaved, savedDays, announceMoved]);
  const dayControl = (day: number, action: 'up' | 'down' | 'remove') => `[data-day="${day}"] [data-day-action="${action}"]`;
  /** One step of a day's start: up takes the last spot of the day before, down hands its own first one back. */
  const moveDayStart = (day: number, delta: -1 | 1) => {
    announceMoved(delta < 0 ? savedDays[day - 1].at(-1) : savedDays[day][0], delta < 0 ? day : day - 1);
    changeSaved(days => moveSavedDayStart(days, day, delta),
      (delta < 0 ? ['up', 'down'] as const : ['down', 'up'] as const).map(action => dayControl(day, action)));
  };

  React.useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    for (const selector of pending) {
      const target = viewRef.current?.querySelector<HTMLButtonElement>(selector);
      if (!target || target.disabled) continue;
      target.focus();
      target.scrollIntoView({ block: 'nearest' });
      return;
    }
  }, [savedDays]);

  // Consume the hand-off after commit. Keep it for a replayed layout effect (e.g. StrictMode's mount check).
  const entryRef = useRef<{ key: string; from: UnrollOrigin | null; first: boolean; settled: boolean } | null>(null);
  React.useLayoutEffect(() => {
    if (!isPresent) return;
    const previous = entryRef.current;
    const entry = previous?.key === volumeKey
      ? previous : { key: volumeKey, from: takeUnrollOrigin(), first: !previous, settled: false };
    entryRef.current = entry;
    if (entry.settled) return;

    const [view, hasso, tail] = [viewRef.current, hassoRef.current, tailRef.current];
    const animations: Animation[] = [];
    const roll = entry.from?.picture;
    // A scope change within this view has no home beneath it to reveal through the clip.
    if (entry.first && !reduceMotion && view && typeof view.animate === 'function') {
      const frames = entry.from && hasso && tail && unrollKeyframes(entry.from,
        view.getBoundingClientRect(), hasso.getBoundingClientRect(), tail.getBoundingClientRect());
      if (frames && hasso && tail && window.CSS?.supports('clip-path', frames.clip[0].clipPath)) {
        animations.push(view.animate(frames.clip, UNROLL_MS));
        animations.push(hasso.animate(frames.head, UNROLL_MS), tail.animate(frames.tail, UNROLL_MS));
        if (roll) {
          roll.className = 'volume-roll';
          view.after(roll); // beside the volume: inside, the clip would cut the roll's round ends
          animations.push(roll.animate(frames.roll, UNROLL_MS));
        }
        for (const words of [coverWordsRef.current, scrollRef.current, switchRef.current]) {
          if (words) animations.push(words.animate(frames.words, UNROLL_MS));
        }
      } else {
        animations.push(view.animate([{ opacity: 0 }, { opacity: 1 }], VOLUME_FADE_MS));
      }
    }

    let disposed = false;
    const complete = () => {
      if (disposed) return;
      entry.settled = true;
      roll?.remove();
      onEntryComplete();
    };
    if (animations.length) {
      // The home stays mounted under the volume until the last animation finishes, even if playback is paused.
      void Promise.allSettled(animations.map(animation => animation.finished)).then(complete);
    } else {
      complete();
    }
    return () => {
      disposed = true;

      animations.forEach(animation => animation.cancel());
      roll?.remove();
    };
  }, [isPresent, onEntryComplete, volumeKey, reduceMotion]);

  const volumeWard = scope?.kind === 'ward' ? scope.id : undefined;
  const showArea = useMemo(() => !volumeWard || wardHasAreas(loadAllSchemasSync(), volumeWard), [volumeWard]);

  // A long list mounts the first screens at once and the rest one batch per frame.
  // Keyed on scope+filters (not array identity) so reordering/unsaving inside a 30+ item 栞 never unmounts cards.
  const total = filteredSpots.length;
  const listKey = `${volumeKey}|${activeWard ?? ''}|${activeType}|${activeTag ?? ''}`;
  const [unlock, setUnlock] = useState({ key: listKey, count: 0 });
  if (unlock.key !== listKey) setUnlock({ key: listKey, count: 0 });
  const unlocked = unlock.key === listKey ? unlock.count : 0;
  const shown = renderCount(total, unlocked, firstBatchSize(window.innerWidth, window.innerHeight));
  React.useEffect(() => {
    if (shown >= total) return;
    const id = requestAnimationFrame(() => setUnlock(u => u.key === listKey ? { key: u.key, count: nextUnlocked(total, shown) } : u));
    return () => cancelAnimationFrame(id);
  }, [shown, total, listKey]);

  const allowedGroups = TYPE_TAG_GROUP_MAP[activeType] ?? DEFAULT_TAG_GROUPS;
  const visibleLocalTags = useMemo(() => localTags.filter(id => {
    const meta = TAG_REGISTRY[id];
    return meta && allowedGroups.includes(meta.group);
  }), [localTags, allowedGroups]);

  // Reset scroll to top only when switching volumes or changing filters (not when unsaving/reordering inside 栞).
  React.useLayoutEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeWard, activeType, volumeKey, activeTag]);

  // Clear an incompatible tag selection before painting an empty list.
  React.useLayoutEffect(() => {
    if (!isLoading && activeTag && !visibleLocalTags.includes(activeTag)) setActiveTag(null);
  }, [activeType, volumeKey, activeTag, isLoading, setActiveTag, visibleLocalTags]);

  // Each new volume puts focus on its title; a volume coming back from a tag volume puts it on the chip instead.
  const titleRef = useRef<HTMLHeadingElement>(null);
  const focusedVolume = useRef('');
  React.useEffect(() => {
    if (returnChip || focusedVolume.current === volumeKey) return;
    focusedVolume.current = volumeKey;
    titleRef.current?.focus();
  }, [volumeKey, returnChip]);
  React.useEffect(() => {
    if (!returnChip || isLoading) return;
    // On the map there are no chips to return to: the title takes focus instead.
    if (viewMode !== 'card') { chipReturned(); return; }
    const chip = scrollRef.current?.querySelector<HTMLElement>(`[data-spot-id="${returnChip.spotId}"] [data-tag-id="${returnChip.tagId}"]`);
    if (chip) { focusedVolume.current = volumeKey; chip.focus(); chipReturned(); }
    // The card is gone (every batch is in and it is not there): the title takes focus instead.
    else if (shown >= total) chipReturned();
  }, [returnChip, isLoading, viewMode, shown, total, volumeKey, chipReturned]);
  // A card's tag opens that tag across Kyoto; the chip is remembered so 「歸、」 can return to it.
  const openCardTag = React.useCallback((tagId: string, spotId: string) => {
    openTag(tagId, { spotId, tagId });
  }, [openTag]);
  // Escape closes the scroll as it closes the cabinet; a panel that handles Escape itself stops it first.
  const onEscape = (event: React.KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || (event.target as HTMLElement).closest('input, textarea, select')) return;
    goBack();
  };
  const addDayButton = canReorder && (
    <button type="button" className="ui-button saved-add-day" data-action="add-day" disabled={!savedDays.at(-1)?.length}
      onClick={() => changeSaved(addSavedDay, [dayControl(savedDays.length, 'up')])}>
      <Plus size={16} aria-hidden="true" />{t('saved_add_day').replace('{day}', dayName(savedDays.length))}
    </button>
  );
  const card = (spot: typeof filteredSpots[number], order?: { index: number; day: number; size: number }) =>
    <SpotCard key={spot.id} spot={spot} lang={lang} t={t} activeTag={activeTag}
      scopeTag={scope?.kind === 'tag' ? scope.id : undefined} onOpenTag={openCardTag}
      volumeWard={volumeWard} showArea={showArea}
      saved={savedSet.has(spot.id)} onToggleSave={toggleSaved}
      orderIndex={order?.index}
      canMoveUp={order && (order.index > 0 || order.day > 0)}
      canMoveDown={order && (order.index < order.size - 1 || order.day < savedDays.length - 1)}
      upDay={order && order.index === 0 && order.day > 0 ? dayName(order.day - 1) : undefined}
      downDay={order && order.index === order.size - 1 && order.day < savedDays.length - 1 ? dayName(order.day + 1) : undefined}
      onMove={order ? handleMoveSaved : undefined} />;
  /** A split 栞 puts a heading before each day, in the same grid as the cards, within the batch mounted so far. */
  const dayCards = () => {
    const nodes: React.ReactNode[] = [];
    let mounted = 0;
    for (const [day, spots] of groupByDay(savedDays, filteredSpots).entries()) {
      // Under a filter a day with nothing to show has no heading.
      if (!spots.length && !canReorder) continue;
      const name = dayName(day);
      nodes.push(<div key={`day-${day}`} className="saved-day" data-day={day}>
        <div className="saved-day-heading">
          <h3>{name}</h3>
          {day > 0 && canReorder && <div className="spot-order-controls">
            <button type="button" className="ui-button spot-move-button" data-day-action="up" disabled={!savedDays[day - 1].length}
              aria-label={t('saved_day_up_aria').replaceAll('{day}', name)}
              onClick={() => moveDayStart(day, -1)}>
              <ArrowUp size={15} aria-hidden="true" /><span>{t('saved_move_up')}</span>
            </button>
            <button type="button" className="ui-button spot-move-button" data-day-action="down" disabled={!savedDays[day].length}
              aria-label={t('saved_day_down_aria').replaceAll('{day}', name)}
              onClick={() => moveDayStart(day, 1)}>
              <ArrowDown size={15} aria-hidden="true" /><span>{t('saved_move_down')}</span>
            </button>
            <button type="button" className="ui-button spot-move-button" data-day-action="remove"
              aria-label={t('saved_remove_day_aria').replace('{day}', name).replace('{prev}', dayName(day - 1))}
              onClick={() => changeSaved(days => removeSavedDay(days, day), [dayControl(day - 1, 'remove'), dayControl(day, 'remove'), '[data-action="add-day"]'])}>
              <X size={15} aria-hidden="true" /><span>{t('saved_remove_day')}</span>
            </button>
          </div>}
        </div>
        {spots.length > 0 ? <SavedRoute spots={spots} t={t} day={name} /> : <p className="saved-route-note">{t('saved_day_empty')}</p>}
      </div>);
      spots.slice(0, shown - mounted).forEach((spot, index) =>
        nodes.push(card(spot, canReorder ? { index, day, size: spots.length } : undefined)));
      mounted += spots.length;
      if (mounted >= shown && shown < total) break;
    }
    return nodes;
  };
  const cards = splitDays ? dayCards() : filteredSpots.slice(0, shown).map((spot, index) =>
    card(spot, canReorder ? { index, day: 0, size: filteredSpots.length } : undefined));
  const title = scope ? volumeTitle(scope, lang, t) : '';
  const backDestination = origin ? volumeTitle(origin, lang, t) : t(navModeLabelKey(mode));
  const kicker = scope?.kind === 'tag' ? t('scope_all_kyoto') : scope?.kind === 'saved' ? t('saved_kicker') : t('mode_bunko');
  const scopeTotal = !scope ? 0
    : scope.kind === 'ward' ? WARD_STATS[scope.id]
      : scope.kind === 'tag' ? (tagCounts[scope.id] ?? 0)
        : scope.ids.length;
  return <motion.div ref={viewRef} initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduceMotion ? { duration: 0 } : undefined}
    className="detail-view" data-scope-kind={scope?.kind} data-header-collapsed={headerCollapsed ? 'true' : 'false'} inert={!isPresent} onKeyDown={onEscape}>
    <div ref={hassoRef} className="volume-hasso" aria-hidden="true" />
    <header className="detail-header" data-header-collapsed={headerCollapsed ? 'true' : 'false'}>
      <div ref={coverWordsRef} className="volume-cover">
        <div className="detail-topline">
          <button type="button" className="ui-button back-button" onClick={goBack}>
            <ChevronLeft size={18} aria-hidden="true" />{t('btn_back')}
            <span className="back-to">{backDestination}</span>
          </button>
          <span className="detail-compact-title" aria-hidden="true">{title}</span>
          <BunkoTools lang={lang} preferences={preferences} onChange={onPreferencesChange} onLanguage={toggleLang}
            savedCount={savedIds.length} savedActive={isSavedVolume} onOpenSaved={openSaved ? () => openSaved() : undefined} />
        </div>
        {/* It repeats the full title for the eye; on a low window's map, where that is out of reach, it is the title. */}
        <div className="detail-compact-bar" aria-hidden={mapCollapsed ? undefined : true}>
          <span className="detail-compact-name">{title}</span>
          {!isLoading && <small className="detail-compact-count">{total} {t('unit_spot')}</small>}
        </div>
        <div className="detail-collapsible" onFocus={expandHeader} inert={mapCollapsed}>
          <div ref={collapsibleRef} className="detail-collapsible-inner">
            <div className="detail-heading">
              <div><p className="ui-kicker">{kicker}</p>
                <h2 ref={titleRef} tabIndex={-1}>{title}</h2></div>
              <CoverArt />
              <small role="status">{!isLoading && <><strong>{total}</strong>{total !== scopeTotal && ` / ${scopeTotal}`} {t('unit_spot')}</>}</small>
            </div>
            {isSavedVolume && !isLoading && !savedEmpty && (!splitDays ? <SavedRoute spots={filteredSpots} t={t} />
              // The map has no day headings: every day's route stands here.
              : viewMode === 'map' && <div className="saved-map-days">
                {groupByDay(savedDays, filteredSpots).map((spots, day) => spots.length > 0 &&
                  <div key={day} className="saved-map-day"><span>{dayName(day)}</span><SavedRoute spots={spots} t={t} day={dayName(day)} /></div>)}
              </div>)}
            {!savedEmpty && <>
              {wardCounts.length > 1 && <FilterRow className="type-selector ward-selector" label={t('ward_filter')} lang={lang} selection={activeWard}>
                <button type="button" aria-pressed={!activeWard} onClick={() => chooseWard(null)}>
                  <span>{t('filter_all')}</span><small>{scopeTotal}</small>
                </button>
                {wardCounts.map(([id, count]) => <button key={id} type="button" aria-pressed={activeWard === id} onClick={() => chooseWard(id)}>
                  <span>{t(id, WARD_NAMES)}</span><small>{count}</small>
                </button>)}
              </FilterRow>}
              <FilterRow className="type-selector" label={t('type_filter')} lang={lang} selection={activeType}>
                {/* A type with nothing in this volume has no tab (the total and the chosen tab always show). */}
                {Object.keys(TYPES).filter(type => type === ALL_TYPES || type === activeType || typeCounts[type]).map(type => <button key={type} type="button" aria-pressed={activeType === type}
                  onClick={() => engine.setActiveType(type)}>
                  <MakieIcon motif={typeMotifs[type] ?? 'all'} />
                  <span>{t(type, TYPE_NAMES)}</span><small>{typeCounts[type] || 0}</small>
                </button>)}
              </FilterRow>
              <TagSelector tags={visibleLocalTags} activeTag={activeTag} onSelect={setActiveTag} lang={lang} />
            </>}
          </div>
        </div>
      </div>
    </header>
    <div ref={scrollRef} className={`detail-content${viewMode === 'map' ? ' is-map' : ''}`} onScroll={handleListScroll}>
      {/* A map already drawn stays up while its own volume loads the other language, so its open sheet survives. */}
      {isLoading && !(viewMode === 'map' && mapStaysWhileLoading(loadedVolume.current, volumeKey, filteredSpots.length)) ? <div className="ui-status" role="status">{t('loading')}</div>
        : viewMode === 'map' ? <React.Suspense fallback={<div role="status" className="ui-status">{t('loading')}</div>}>
            <ClusterMap engine={engine} night={preferences.night} paused={preferences.paused} />
          </React.Suspense>
        : <main className="spot-grid" data-enter={list.animate ? "" : undefined} aria-label={title}>
          {cards}
          {shown >= total && total > 0 && addDayButton}
          {!filteredSpots.length && (
            <div className={`ui-status${savedEmpty ? ' saved-empty' : ''}`} role="status">
              {savedEmpty ? <Bookmark size={28} aria-hidden="true" /> : <Filter size={28} aria-hidden="true" />}
              <p>{savedEmpty ? t('saved_empty') : t('empty_msg')}</p>
            </div>
          )}
          {shown >= total && total > 0 && <>
            <p className="volume-note">{t('volume_note')}</p>
            <VolumeFoil edge="tail" />
          </>}
          <VolumeFoil edge="head" />
        </main>}
    </div>
    <ScrollRoller ref={tailRef} />
    {isSavedVolume && <p className="saved-announcement" role="status">{announcement}</p>}
    <nav ref={switchRef} className="view-switch" aria-label={t('view_mode')}>
      <button type="button" aria-pressed={viewMode === 'card'} onClick={() => setViewMode('card')}><List size={18} />{t('view_list')}</button>
      <button type="button" aria-pressed={viewMode === 'map'} onClick={() => setViewMode('map')}><Map size={18} />{t('view_map')}</button>
    </nav>
  </motion.div>;
};
