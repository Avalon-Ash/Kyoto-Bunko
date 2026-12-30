import React, { useRef, useEffect } from 'react';
import { BookOpen, CalendarDays, Tags } from 'lucide-react';
import { CoverArt } from './CoverArt';
import { SAVED_TOOL_FOCUS_ID, useKyotoEngine } from '../hooks/useKyotoEngine';
import { TAG_REGISTRY, TAG_GROUP_LABELS } from '../data/tags';
import { BunkoEntrance, type BunkoPreferences } from './BunkoEntrance';
import { BunkoTools } from './BunkoTools';
import { CardFontWarmup } from './CardFontWarmup';
import { LatePart } from './LatePart';
import { MakieIcon } from './MakieIcon';
import { PlaceSearch } from './PlaceSearch';
import type { MakieMotif } from '../lib/makie-icons';
import type { Season } from '../data/events/seasons';
import { NAV_MODES, type NavMode } from '../lib/nav-modes';
import { rectQuad, setUnrollOrigin } from '../lib/unroll';

const SeasonalView = React.lazy(() => import('./SeasonalView').then(module => ({ default: module.SeasonalView })));

const MODE_ICONS = { ward: BookOpen, tag: Tags, seasonal: CalendarDays };
const GROUPS = ['food', 'misc', 'culture', 'nature', 'transport', 'acg'] as const;
const GROUP_MOTIFS: Record<typeof GROUPS[number], MakieMotif> = { food: 'food', misc: 'all', culture: 'temple', nature: 'nature', transport: 'transport', acg: 'acg' };

interface HomeViewProps {
  engine: ReturnType<typeof useKyotoEngine>;
  cabinetWard: string;
  onCabinetWardChange: (ward: string) => void;
  cabinetPreferences: BunkoPreferences;
  onCabinetPreferencesChange: (value: BunkoPreferences) => void;
  season: Season | null;
  onSeasonChange: (season: Season | null) => void;
  inactive: boolean;
}

export const HomeView: React.FC<HomeViewProps> = ({ engine, cabinetWard, onCabinetWardChange, cabinetPreferences, onCabinetPreferencesChange, season, onSeasonChange, inactive }) => {
  const { lang, mode, t, toggleLang, openWard, openTag, openSaved, savedIds, tagCounts, totalCount, returnFocusId, almanac, setAlmanac } = engine;
  const homeRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => { scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' }); }, [mode]);

  // Coming back from a volume: focus the tag, saved button, or cabinet instead of losing focus to <body>.
  // Declared after the scroll reset so that, on mount, the reset runs first and the focused tag stays in view.
  useEffect(() => {
    if (!returnFocusId) return;
    const target = returnFocusId === SAVED_TOOL_FOCUS_ID
      ? homeRef.current?.querySelector<HTMLElement>('[data-tool="saved"]')
      : mode === 'tag'
        ? scrollRef.current?.querySelector<HTMLElement>(`[data-tag-id="${returnFocusId}"], [data-spot-id="${returnFocusId}"]`)
        : scrollRef.current?.querySelector<HTMLElement>('#scene');
    target?.focus({ preventScroll: mode !== 'tag' || returnFocusId === SAVED_TOOL_FOCUS_ID });
    if (mode === 'tag' && returnFocusId !== SAVED_TOOL_FOCUS_ID) target?.scrollIntoView({ block: 'center' });
    // Only on mount: later mode switches start at the top of their index.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount only, see the line above
  }, []);

  const renderMode: Record<NavMode, () => React.JSX.Element> = {
    ward: () => (
      <>
        <BunkoEntrance lang={lang} wardId={cabinetWard} preferences={cabinetPreferences} onPreferencesChange={onCabinetPreferencesChange} season={season} onSeasonChange={onSeasonChange}
          onWardChange={onCabinetWardChange} onOpenVolume={openWard} />
        <CardFontWarmup ward={cabinetWard} lang={lang} />
      </>
    ),
    tag: () => (
      <div className="bunko-index tag-index">
        <header className="index-heading">
          <CoverArt />
          <h2>{t('caption_tag')}</h2>
        </header>
        <PlaceSearch engine={engine}>
          {GROUPS.map(group => (
            <section className="index-group" key={group}>
              <h3><MakieIcon motif={GROUP_MOTIFS[group]} />{TAG_GROUP_LABELS[group]?.[lang] ?? group}</h3>
              <div className="index-tags">{Object.values(TAG_REGISTRY).filter(tag => tag.group === group).map(tag => (
                <button key={tag.id} type="button" data-tag-id={tag.id}
                  onClick={event => { setUnrollOrigin({ quad: rectQuad(event.currentTarget.getBoundingClientRect()) }); openTag(tag.id); }}>
                  <span>{tag.label[lang]}</span><small>{tagCounts[tag.id] ?? '—'}</small>
                </button>
              ))}</div>
            </section>
          ))}
        </PlaceSearch>
      </div>
    ),
    seasonal: () => (
      <LatePart t={t}>
        <SeasonalView lang={lang} view={almanac} onViewChange={setAlmanac} returnFocusId={returnFocusId} onOpenVenue={openWard} />
      </LatePart>
    ),
  };

  return (
    <div ref={homeRef} className="kyoto-home" inert={inactive}>
      <header className="app-header">
        <div className="app-masthead">
          <div className="app-brand">
            <span className="app-seal" aria-hidden="true">京</span>
            <div>
              <h1><span className="sr-only">{t('app_city')} </span>{t('app_title')}</h1>
              <p>{t('db_info').replace('{n}', totalCount.toString())}</p>
            </div>
          </div>
          <BunkoTools lang={lang} preferences={cabinetPreferences} onChange={onCabinetPreferencesChange} onLanguage={toggleLang}
            savedCount={savedIds.length} savedActive={false}
            onOpenSaved={button => { setUnrollOrigin({ quad: rectQuad(button.getBoundingClientRect()) }); openSaved(); }} />
        </div>
        <nav className="mode-tabs" aria-label={t('mode_label')}>
          {NAV_MODES.map(([id, label]) => {
            const Icon = MODE_ICONS[id];
            return <button key={id} type="button" aria-pressed={mode === id} onClick={() => engine.switchMode(id)}>
              <Icon size={18} aria-hidden="true" />{t(label)}
            </button>;
          })}
        </nav>
      </header>

      <div ref={scrollRef} className="home-body">
        {renderMode[mode]()}
      </div>
    </div>
  );
};
