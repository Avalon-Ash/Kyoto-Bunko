import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { useKyotoEngine } from './hooks/useKyotoEngine';
import { HomeView } from './components/HomeView';
import { DetailView, VolumePaintWarmup, volumeTitle } from './components/DetailView';
import type { BunkoPreferences } from './components/BunkoEntrance';
import { openWith, typeArrived } from './lib/opening';
import { keepGardenSound, readGardenSound } from './lib/garden-sound';
import { opensAtNight } from './studies/toji/plate/room-sky.js';

/** Matches --entry-paper in theme.css so the browser chrome blends with the page. */
const THEME_COLOR = { dark: '#1b2228', light: '#eee8db' };

export default function App() {
  const engine = useKyotoEngine();
  const [preferences, setPreferences] = useState<BunkoPreferences>(
    // As Kyoto is when the visit opens; from then on the button decides, and an open page does not turn by itself.
    () => ({ night: opensAtNight(window.location.search), paused: false, garden: readGardenSound() }));
  const theme = preferences.night ? 'dark' : 'light';
  const lang = engine.lang === 'zh' ? 'zh-Hant' : 'ja';
  const reading = engine.scope !== null;
  const [pages, setPages] = useState({ reading, visit: 0, homeCovered: reading });
  if (pages.reading !== reading) {
    // Returning starts a fresh home even if the reader closed the volume before the unroll finished.
    setPages({ reading, visit: pages.visit + Number(!reading), homeCovered: false });
  }
  const coverHome = useCallback(() => {
    setPages(current => current.reading && !current.homeCovered ? { ...current, homeCovered: true } : current);
  }, []);

  // The history list and the tab name the open volume.
  const [homeTitle] = useState(() => document.title);
  const volumeName = engine.scope ? volumeTitle(engine.scope, engine.lang, engine.t) : '';
  useEffect(() => { document.title = volumeName ? `${volumeName}・${homeTitle}` : homeTitle; }, [volumeName, homeTitle]);

  // What the visit opens on: the box in its room, or a page of words (a volume opened by its address, an index gone back to).
  useEffect(() => { openWith(!reading && engine.mode === 'ward' ? ['words', 'room', 'engine', 'box'] : ['words']); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- the first view only
  const written = !reading || !engine.isLoading;
  useEffect(() => { if (written) void typeArrived(); }, [written]);

  useEffect(() => { keepGardenSound(preferences.garden); }, [preferences.garden]);

  // The root carries theme and language too, so overscroll, scrollbars and the browser chrome follow the app.
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
  }, [theme]);

  return (
    <MotionConfig reducedMotion={preferences.paused ? 'always' : 'user'}>
      <div className="kyoto-app" data-theme={theme} data-reduced-motion={preferences.paused} lang={lang}>
        <div className="app-shell">
          <VolumePaintWarmup />
          {(!reading || !pages.homeCovered) && (
            <HomeView key={pages.visit} engine={engine} cabinetWard={engine.cabinetWard} onCabinetWardChange={engine.setCabinetWard}
              cabinetPreferences={preferences} onCabinetPreferencesChange={setPreferences}
              season={engine.season} onSeasonChange={engine.setSeason} inactive={reading} />
          )}
          <AnimatePresence>
            {reading && (
              <DetailView key={pages.visit} engine={engine} preferences={preferences} onPreferencesChange={setPreferences}
                onEntryComplete={coverHome} />
            )}
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
}
