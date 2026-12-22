import { useReducedMotion } from 'motion/react';
import { Bookmark, Moon, Sun, Pause, Play } from 'lucide-react';
import type { Lang } from '../types';
import type { BunkoPreferences } from './BunkoEntrance';
import { translate } from '../data/i18n';

/** Shared preferences and saved-itinerary ("栞") entry for the entrance, catalogue and map. */
export function BunkoTools({ lang, preferences, onChange, onLanguage, savedCount = 0, savedActive = false, onOpenSaved }: {
  lang: Lang;
  preferences: BunkoPreferences;
  onChange: (value: BunkoPreferences) => void;
  onLanguage: () => void;
  savedCount?: number;
  savedActive?: boolean;
  onOpenSaved?: (button: HTMLElement) => void;
}) {
  const systemReducedMotion = Boolean(useReducedMotion());
  const themeLabel = translate(preferences.night ? 'theme_to_day' : 'theme_to_night', lang);
  const motionLabel = translate('motion_reduce', lang);
  const savedLabel = translate('saved_tool_label', lang).replace('{n}', String(savedCount));
  return <div className="bunko-tools">
    {onOpenSaved && (
      <button type="button" className="ui-button saved-tool-button" data-tool="saved" data-saved-count={savedCount}
        aria-pressed={savedActive} aria-label={savedLabel} title={savedLabel}
        onClick={event => onOpenSaved(event.currentTarget)}>
        <Bookmark size={17} fill={savedActive || savedCount > 0 ? 'currentColor' : 'none'} aria-hidden="true" />
        <span className="saved-tool-count" aria-hidden="true">{savedCount}</span>
      </button>
    )}
    <button type="button" className="ui-button icon-button" data-tool="theme" aria-label={themeLabel} title={themeLabel}
      onClick={() => onChange({ ...preferences, night: !preferences.night })}>
      {preferences.night ? <Sun size={18} /> : <Moon size={18} />}
    </button>
    <button type="button" className="ui-button icon-button" aria-label={motionLabel} title={motionLabel}
      disabled={systemReducedMotion} aria-pressed={preferences.paused || systemReducedMotion}
      onClick={() => onChange({ ...preferences, paused: !preferences.paused })}>
      {preferences.paused ? <Play size={16} /> : <Pause size={16} />}
    </button>
    <button type="button" className="ui-button" data-tool="language" onClick={onLanguage}
      aria-label={translate('lang_switch_label', lang)}>{translate('lang_switch', lang)}</button>
  </div>;
}
