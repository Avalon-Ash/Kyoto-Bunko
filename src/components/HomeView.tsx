import React, { useRef, useEffect } from 'react';
import { motion, useIsPresent, useReducedMotion } from 'motion/react';
import { useKyotoEngine } from '../hooks/useKyotoEngine';
import { TAG_REGISTRY, TAG_GROUP_LABELS } from '../data/tags';
import { BunkoEntrance, type BunkoPreferences } from './BunkoEntrance';
import { BunkoTools } from './BunkoTools';
import { MakieIcon } from './MakieIcon';
import type { MakieMotif } from '../lib/makie-icons';
import { NAV_MODES, type NavMode } from '../lib/nav-modes';
import { rectQuad, setUnrollOrigin, UNROLL_MS } from '../lib/unroll';

const SeasonalView = React.lazy(() => import('./SeasonalView').then(module => ({ default: module.SeasonalView })));

const GROUPS = ['food', 'misc', 'culture', 'nature', 'transport', 'acg'] as const;
const GROUP_MOTIFS: Record<string, MakieMotif> = { food: 'food', misc: 'all', culture: 'temple', nature: 'nature', transport: 'transport', acg: 'acg' };

interface HomeViewProps {
  engine: ReturnType<typeof useKyotoEngine>;
  cabinetWard: string;
  onCabinetWardChange: (ward: string) => void;
  cabinetPreferences: BunkoPreferences;
  onCabinetPreferencesChange: (value: BunkoPreferences) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({ engine, cabinetWard, onCabinetWardChange, cabinetPreferences, onCabinetPreferencesChange }) => {
  const { lang, mode, t, toggleLang, openWard, openTag, tagCounts, totalCount, returnFocusId } = engine;
  const scrollRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion() || cabinetPreferences.paused;
  // While a volume unrolls over it the home stays in view (the box the roll came from) but takes no input.
  const isPresent = useIsPresent();

  useEffect(() => { scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' }); }, [mode]);

  // Coming back from a volume: focus the tag the reader opened (or the cabinet) instead of losing it to <body>.
  // Declared after the scroll reset so that, on mount, the reset runs first and the focused tag stays in view.
  useEffect(() => {
    if (!returnFocusId) return;
    const target = mode === 'tag'
      ? scrollRef.current?.querySelector<HTMLElement>(`[data-tag-id="${returnFocusId}"]`)
      : scrollRef.current?.querySelector<HTMLElement>('#scene');
    target?.focus({ preventScroll: mode !== 'tag' });
    if (mode === 'tag') target?.scrollIntoView({ block: 'center' });
    // Only on mount: later mode switches start at the top of their index.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount only, see the line above
  }, []);

  const renderMode: Record<NavMode, () => React.JSX.Element> = {
    ward: () => (
      <BunkoEntrance lang={lang} wardId={cabinetWard} preferences={cabinetPreferences}
        onWardChange={onCabinetWardChange} onOpenVolume={openWard} />
    ),
    tag: () => (
      <div className="bunko-index">
        <p className="index-caption">{t('caption_tag')}</p>
        {GROUPS.map(group => (
          <section className="index-group" key={group}>
            <h2><MakieIcon motif={GROUP_MOTIFS[group]} />{TAG_GROUP_LABELS[group]?.[lang] ?? group}</h2>
            <div className="index-tags">{Object.values(TAG_REGISTRY).filter(tag => tag.group === group).map(tag => (
              <button key={tag.id} type="button" data-tag-id={tag.id}
                onClick={event => { setUnrollOrigin(rectQuad(event.currentTarget.getBoundingClientRect())); openTag(tag.id); }}>
                <span>{tag.label[lang]}</span><small>{tagCounts[tag.id] ?? '—'}</small>
              </button>
            ))}</div>
          </section>
        ))}
      </div>
    ),
    seasonal: () => (
      <React.Suspense fallback={<div className="ui-status" role="status">{t('loading')}</div>}>
        <SeasonalView lang={lang} />
      </React.Suspense>
    ),
  };

  return (
    <motion.div key="home" initial={false} animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: reduceMotion ? { duration: 0 } : { delay: UNROLL_MS / 1000, duration: 0 } }}
      transition={reduceMotion ? { duration: 0 } : undefined} className="kyoto-home" inert={!isPresent}>
      <header className="app-header">
        <div className="app-brand">
          <span className="app-seal" aria-hidden="true">京</span>
          <div>
            <h1>{t('app_title')}</h1>
            <p>{t('db_info').replace('{n}', totalCount.toString())}</p>
          </div>
        </div>
        <BunkoTools lang={lang} preferences={cabinetPreferences} onChange={onCabinetPreferencesChange} onLanguage={toggleLang} />
      </header>

      <nav className="mode-tabs" aria-label={t('mode_label')}>
        {NAV_MODES.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => engine.switchMode(id)}>{t(label)}</button>
        ))}
      </nav>

      <div ref={scrollRef} className="home-body">
        {renderMode[mode]()}
      </div>
    </motion.div>
  );
};
