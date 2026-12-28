import { translate } from '../data/i18n';
import { SEASONS, seasonOfMonth, type Season } from '../data/events/seasons';
import { tokyoToday } from '../lib/seasonal-query';
import type { Lang } from '../types';

export type SeasonStatus = 'idle' | 'changing' | 'failed';

/** The box's season: today's in Kyoto, or one of the four by hand (docs/adr/0041). Its name opens the list, as the ward's does. */
export function SeasonPicker({ lang, season, status, onChange }: {
  lang: Lang;
  season: Season | null;
  status: SeasonStatus;
  onChange: (season: Season | null) => void;
}) {
  const today = seasonOfMonth(Number(tokyoToday(new Date()).slice(5, 7)));
  const name = translate(`seasonal_${season ?? today}`, lang);
  const line = status === 'changing' ? 'season_changing' : status === 'failed' ? 'season_failed' : 'season_now';
  return <div className="season-picker" data-status={status} aria-busy={status === 'changing'}>
    {/* Shown only when it failed; the name under it says the rest to the eye. */}
    <p role="status" className={status === 'failed' ? undefined : 'sr-only'}>{translate(line, lang).replace('{s}', name)}</p>
    <span aria-hidden="true">{name}</span>
    <select aria-label={translate('season_label', lang)} value={season ?? 'today'}
      onChange={e => onChange(e.target.value === 'today' ? null : e.target.value as Season)}>
      <option value="today">{translate('season_today', lang)}（{translate(`seasonal_${today}`, lang)}）</option>
      {SEASONS.map(choice => <option key={choice} value={choice}>{translate(`seasonal_${choice}`, lang)}</option>)}
    </select>
  </div>;
}
