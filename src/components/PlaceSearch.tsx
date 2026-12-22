import React, { useEffect, useMemo, useState } from 'react';
import { loadSpotsByWard, TYPE_NAMES, WARD_NAMES } from '../data/index';
import { TAG_REGISTRY } from '../data/tags';
import type { useKyotoEngine } from '../hooks/useKyotoEngine';
import { matches, searchPlaces } from '../lib/place-search';
import { rectQuad, setUnrollOrigin } from '../lib/unroll';
import { WARD_KEY_LIST } from '../lib/ward-keys';
import type { FlatSpot } from '../types';

// The zh load carries both names (name, jaName), so one index serves both languages. Kept here so that
// coming back from a volume draws the results at once and focus can return to one of them.
let cache: FlatSpot[] | null = null;

/** Search on top of the 御秘帖 index; while something is typed its results stand in place of the index. */
export function PlaceSearch({ engine, children }: { engine: ReturnType<typeof useKyotoEngine>; children: React.ReactNode }) {
  const { lang, t, query, setQuery, openPlace, openTag, tagCounts } = engine;
  const [places, setPlaces] = useState(cache);
  const [failed, setFailed] = useState(false);
  const [wanted, setWanted] = useState(query !== '');
  const typed = query.trim() !== '';

  // Fetched when the reader reaches for the box, not with the page.
  useEffect(() => {
    if (!wanted || cache) return;
    let mounted = true;
    void Promise.all(WARD_KEY_LIST.map(ward => loadSpotsByWard(ward, 'zh'))).then(wards => {
      // The loader answers a failed ward with nothing: then the index is partial, and says so.
      const complete = wards.every(ward => ward.length > 0);
      if (complete) cache = wards.flat();
      if (!mounted) return;
      setPlaces(wards.flat());
      setFailed(!complete);
    });
    return () => { mounted = false; };
  }, [wanted]);

  const found = useMemo(() => places ? searchPlaces(places, query) : [], [places, query]);
  const tags = useMemo(() => Object.values(TAG_REGISTRY).filter(tag => matches([tag.label.zh, tag.label.ja], query)), [query]);
  const unroll = (button: HTMLElement) => setUnrollOrigin({ quad: rectQuad(button.getBoundingClientRect()) });
  const count = !typed ? '' : !places ? t('search_loading')
    : found.length || tags.length ? t('search_count').replace('{n}', String(found.length)).replace('{m}', String(tags.length))
      : t('search_none');

  return <>
    <div className="place-search" role="search">
      <label htmlFor="place-search">{t('search_label')}</label>
      <input id="place-search" type="search" value={query} placeholder={t('search_hint')} autoComplete="off" enterKeyHint="search"
        onFocus={() => setWanted(true)} onChange={event => { setWanted(true); setQuery(event.target.value); }} />
      <p role="status">{count}</p>
      {typed && failed && <p role="alert">{t('search_failed')}</p>}
    </div>
    {!typed ? children : <div className="search-results">
      {tags.length > 0 && <ul className="index-tags" aria-label={t('tag_filter')}>{tags.map(tag => <li key={tag.id}>
        <button type="button" data-tag-id={tag.id} onClick={event => { unroll(event.currentTarget); openTag(tag.id); }}>
          <span>{tag.label[lang]}</span><small>{tagCounts[tag.id] ?? 0}</small>
        </button>
      </li>)}</ul>}
      <ul className="search-places">{found.map(place => {
        const [shown, other] = lang === 'ja' ? [place.jaName ?? place.name, place.name] : [place.name, place.jaName ?? place.name];
        return <li key={place.id}>
          <button type="button" data-spot-id={place.id} onClick={event => { unroll(event.currentTarget); openPlace(place.wardId, place.id); }}>
            {/* A match on the other language's name shows that name too, or the result would look unasked for. */}
            <span>{shown}{!matches([shown], query) && <span lang={lang === 'ja' ? 'zh-Hant' : 'ja'}>{other}</span>}</span>
            <small>{t(place.wardId, WARD_NAMES)}・{t(place.typeId, TYPE_NAMES)}</small>
          </button>
        </li>;
      })}</ul>
    </div>}
  </>;
}
