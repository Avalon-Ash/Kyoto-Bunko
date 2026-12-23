import { seasonFromSearch, type Season } from '../data/events/seasons';
import type { Lang, WardKey } from '../types';
import { TAG_REGISTRY } from '../data/tags';
import { isWardKey } from './ward-keys';

/**
 * The address names the box's ward or the open volume in search parameters (docs/adr/0043): GitHub Pages serves one file
 * under a subpath, so there is no path routing. Only the keys below are read or written; every other parameter stays.
 */
export type Volume = { kind: 'ward'; id: WardKey } | { kind: 'tag'; id: string } | { kind: 'saved' };
export interface Address {
  /** The ward of the box on the home page; null: the default one. A ward's volume names its own ward. */
  ward: WardKey | null;
  /** The open volume; null: the home page. The saved list is this device's own (ADR 0038): no ids in the address. */
  volume: Volume | null;
  lang: Lang;
  /** The season the visitor chose for the box; null: the one Kyoto is in today (ADR 0041). */
  season: Season | null;
}

const SAVED = 'saved';

/** Unknown or malformed values are as if they were not there. */
export function readAddress(search: string): Address {
  const params = new URLSearchParams(search);
  const volume = params.get('volume') ?? '', tag = params.get('tag') ?? '', ward = params.get('ward') ?? '';
  const open: Volume | null = isWardKey(volume) ? { kind: 'ward', id: volume as WardKey }
    : volume === SAVED ? { kind: 'saved' }
      : Object.hasOwn(TAG_REGISTRY, tag) ? { kind: 'tag', id: tag } : null;
  return {
    ward: open?.kind === 'ward' ? open.id : isWardKey(ward) ? ward as WardKey : null,
    volume: open,
    lang: params.get('lang') === 'ja' ? 'ja' : 'zh',
    season: seasonFromSearch(search),
  };
}

/** `search` with this address written into it: '' or '?…'. */
export function writeAddress(search: string, { ward, volume, lang, season }: Address): string {
  const params = new URLSearchParams(search);
  for (const key of ['ward', 'volume', 'tag', 'lang', 'season']) params.delete(key);
  if (season) params.set('season', season);
  if (volume?.kind === 'ward') params.set('volume', volume.id);
  else {
    if (ward) params.set('ward', ward);
    if (volume?.kind === 'saved') params.set('volume', SAVED);
    if (volume?.kind === 'tag') params.set('tag', volume.id);
  }
  if (lang === 'ja') params.set('lang', lang);
  const query = params.toString();
  return query && `?${query}`;
}
