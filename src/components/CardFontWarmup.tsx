import { useEffect, useState } from 'react';
import { loadSpotsByWard } from '../data/spots-loader';
import { opened } from '../lib/opening';
import { isWardKey } from '../lib/ward-keys';
import type { Lang } from '../types';

/** Without requestIdleCallback (Safari): long enough after the cabinet's first frames to stay out of their way. */
const IDLE_FALLBACK_MS = 200;

/**
 * Lays out the cabinet ward's card text once, unseen, while the home page is idle. The first layout with the web fonts'
 * unicode-range slices is the long frame of the first unroll (docs/HANDOFF.md, 2026-12-14: about 620 ms at 4x CPU, 250 ms
 * with system fonts); paying it here keeps it out of the unroll. It reuses the cards' own classes, so the fonts stay
 * defined in one place (.spot-entry h3, .spot-description in bunko-ui.css). Loading the ward also warms its data chunk.
 * It waits for the page to open: megabytes of type would come between a phone and its first view.
 */
export function CardFontWarmup({ ward, lang }: { ward: string; lang: Lang }) {
  const [text, setText] = useState<{ key: string; names: string; descriptions: string } | null>(null);
  const key = `${ward}:${lang}`;
  useEffect(() => {
    if (!isWardKey(ward)) return;
    let live = true;
    const run = () => void loadSpotsByWard(ward, lang).then(spots => {
      if (live) setText({ key, names: spots.map(spot => spot.name).join(' '), descriptions: spots.map(spot => spot.desc).join(' ') });
    });
    const hasIdle = typeof requestIdleCallback === 'function';
    let handle = 0;
    void opened.then(() => { if (live) handle = hasIdle ? requestIdleCallback(run) : window.setTimeout(run, IDLE_FALLBACK_MS); });
    return () => { live = false; if (hasIdle) cancelIdleCallback(handle); else window.clearTimeout(handle); };
  }, [ward, lang, key]);
  if (text?.key !== key) return null;
  return (
    <div className="card-font-warmup" aria-hidden="true">
      <div className="spot-entry"><h3>{text.names}</h3><p className="spot-description">{text.descriptions}</p></div>
    </div>
  );
}
