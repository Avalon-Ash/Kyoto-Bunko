import { translate } from '../data/i18n';
import { SEASONS, seasonOfMonth, type Season } from '../data/events/seasons';
import { tokyoToday } from '../lib/seasonal-query';
import type { Lang } from '../types';

export type SeasonStatus = 'idle' | 'changing' | 'failed';

/** The box's season: today's in Kyoto, or one of the four by hand (docs/adr/0041). Radios, so the arrow keys and screen readers know it. */
export function SeasonPicker({ lang, season, status, onChange }: {
  lang: Lang;
  season: Season | null;
  status: SeasonStatus;
  onChange: (season: Season | null) => void;
}) {
  const today = seasonOfMonth(Number(tokyoToday(new Date()).slice(5, 7)));
  const name = translate(`seasonal_${season ?? today}`, lang);
  const line = status === 'changing' ? 'season_changing' : status === 'failed' ? 'season_failed' : 'season_now';
  return <fieldset className="season-picker" data-status={status} aria-busy={status === 'changing'}>
    <legend className="sr-only">{translate('season_label', lang)}</legend>
    <p role="status">{translate(line, lang).replace('{s}', name)}</p>
    {[null, ...SEASONS].map(choice => <label key={choice ?? 'today'} data-season={choice ?? 'today'}>
      <input type="radio" name="season" value={choice ?? 'today'} checked={season === choice} onChange={() => onChange(choice)} />
      <span>{translate(choice ? `seasonal_${choice}` : 'season_today', lang)}</span>
    </label>)}
  </fieldset>;
}
