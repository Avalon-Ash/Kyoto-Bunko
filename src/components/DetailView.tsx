/**
 * The one reading view for every list of spots (ADR 0032): a ward's volume, opened from its cabinet, and one tag
 * across Kyoto, opened from the 御秘帖 index or from a tag on a card.
 * Guidance is by tabs and cards only: type tabs → tag chips → cards, with a list/map switch below.
 * Filtering lives in useKyotoEngine; this component only narrows the tag chips to the groups a type
 * allows (TYPE_TAG_GROUP_MAP in src/data/type-tag-groups.ts) and drops a tag the new type cannot have.
 */
import React, { useRef, useMemo, useState } from 'react';
import { motion, useIsPresent, useReducedMotion } from 'motion/react';
import { listMotion } from '../lib/card-fx';
import { firstBatchSize, renderCount, nextUnlocked } from '../lib/batch-render';
import { ChevronLeft, List, Filter, Map } from 'lucide-react';
import { useKyotoEngine } from '../hooks/useKyotoEngine';
import { TYPES, TYPE_NAMES, WARD_NAMES, getWardStats } from '../data/index';
import { ALL_TYPES, scopeKey } from '../lib/spot-scope';

const WARD_STATS = getWardStats();
import { SpotCard } from './SpotCard';
import { ScrollRoller } from './ScrollRoller';
import { BunkoTools } from './BunkoTools';
import { MakieIcon } from './MakieIcon';
import { typeMotifs } from '../lib/makie-icons';
import type { BunkoPreferences } from './BunkoEntrance';
import { TagSelector } from './TagSelector';
import { TAG_REGISTRY } from '../data/tags';
import { TYPE_TAG_GROUP_MAP, DEFAULT_TAG_GROUPS } from '../data/type-tag-groups';
import { rectQuad, setUnrollOrigin, takeUnrollOrigin, unrollKeyframes, UNROLL_MS, VOLUME_FADE_MS, type Quad } from '../lib/unroll';
import { volumeFoil, type FoilEdge } from '../lib/volume-foil';

const ClusterMap = React.lazy(() =>
  import('./ClusterMap').then(module => ({ default: module.ClusterMap }))
);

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

export const DetailView: React.FC<DetailViewProps> = ({ engine, preferences, onPreferencesChange, onEntryComplete }) => {
  const {
    lang, scope, origin, activeType, isLoading, activeTag, setActiveTag, localTags, tagCounts,
    t, toggleLang, goBack, openTag, returnChip, chipReturned, filteredSpots, typeCounts
  } = engine;
  const volumeKey = scopeKey(scope);
  const isPresent = useIsPresent();
  const systemReducedMotion = useReducedMotion();
  const reduceMotion = Boolean(preferences.paused || systemReducedMotion);
  const list = listMotion(filteredSpots.length, reduceMotion);
  const [viewMode, setViewMode] = useState<'card' | 'map'>('card');
  const scrollRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null), hassoRef = useRef<HTMLDivElement>(null), tailRef = useRef<HTMLDivElement>(null);
  const coverWordsRef = useRef<HTMLDivElement>(null), ivoryRef = useRef<HTMLDivElement>(null), switchRef = useRef<HTMLElement>(null);
  const showIvory = preferences.night && scope?.kind === 'ward';
  // Consume the hand-off after commit. Keep it for a replayed layout effect (e.g. StrictMode's mount check).
  const entryRef = useRef<{ key: string; from: Quad | null; first: boolean; settled: boolean } | null>(null);
  React.useLayoutEffect(() => {
    if (!isPresent) return;
    const previous = entryRef.current;
    const entry = previous?.key === volumeKey
      ? previous : { key: volumeKey, from: takeUnrollOrigin(), first: !previous, settled: false };
    entryRef.current = entry;
    if (entry.settled) return;

    const [view, hasso, tail] = [viewRef.current, hassoRef.current, tailRef.current];
    const animations: Animation[] = [];
    if (!reduceMotion && view && typeof view.animate === 'function') {
      const frames = entry.from && hasso && tail && unrollKeyframes(entry.from,
        view.getBoundingClientRect(), hasso.getBoundingClientRect(), tail.getBoundingClientRect());
      if (frames && hasso && tail && window.CSS?.supports('clip-path', frames.clip[0].clipPath)) {
        animations.push(view.animate(frames.clip, UNROLL_MS));
        animations.push(hasso.animate(frames.head, UNROLL_MS), tail.animate(frames.tail, UNROLL_MS));
        const ivory = ivoryRef.current;
        if (ivory) animations.push(ivory.animate(frames.ivory, UNROLL_MS));
        for (const words of [coverWordsRef.current, scrollRef.current, switchRef.current]) {
          if (words) animations.push(words.animate(frames.words, UNROLL_MS));
        }
      } else if (entry.first) {
        animations.push(view.animate([{ opacity: 0 }, { opacity: 1 }], VOLUME_FADE_MS));
      }
    }

    let disposed = false;
    const complete = () => {
      if (disposed) return;
      entry.settled = true;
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
    };
  }, [isPresent, onEntryComplete, volumeKey, reduceMotion]);

  // A long list mounts the first screens at once and the rest one batch per frame (a new list starts over).
  const total = filteredSpots.length;
  const [unlock, setUnlock] = useState({ list: filteredSpots, count: 0 });
  if (unlock.list !== filteredSpots) setUnlock({ list: filteredSpots, count: 0 });
  const unlocked = unlock.list === filteredSpots ? unlock.count : 0;
  const shown = renderCount(total, unlocked, firstBatchSize(window.innerWidth, window.innerHeight));
  React.useEffect(() => {
    if (shown >= total) return;
    const id = requestAnimationFrame(() => setUnlock(u => u.list === filteredSpots ? { list: u.list, count: nextUnlocked(total, shown) } : u));
    return () => cancelAnimationFrame(id);
  }, [shown, total, filteredSpots]);

  const allowedGroups = TYPE_TAG_GROUP_MAP[activeType] ?? DEFAULT_TAG_GROUPS;
  const tagIsAllowed = React.useCallback((tagId: string) => {
    const meta = TAG_REGISTRY[tagId];
    return !!meta && allowedGroups.includes(meta.group);
  }, [allowedGroups]);
  const visibleLocalTags = useMemo(() => localTags.filter(tagIsAllowed), [localTags, tagIsAllowed]);

  // Auto scroll to top when changing type filters or active tag
  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }

    // 若當前選中的 tag 不屬於新主 Tab 的允許範圍，自動取消選取
    if (activeTag && !tagIsAllowed(activeTag)) setActiveTag(null);
  }, [activeType, volumeKey, activeTag, localTags, setActiveTag, tagIsAllowed]);

  // Each new volume puts focus on its title; a ward volume coming back from a tag volume puts it on the chip instead.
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
  // The tag volume unrolls from the chip that was pressed.
  const openCardTag = React.useCallback((tagId: string, spotId: string) => {
    const chip = scrollRef.current?.querySelector(`[data-spot-id="${spotId}"] [data-tag-id="${tagId}"]`);
    setUnrollOrigin(chip ? rectQuad(chip.getBoundingClientRect()) : null);
    openTag(tagId, { spotId, tagId });
  }, [openTag]);
  // Escape closes the scroll as it closes the cabinet; a panel that handles Escape itself stops it first.
  const onEscape = (event: React.KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || (event.target as HTMLElement).closest('input, textarea, select')) return;
    goBack();
  };
  const title = !scope ? '' : scope.kind === 'ward' ? t(scope.id, WARD_NAMES) : TAG_REGISTRY[scope.id]?.label[lang] ?? scope.id;
  const scopeTotal = !scope ? 0 : scope.kind === 'ward' ? WARD_STATS[scope.id] : tagCounts[scope.id] ?? 0;
  return <motion.div ref={viewRef} initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduceMotion ? {duration:0} : undefined} className="detail-view" inert={!isPresent} onKeyDown={onEscape}>
    <div ref={hassoRef} className="volume-hasso" aria-hidden="true" />
    <header className="detail-header">
      <div ref={coverWordsRef}>
        <div className="detail-topline">
          <button type="button" className="ui-button back-button" onClick={goBack}><ChevronLeft size={18} />{t('btn_back')}
            {origin && <span className="back-to">{t(origin.id, WARD_NAMES)}</span>}</button>
          <BunkoTools lang={lang} preferences={preferences} onChange={onPreferencesChange} onLanguage={toggleLang} />
        </div>
        <div className="detail-heading">
          <div><p className="ui-kicker">{scope?.kind === 'tag' ? t('scope_all_kyoto') : 'KYOTO / BUNKO'}</p>
            <h2 ref={titleRef} tabIndex={-1}>{title}</h2></div>
          <small>{filteredSpots.length} / {scopeTotal} {t('unit_spot')}</small>
        </div>
        <div className="type-selector" role="group" aria-label={t('type_filter')}>
          {/* A type with nothing in this volume has no tab (the total and the chosen tab always show). */}
          {Object.keys(TYPES).filter(type => type === ALL_TYPES || type === activeType || typeCounts[type]).map(type => <button key={type} type="button" aria-pressed={activeType === type}
            onClick={() => engine.setActiveType(type)}>
            <MakieIcon motif={typeMotifs[type] ?? 'all'} />
            <span>{t(type, TYPE_NAMES)}</span><small>{typeCounts[type] || 0}</small>
          </button>)}
        </div>
        <TagSelector tags={visibleLocalTags} activeTag={activeTag} onSelect={setActiveTag} lang={lang} />
      </div>
    </header>
    <div ref={scrollRef} className={`detail-content volume-sheet ${viewMode === 'map' ? 'is-map' : ''}`}>
      {isLoading ? <div className="ui-status" role="status">{t('loading')}</div>
        : viewMode === 'map' ? <React.Suspense fallback={<div role="status" className="ui-status">{t('loading')}</div>}>
            <ClusterMap engine={engine} night={preferences.night} paused={preferences.paused} />
          </React.Suspense>
        : <main className="spot-grid" data-enter={list.animate ? "" : undefined} aria-label={title}>
          {filteredSpots.slice(0, shown).map(spot => <SpotCard key={spot.id} spot={spot} lang={lang} t={t} activeTag={activeTag}
            scopeTag={scope?.kind === 'tag' ? scope.id : undefined} onOpenTag={openCardTag} />)}
          {!filteredSpots.length && <div className="ui-status" role="status"><Filter size={28} /><p>{t('empty_msg')}</p></div>}
          {shown >= total && total > 0 && <>
            <p className="volume-note">{t('volume_note')}</p>
            <VolumeFoil edge="tail" />
          </>}
          <VolumeFoil edge="head" />
        </main>}
    </div>
    {showIvory && <div ref={ivoryRef} className="volume-entry-paper" aria-hidden="true" />}
    <ScrollRoller ref={tailRef} />
    <nav ref={switchRef} className="view-switch" aria-label={t('view_mode')}>
      <button type="button" aria-pressed={viewMode === 'card'} onClick={() => setViewMode('card')}><List size={18} />{t('view_list')}</button>
      <button type="button" aria-pressed={viewMode === 'map'} onClick={() => setViewMode('map')}><Map size={18} />{t('view_map')}</button>
    </nav>
  </motion.div>;
};
