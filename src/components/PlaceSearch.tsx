import React, { useEffect, useMemo, useState } from 'react';
import { loadSpotsByWard, TYPE_NAMES, WARD_NAMES } from '../data/index';
import { TAG_REGISTRY } from '../data/tags';
import type { useKyotoEngine } from '../hooks/useKyotoEngine';
import { matches, searchPlaces, tagMatches } from '../lib/place-search';
import { rectQuad, setUnrollOrigin } from '../lib/unroll';
import { WARD_KEY_LIST } from '../lib/ward-keys';
import type { FlatSpot } from '../types';
import { ReloadButton } from './ReloadButton';

// The zh load carries both names (name, jaName), so one index serves both languages. Kept here so that
// coming back from a volume draws the results at once and focus can return to one of them.
let cache: FlatSpot[] | null = null;

/** Search on top of the 御秘帖 index; while something is typed its results stand in place of the index. */
export function PlaceSearch({ engine, children }: { engine: ReturnType<typeof useKyotoEngine>; children: React.ReactNode }) {
  const { lang, t, query, setQuery, openWard, openTag, tagCounts } = engine;
  const [places, setPlaces] = useState(cache);
  const [failed, setFailed] = useState(false);
  const [wanted, setWanted] = useState(query !== '');
  // What the box shows while an input method is still composing; the search waits for the finished word.
  const [composing, setComposing] = useState<string | null>(null);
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
  const tags = useMemo(() => Object.values(TAG_REGISTRY).filter(tag => tagMatches([tag.label.zh, tag.label.ja], query)), [query]);
  const unroll = (button: HTMLElement) => setUnrollOrigin({ quad: rectQuad(button.getBoundingClientRect()) });
  // A kind that found nothing is left out of the count.
  const counted = ([['search_places', found.length], ['search_tags', tags.length]] as const)
    .filter(([, n]) => n > 0).map(([key, n]) => t(key).replace('{n}', String(n)));
  const count = !typed ? '' : !places ? t('search_loading') : counted.join(t('search_and')) || t('search_none');

  return <>
    <div className="place-search" role="search">
      <label htmlFor="place-search">{t('search_label')}</label>
      {/* compositionend may come before or after the last input event (browsers differ): both orders end in setQuery.
          The clear cross can end a composition with no compositionend, so each input event says itself whether it is composing. */}
      <input id="place-search" type="search" value={composing ?? query} placeholder={t('search_hint')} autoComplete="off" enterKeyHint="search"
        onFocus={() => setWanted(true)}
        onChange={event => {
          setWanted(true);
          const { value } = event.target;
          if ((event.nativeEvent as InputEvent).isComposing) return setComposing(value);
          setComposing(null);
          setQuery(value);
        }}
        onCompositionStart={event => setComposing(event.currentTarget.value)}
        onCompositionEnd={event => { setComposing(null); setQuery(event.currentTarget.value); }}
        // Results are already there: Enter only puts the phone's keyboard away. 229: an input method's own Enter.
        onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.keyCode !== 229) event.currentTarget.blur(); }} />
      <p role="status">{count}</p>
      {typed && failed && <p role="alert">{t('search_failed')} <ReloadButton t={t} /></p>}
    </div>
    {/* While composing, a press below the box keeps the focus: losing it commits the word and the list changes under the finger. */}
    <div style={{ display: 'contents' }} onMouseDown={composing === null ? undefined : event => event.preventDefault()}>
      {!typed ? children : <div className="search-results">
        {tags.length > 0 && <ul className="index-tags" aria-label={t('tag_filter')}>{tags.map(tag => <li key={tag.id}>
          <button type="button" data-tag-id={tag.id} onClick={event => { unroll(event.currentTarget); openTag(tag.id); }}>
            <span>{tag.label[lang]}</span><small>{tagCounts[tag.id] ?? 0}</small>
          </button>
        </li>)}</ul>}
        <ul className="search-places">{found.map(place => {
          const [shown, other] = lang === 'ja' ? [place.jaName ?? place.name, place.name] : [place.name, place.jaName ?? place.name];
          return <li key={place.id}>
            <button type="button" data-spot-id={place.id} onClick={event => { unroll(event.currentTarget); openWard(place.wardId, { spotId: place.id, focus: place.id }); }}>
              {/* A match on the other language's name shows that name too, or the result would look unasked for. */}
              <span>{shown}{!matches([shown], query) && <span lang={lang === 'ja' ? 'zh-Hant' : 'ja'}>{other}</span>}</span>
              <small>{t(place.wardId, WARD_NAMES)}・{t(place.typeId, TYPE_NAMES)}</small>
            </button>
          </li>;
        })}</ul>
      </div>}
    </div>
  </>;
}
