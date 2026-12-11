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
 * - scope         : 開著的卷（`SpotScope`：一個區，或全京都的一個標籤；null 表示在首頁）。ADR 0032
 * - origin        : 從區卷點卡片標籤開標籤卷時，記下那一區的卷（含當時的 Tab 與被點的標籤），「歸、」回到它
 * - activeType    : 卷裡的類型 Tab（ALL_TYPES 或具體 typeId）
 * - activeTag     : 卷裡的標籤 Tab（null 表示未篩選）；只管篩選，不決定範圍
 * - loaded        : 已載入的景點與它們來自哪幾區（區卷載一區，標籤卷載十一區；已載入的不重載）
 *
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * 回傳的派生計算值
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * - filteredSpots : 範圍 × 類型 × 標籤過濾後排序的景點（判斷在 src/lib/spot-scope.ts）
 * - typeCounts    : 各 typeId 在當前範圍內的景點計數（附防閃爍快取）
 * - localTags     : 當前範圍 + activeType 內景點實際使用的 tagId（標籤卷不含自己的標籤）
 * - tagCounts     : 全域靜態 tagId 計數（getTagCounts，只計算一次）
 *
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * 開卷與歸來
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * openWard(wardId)       : 文箱開該區的卷
 * openTag(tagId, chip?)  : 御秘帖索引（無 chip）或卷裡卡片上的標籤（有 chip）開全京都的標籤卷
 * goBack()               : 有 origin 回到那一區的卷並把焦點還給那顆標籤，否則回首頁原來的分頁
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
import { loadSpotsByWard, getTagCounts, getWardStats } from '../data/index';
import { isWardKey } from '../lib/ward-keys';
import { DEFAULT_NAV_MODE, type NavMode } from '../lib/nav-modes';
import { ALL_TYPES, countTypes, filterSpots, tagsInScope, wardsToLoad, type SpotScope } from '../lib/spot-scope';
import { translate } from '../data/i18n';
import { TYPES } from '../data/types';

const TYPE_ORDER: Record<string, number> = Object.fromEntries(Object.values(TYPES).map(type => [type.id, type.sortOrder]));
const TOTAL_COUNT = Object.values(getWardStats()).reduce((a, b) => a + b, 0);
/** Category order first, then the reader's collation. */
function sortSpots(spots: FlatSpot[], lang: Lang): FlatSpot[] {
  const collator = new Intl.Collator(lang === 'zh' ? 'zh-TW' : 'ja-JP');
  return spots.sort((a, b) => ((TYPE_ORDER[a.typeId] ?? 9) - (TYPE_ORDER[b.typeId] ?? 9)) || collator.compare(a.name, b.name));
}

/** A tag chip on a card that the reader followed out of a volume; coming back focuses it again. */
export interface ChipRef { spotId: string; tagId: string }
/** The ward volume a tag volume was opened from, with its tabs as the reader left them. */
interface Origin { scope: SpotScope; type: string; tag: string | null; chip: ChipRef }
interface Loaded { lang: Lang; wards: readonly WardKey[]; spots: FlatSpot[] }

export function useKyotoEngine() {
  const [lang, setLang] = useState<Lang>('zh');
  const [mode, setMode] = useState<NavMode>(DEFAULT_NAV_MODE);
  const [scope, setScope] = useState<SpotScope | null>(null);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [activeType, setActiveType] = useState<string>(ALL_TYPES);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Loaded>({ lang, wards: [], spots: [] });
  // The place the reader last opened from the home page, so returning to it can put focus back.
  const [returnFocusId, setReturnFocusId] = useState<string | null>(null);
  // The card chip to focus when a ward volume comes back from a tag volume.
  const [returnChip, setReturnChip] = useState<ChipRef | null>(null);

  // 用於保留切換時的計數，防止閃爍為 0
  const previousTypeCounts = useRef<Record<string, number>>({});

  // A volume waits only for wards it does not have yet: a ward opened from a tag volume is already loaded.
  const isLoading = scope !== null && (loaded.lang !== lang || !wardsToLoad(scope).every(ward => loaded.wards.includes(ward)));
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
    setScope(null);
    setOrigin(null);
    setActiveType(ALL_TYPES);
    setActiveTag(null);
    setMode(newMode);
  };

  const typeCounts = useMemo(() => {
    // Keep the last counts only while the next place is loading, so tabs do not flash to zero.
    if (isLoading) return previousTypeCounts.current;
    if (!scope) return {};
    const counts = countTypes(loadedSpots, scope);
    if (Object.keys(counts).length > 0) previousTypeCounts.current = counts;
    return counts;
  }, [loadedSpots, isLoading, scope]);

  const filteredSpots = useMemo(
    () => scope ? sortSpots(filterSpots(loadedSpots, scope, activeType, activeTag), lang) : [],
    [scope, activeType, activeTag, lang, loadedSpots]);

  const localTags = useMemo(() => scope ? tagsInScope(loadedSpots, scope, activeType) : [], [loadedSpots, scope, activeType]);

  const tagCounts = useMemo<Record<string, number>>(() => getTagCounts(), []);

  // openTag reads the open volume through a ref, so the cards' handler stays the same object between renders.
  const view = useRef({ scope, activeType, activeTag });
  view.current = { scope, activeType, activeTag };

  const showVolume = useCallback((next: SpotScope) => {
    setScope(next);
    setActiveType(ALL_TYPES);
    setActiveTag(null);
    setReturnChip(null);
  }, []);

  /** The cabinet opens its ward's volume. */
  const openWard = useCallback((ward: string) => {
    if (!isWardKey(ward)) return;
    setReturnFocusId(ward);
    setOrigin(null);
    showVolume({ kind: 'ward', id: ward });
  }, [showVolume]);

  /** One tag across Kyoto: from the 御秘帖 index (no chip), or from a card's chip inside a volume. */
  const openTag = useCallback((tagId: string, chip?: ChipRef) => {
    const from = view.current;
    if (!from.scope) {
      setReturnFocusId(tagId);
      setOrigin(null);
    } else if (from.scope.kind === 'ward' && chip) {
      setOrigin({ scope: from.scope, type: from.activeType, tag: from.activeTag, chip });
    }
    // From a tag volume the way back stays where it was: 「歸、」 always returns to the entry point.
    showVolume({ kind: 'tag', id: tagId });
  }, [showVolume]);

  /** 「歸、」: back to the ward volume this tag volume came from, else to the home tab the reader left. */
  const goBack = useCallback(() => {
    if (origin) {
      setScope(origin.scope);
      setActiveType(origin.type);
      setActiveTag(origin.tag);
      setReturnChip(origin.chip);
      setOrigin(null);
      return;
    }
    setScope(null);
    setActiveType(ALL_TYPES);
    setActiveTag(null);
  }, [origin]);

  const chipReturned = useCallback(() => setReturnChip(null), []);

  return {
    lang,
    mode,
    scope,
    origin: origin?.scope ?? null,
    activeType,
    isLoading,
    switchMode,
    setActiveType,
    t,
    toggleLang,
    openWard,
    openTag,
    goBack,
    filteredSpots,
    typeCounts,
    activeTag,
    setActiveTag,
    localTags,
    tagCounts,
    returnFocusId,
    returnChip,
    chipReturned,
    totalCount: TOTAL_COUNT,
  };
}
