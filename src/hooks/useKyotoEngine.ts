/**
 * @layer System / useKyotoEngine（導覽狀態引擎）
 * @module useKyotoEngine
 *
 * 本模組是應用程式的核心狀態管理大腦，所有導航狀態、
 * 過濾邏輯、資料載入皆在此集中協調。
 *
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * 管理的核心狀態
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * - lang          : 當前語系（'zh' | 'ja'），影響 locale 載入與排序
 * - mode          : 首頁分頁（`NavMode`，集合只定義在 src/lib/nav-modes.ts）；開卷時不變，歸來時回到同一頁
 * - scope         : 開著的卷（`SpotScope`：一個區、全京都的一個標籤，或本機收藏「栞」；null 表示在首頁）。ADR 0032、0038
 * - origin        : 從卷內開啟另一卷（如區卷／栞點卡片標籤，或從卷內開栞）時，記下來源卷與篩選，「歸、」回到它
 * - savedDays     : 本機收藏的景點 ID，依天分組（savedIds 是攤平後的順序；讀寫委派給 src/lib/saved-spots.ts，ADR 0038、0048）
 * - activeWard    : 栞裡的行政區 Tab（null 表示全部）；收藏不到兩區時不生效。只記在瀏覽紀錄，不寫進網址
 * - activeType    : 卷裡的類型 Tab（ALL_TYPES 或具體 typeId）
 * - activeTag     : 卷裡的標籤 Tab（null 表示未篩選）；只管篩選，不決定範圍
 * - loaded        : 已載入的景點與它們來自哪幾區（區卷載一區，標籤卷載十一區；已載入的不重載）
 *
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * 回傳的派生計算值
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * - filteredSpots : 範圍 × 類型 × 標籤過濾後排序的景點（判斷在 src/lib/spot-scope.ts，先後在 src/lib/spot-order.ts；清單與地圖同一個順序）
 * - typeCounts    : 各 typeId 在當前範圍內的景點計數（附防閃爍快取）
 * - localTags     : 當前範圍 + activeType 內景點實際使用的 tagId（標籤卷不含自己的標籤）
 * - tagCounts     : 全域靜態 tagId 計數（getTagCounts，只計算一次）
 *
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * 開卷與歸來
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * cabinetWard            : 首頁文箱現在是哪一區的盒子
 * season                 : 訪客替盒子選的季節（null 表示依京都今天的日期，ADR 0041）
 * openWard(ward, place?)  : 開該區的卷；有 place（歲時記點的場地、御秘帖的搜尋結果）時那一處排第一，歸來時焦點回到點的那一項
 * openTag(tagId, chip?)  : 御秘帖索引（無 chip）或卷裡卡片上的標籤（有 chip）開全京都的標籤卷
 * goBack()               : 有 origin 回到那一區的卷並把焦點還給那顆標籤，否則回首頁原來的分頁
 *
 * 開卷是一筆瀏覽紀錄，goBack 就是瀏覽器的上一頁；目前這筆紀錄與網址跟著狀態走（docs/adr/0043）。
 *
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * SSOT 原則與禁則
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * - 「景點在不在卷裡」只由 src/lib/spot-scope.ts 判斷；本 hook 與 UI 元件不自行比對 wardId／tagIds
 * - 禁止在 UI 元件層複製 filteredSpots 的排序邏輯（sortOrder）
 * - TYPE_TAG_GROUP_MAP 定義於 src/data/type-tag-groups.ts（由 DetailView 使用），本 hook 不持有此映射
 * - tagCounts 使用 getTagCounts()，依賴陣列為 []，禁止改為動態依賴
 */
import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Lang, FlatSpot, WardKey } from '../types';
import { loadSpotsByWard, loadAllSchemasSync, getTagCounts, getWardStats } from '../data/index';
import { isWardKey } from '../lib/ward-keys';
import { DEFAULT_NAV_MODE, type NavMode } from '../lib/nav-modes';
import { ALL_TYPES, countTypes, countWards, filterSpots, inScope, orderSavedSpots, scopeKey, tagsInScope, wardsToLoad, type SpotScope } from '../lib/spot-scope';
import { loadSavedSpots, saveSavedSpots, toggleSavedSpot, type SavedDays } from '../lib/saved-spots';
import { translate } from '../data/i18n';
import { TYPES } from '../data/types';
import { readAddress, writeAddress, type Volume } from '../lib/page-address';
import { MAKIE_LANDMARKS } from '../lib/makie-scene';
import { readingOrder } from '../lib/spot-order';
import type { AlmanacView } from '../lib/seasonal-query';
import { DEFAULT_CABINET } from '../studies/toji/collection';

/** The tabs' order, except that stations and bus stops close the list: a volume opens on what the ward is known for. */
const CARD_ORDER: Record<string, number> = { ...Object.fromEntries(Object.values(TYPES).map(type => [type.id, type.sortOrder])), T_HUB: Infinity };
const TOTAL_COUNT = Object.values(getWardStats()).reduce((a, b) => a + b, 0);
const VALID_SPOT_IDS = new Set(loadAllSchemasSync().map(spot => spot.id));

/** Sentinel returnFocusId when a volume was opened from the toolbar's saved itinerary button on Home. */
export const SAVED_TOOL_FOCUS_ID = '__saved__';

/** Card order first, then the reader's collation. */
function sortSpots(spots: FlatSpot[], lang: Lang): FlatSpot[] {
  const collator = new Intl.Collator(lang === 'zh' ? 'zh-TW' : 'ja-JP');
  const rank = (spot: FlatSpot) => CARD_ORDER[spot.typeId] ?? 9;
  return spots.sort((a, b) => (rank(a) - rank(b)) || collator.compare(a.name, b.name));
}

const WHOLE_YEAR: AlmanacView = { browse: 'year', range: null };

/** A tag chip on a card that the reader followed out of a volume; coming back focuses it again. */
export interface ChipRef { spotId: string; tagId: string }
/** The volume another volume was opened from, with its tabs as the reader left them. */
interface Origin { scope: Volume; type: string; tag: string | null; chip: ChipRef | null }
interface Loaded { lang: Lang; wards: readonly WardKey[]; spots: FlatSpot[] }
/** What a history entry keeps besides its address. from: the card that led here (a tag on it, an event's venue, a search result); it leads the list. */
interface Place { scope: Volume | null; origin: Origin | null; type: string; tag: string | null; ward?: WardKey | null; chip: ChipRef | null; from: string | null; focus: string | null; mode: NavMode; almanac?: AlmanacView; query?: string }
/** behind: the entry before this one is ours, so 「歸、」 is the browser's Back. */
interface Entry { behind?: boolean; place?: Place }

/** The place the current history entry names: what it kept, if that still matches the address, else what the address says. */
function placeHere(): Place {
  const { volume } = readAddress(window.location.search);
  const kept = (window.history.state as Entry | null)?.place;
  if (kept && scopeKey(kept.scope as SpotScope | null) === scopeKey(volume as SpotScope | null)) return kept;
  const focus = !volume ? null : volume.kind === 'saved' ? SAVED_TOOL_FOCUS_ID : volume.id;
  return { scope: volume, origin: null, type: ALL_TYPES, tag: null, chip: null, from: null, focus, mode: DEFAULT_NAV_MODE };
}

export function useKyotoEngine() {
  const [start] = useState(() => ({ place: placeHere(), address: readAddress(window.location.search) }));
  const [lang, setLang] = useState<Lang>(start.address.lang);
  const [mode, setMode] = useState<NavMode>(start.place.mode);
  // What the reader typed into the 御秘帖 search; kept with the history entry so Back shows the same results.
  const [query, setQuery] = useState(start.place.query ?? '');
  const [rawScope, setRawScope] = useState<Volume | null>(start.place.scope);
  const [origin, setOrigin] = useState<Origin | null>(start.place.origin);
  const [activeType, setActiveType] = useState<string>(start.place.type);
  const [activeTag, setActiveTag] = useState<string | null>(start.place.tag);
  const [chosenWard, setChosenWard] = useState<WardKey | null>(start.place.ward ?? null);
  const [cabinetWard, setCabinetWard] = useState<string>(start.address.ward ?? DEFAULT_CABINET);
  // null: the season Kyoto is in today (docs/adr/0041).
  const [season, setSeason] = useState(start.address.season);
  const [loaded, setLoaded] = useState<Loaded>({ lang, wards: [], spots: [] });
  const [savedDays, setSavedDays] = useState<SavedDays>(() => loadSavedSpots(VALID_SPOT_IDS));
  const savedIds = useMemo(() => savedDays.flat(), [savedDays]);
  // The place the reader last opened from the home page, so returning to it can put focus back.
  const [returnFocusId, setReturnFocusId] = useState<string | null>(start.place.focus);
  // The card chip to focus when a volume comes back from a tag volume.
  const [returnChip, setReturnChip] = useState<ChipRef | null>(start.place.chip);
  const [cameFrom, setCameFrom] = useState<string | null>(start.place.from);
  const [almanac, setAlmanac] = useState(start.place.almanac ?? WHOLE_YEAR);

  const scope = useMemo<SpotScope | null>(
    () => rawScope?.kind === 'saved' ? { kind: 'saved', ids: savedIds } : rawScope,
    [rawScope, savedIds]
  );
  const originScope = useMemo<SpotScope | null>(
    () => origin ? (origin.scope.kind === 'saved' ? { kind: 'saved', ids: savedIds } : origin.scope) : null,
    [origin, savedIds]
  );

  // 用於保留切換時的計數，防止閃爍為 0
  const previousTypeCounts = useRef<Record<string, number>>({});

  // A volume waits only for wards it does not have yet: a ward opened from a tag volume is already loaded.
  const neededWards = scope ? wardsToLoad(scope) : [];
  const isLoading = neededWards.length > 0 && (loaded.lang !== lang || !neededWards.every(ward => loaded.wards.includes(ward)));
  useEffect(() => {
    if (!scope || !isLoading) return;
    let isMounted = true;
    const wards = wardsToLoad(scope);
    Promise.all(wards.map(ward => loadSpotsByWard(ward, lang)))
      .then(results => { if (isMounted) setLoaded({ lang, wards, spots: results.flat() }); });
    return () => { isMounted = false; };
  }, [scope, lang, isLoading]);
  const loadedSpots = loaded.spots;

  // Stable per language: map clusters and other memoised views depend on it.
  const t = useCallback((key: string, dict?: Record<string, Partial<Record<Lang, string>>>) => translate(key, lang, dict), [lang]);

  const toggleLang = useCallback(() => setLang(prev => (prev === 'zh' ? 'ja' : 'zh')), []);

  const switchMode = (newMode: NavMode) => {
    // Another tab starts afresh; the current one keeps what the reader chose.
    if (newMode !== mode) {
      setAlmanac(WHOLE_YEAR);
      setReturnFocusId(null);
    }
    setRawScope(null);
    setOrigin(null);
    setActiveType(ALL_TYPES);
    setActiveTag(null);
    setChosenWard(null);
    setQuery('');
    setMode(newMode);
  };

  /** Every change to 栞: one of the edits in saved-spots.ts, which hands back the same days when it changes nothing. */
  const editSaved = useCallback((edit: (days: SavedDays) => SavedDays) => {
    setSavedDays(prev => {
      const next = edit(prev);
      if (next !== prev) saveSavedSpots(next);
      return next;
    });
  }, []);
  const toggleSaved = useCallback((spotId: string) => editSaved(days => toggleSavedSpot(days, spotId, VALID_SPOT_IDS)), [editSaved]);

  // Only 栞 has a ward tab. A choice that no longer holds (the last place in it unsaved, or one ward left) is all wards.
  const wardCounts = useMemo(() => scope?.kind === 'saved' ? countWards(loadedSpots, scope) : [], [loadedSpots, scope]);
  const activeWard = isLoading || (wardCounts.length > 1 && wardCounts.some(([id]) => id === chosenWard)) ? chosenWard : null;
  const wardSpots = useMemo(
    () => activeWard ? loadedSpots.filter(spot => inScope(spot, { kind: 'ward', id: activeWard })) : loadedSpots,
    [loadedSpots, activeWard]
  );
  /** The ward tab sits above the type and tag tabs: choosing one starts those afresh. */
  const chooseWard = useCallback((ward: WardKey | null) => {
    setChosenWard(ward);
    setActiveType(ALL_TYPES);
    setActiveTag(null);
  }, []);

  const typeCounts = useMemo(() => {
    // Keep the last counts only while the next place is loading, so tabs do not flash to zero.
    if (isLoading) return previousTypeCounts.current;
    if (!scope) return {};
    const counts = countTypes(wardSpots, scope);
    if (Object.keys(counts).length > 0) previousTypeCounts.current = counts;
    return counts;
  }, [wardSpots, isLoading, scope]);

  const filteredSpots = useMemo(() => {
    if (!scope) return [];
    const matched = filterSpots(wardSpots, scope, activeType, activeTag);
    // The saved itinerary keeps the reader's own order.
    if (scope.kind === 'saved') return orderSavedSpots(matched, scope.ids);
    const onTheLid = scope.kind === 'ward' ? MAKIE_LANDMARKS.find(item => item.wardId === scope.id)?.spotId : undefined;
    return readingOrder(sortSpots(matched, lang), [cameFrom ?? undefined, onTheLid]);
  }, [scope, activeType, activeTag, lang, wardSpots, cameFrom]);

  const localTags = useMemo(() => scope ? tagsInScope(wardSpots, scope, activeType) : [], [wardSpots, scope, activeType]);

  const tagCounts = useMemo<Record<string, number>>(() => getTagCounts(), []);

  // Navigation callbacks read the open volume through a ref so card handlers stay referentially stable.
  const view = useRef<Place>(start.place);
  view.current = { scope: rawScope, origin, type: activeType, tag: activeTag, ward: chosenWard, chip: returnChip, from: cameFrom, focus: returnFocusId, mode, almanac, query };

  // The current history entry mirrors the state, so a reload and a way back through history show it again.
  // Replacing only: entries are added where the reader opens a volume.
  useEffect(() => {
    const entry: Entry = { behind: (window.history.state as Entry | null)?.behind, place: view.current };
    const ward = cabinetWard === DEFAULT_CABINET ? null : cabinetWard as WardKey;
    const { pathname, search, hash } = window.location;
    window.history.replaceState(entry, '', pathname + writeAddress(search, { ward, volume: rawScope, lang, season }) + hash);
  }, [rawScope, origin, activeType, activeTag, chosenWard, returnChip, cameFrom, returnFocusId, mode, almanac, query, cabinetWard, lang, season]);

  /** One history entry for a volume about to open; `left` is what coming back to this one restores. */
  const addEntry = useCallback((left: Partial<Place>) => {
    const entry: Entry = window.history.state ?? {};
    window.history.replaceState({ ...entry, place: { ...view.current, ...left } }, '');
    window.history.pushState({ behind: true } satisfies Entry, '');
  }, []);

  // history.back() is asynchronous: a second 「歸、」 before it lands would leave two steps at once.
  const leaving = useRef(false);
  useEffect(() => {
    const onPopState = () => {
      leaving.current = false;
      const place = placeHere();
      setRawScope(place.scope);
      setOrigin(place.origin);
      setActiveType(place.type);
      setActiveTag(place.tag);
      setChosenWard(place.ward ?? null);
      setReturnChip(place.chip);
      setCameFrom(place.from);
      setReturnFocusId(place.focus);
      setMode(place.mode);
      setAlmanac(place.almanac ?? WHOLE_YEAR);
      setQuery(place.query ?? '');
      setCabinetWard(readAddress(window.location.search).ward ?? DEFAULT_CABINET);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const showVolume = useCallback((next: Volume, from: string | null = null) => {
    setRawScope(next);
    setActiveType(ALL_TYPES);
    setActiveTag(null);
    setChosenWard(null);
    setReturnChip(null);
    setCameFrom(from);
  }, []);

  /** The cabinet opens its ward's volume; an almanac venue or a search result opens it with that place first. */
  const openWard = useCallback((ward: string, place?: { spotId: string; focus: string }) => {
    // A volume already open (Forward while the lid was still opening) is not replaced by the box's late hand-over.
    if (!isWardKey(ward) || view.current.scope) return;
    const focus = place?.focus ?? ward;
    addEntry({ focus });
    setReturnFocusId(focus);
    setOrigin(null);
    showVolume({ kind: 'ward', id: ward }, place?.spotId);
  }, [addEntry, showVolume]);

  /** One tag across Kyoto: from the 御秘帖 index (no chip), or from a card's chip inside a volume. */
  const openTag = useCallback((tagId: string, chip?: ChipRef) => {
    const from = view.current;
    if (!from.scope) {
      addEntry({ focus: tagId });
      setReturnFocusId(tagId);
      setOrigin(null);
    } else if (chip && (from.scope.kind !== 'tag' || !(window.history.state as Entry | null)?.behind)) {
      addEntry({ chip });
      setOrigin({ scope: from.scope, type: from.type, tag: from.tag, chip });
    }
    // From a tag volume the entry is reused and the way back stays where it was: 「歸、」 always returns to the entry point.
    // Not from one opened by its address: with no entry of ours behind it, Back would leave the site.
    showVolume({ kind: 'tag', id: tagId }, chip?.spotId);
  }, [addEntry, showVolume]);

  /**
   * 「歸、」: the browser's Back, which restores the entry behind. A volume opened from its address has none:
   * it closes onto the home page, without leaving the site.
   */
  const goBack = useCallback(() => {
    if ((window.history.state as Entry | null)?.behind) {
      if (!leaving.current) window.history.back();
      leaving.current = true;
      return;
    }
    setRawScope(null);
    setActiveType(ALL_TYPES);
    setActiveTag(null);
    setChosenWard(null);
  }, []);

  /** Opens the saved itinerary volume ("栞"), or returns if it is already open. */
  const openSaved = useCallback(() => {
    const from = view.current;
    if (from.scope?.kind === 'saved') {
      goBack();
      return;
    }
    if (!from.scope) {
      addEntry({ focus: SAVED_TOOL_FOCUS_ID });
      setReturnFocusId(SAVED_TOOL_FOCUS_ID);
      setOrigin(null);
    } else {
      addEntry({});
      setOrigin({ scope: from.scope, type: from.type, tag: from.tag, chip: null });
    }
    showVolume({ kind: 'saved' });
  }, [addEntry, goBack, showVolume]);

  const chipReturned = useCallback(() => setReturnChip(null), []);

  return {
    lang,
    mode,
    cabinetWard,
    setCabinetWard,
    season,
    setSeason,
    scope,
    origin: originScope,
    activeType,
    isLoading,
    switchMode,
    setActiveType,
    t,
    toggleLang,
    openWard,
    query,
    setQuery,
    openTag,
    openSaved,
    goBack,
    savedIds,
    savedDays,
    toggleSaved,
    editSaved,
    filteredSpots,
    typeCounts,
    activeTag,
    setActiveTag,
    activeWard,
    wardCounts,
    chooseWard,
    localTags,
    tagCounts,
    returnFocusId,
    almanac,
    setAlmanac,
    returnChip,
    chipReturned,
    totalCount: TOTAL_COUNT,
  };
}
