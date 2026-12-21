# 0038 收藏存在本機、卷範圍新增收藏、路線網址共用查詢規則

狀態：採用
日期：2026-12-21

## 背景

旅人在手機上瀏覽各區與標籤卷時，需要把想去的景點留下、調整造訪順序並一鍵開啟 Google 地圖路線。本專案不設帳號與後端；景點列表依 ADR 0032 統一使用 `DetailView` 與 `src/lib/spot-scope.ts`，單點導航依 ADR 0005 共用 `spot.jaName` 查詢規則。

## 決定

- 收藏資料只存於瀏覽器 `localStorage`（鍵 `kyoto-bunko:saved-spots`、帶版本號 `SAVED_STORAGE_VERSION = 1`），只存景點 ID 與順序；純模組 `src/lib/saved-spots.ts` 負責讀寫、去重、跳過壞資料與不存在／已退役 ID，以及無痕模式等儲存失敗時不拋錯。
- `SpotScope` 在 `src/lib/spot-scope.ts` 新增 `{ kind: 'saved'; ids: readonly string[] }` 一種範圍；收藏卷重用 `DetailView`（卡片與地圖兩畫面），入口為 `BunkoTools` 工具列按鈕（不新增首頁第四分頁），卷內依使用者排定的順序透過 `orderSavedSpots` 排列並提供上下移動。
- Google 地圖查詢片段組裝集中於 `src/lib/google-maps.ts` 的 `buildSpotMapsQueryParts`：單點導航 `buildGoogleMapsUrl` 維持 `maps/search/`（由 `SpotCard.tsx` 再匯出以相容 ADR 0005），收藏卷多站路線 `buildGoogleMapsRoute` 使用 `maps/dir/?api=1` 共用同一份查詢組裝，上限以具名常數 `GOOGLE_MAPS_MAX_WAYPOINTS = 9`（共 11 站）控管並回傳截斷資訊供畫面明示。

## 放棄的做法

- 另建收藏專屬頁面或首頁第四分頁：違反 ADR 0032 單一卷面原則，並削弱文箱作為首頁主體的定位。
- 收藏資料寫入完整景點欄位（名稱、描述）：語系切換與資料修訂時會與正本失步，只存穩定 ID（ADR 0002）。
- 在收藏卷另寫一份 Google 地圖網址拼接，或默默截斷超過上限的站點：會與 ADR 0005 規則分叉，且旅人無法察覺後半段行程未被帶入。

## 後果

- 不需帳號、後端或新 npm 依賴即可跨頁保存行程，儲存不可用時僅退化為本次工作階段有效。
- 單點搜尋與多站路線的括號剝除、先斗町特例與跨市地名規則永不失步；`src/lib/saved-spots.test.ts`、`src/lib/google-maps.test.ts`、`src/lib/spot-scope.test.ts` 與 `scripts/location-navigation.test.mjs` 守門。
- Google Maps URLs 在手機瀏覽器未開啟原生 App 時僅支援 3 個中途點，常數採跨平台 App／桌機的 9 個中途點上限並於程式註明官方文件出處；超過手機瀏覽器收得下的站數（`GOOGLE_MAPS_MOBILE_BROWSER_MAX_ROUTE_STOPS`）時畫面多一句提示，不默默截掉。

## 證據

- `src/lib/saved-spots.ts`、`src/lib/saved-spots.test.ts`
- `src/lib/google-maps.ts`、`src/lib/google-maps.test.ts`、`src/components/SpotCard.tsx`
- `src/lib/spot-scope.ts`、`src/lib/spot-scope.test.ts`、`src/hooks/useKyotoEngine.ts`
- `src/components/BunkoTools.tsx`、`src/components/DetailView.tsx`
- `docs/adr/0005-shared-google-maps-navigation.md`、`docs/adr/0032-one-volume-surface-one-scope-predicate.md`
- `scripts/location-navigation.test.mjs`
