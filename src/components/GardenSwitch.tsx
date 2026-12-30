import { useReducedMotion } from 'motion/react';
import { Volume2, VolumeX } from 'lucide-react';
import { translate } from '../data/i18n';
import type { Lang } from '../types';
import type { BunkoPreferences } from './BunkoEntrance';

/** Whether the garden is heard (docs/adr/0067), beside the season it is heard in. Nothing sounds where nothing may move. */
export function GardenSwitch({ lang, preferences, onChange }: { lang: Lang; preferences: BunkoPreferences; onChange: (value: BunkoPreferences) => void }) {
  const still = Boolean(useReducedMotion()) || preferences.paused, heard = preferences.garden && !still, label = translate('garden_sound', lang);
  return <button type="button" className="garden-switch" aria-label={label} title={label} aria-pressed={heard} disabled={still}
    onClick={() => onChange({ ...preferences, garden: !preferences.garden })}>
    {heard ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
  </button>;
}
