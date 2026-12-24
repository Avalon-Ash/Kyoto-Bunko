# 0049 地標的圖示依類型、相撞順序依標籤

狀態：採用
日期：2026-12-24

## 背景

0044 的地標只有寺社（塔形），相撞順序是正在看的、世界遺產、國寶、其他。2026-12-24 車站、設施、自然景點上地圖（使用者選定沿用篩選列的類別圖示）。把寺社以外全部排到寺社之後的版本，讓原本就在圖上的京都塔、錦市場、竹林小徑降級，手機寬度下天龍寺因此變小、京都塔與錦市場不畫。

本份修訂 0044 的相撞順序與圖示兩點；0044 的其餘決定不變。

## 決定

- 寺社（`T_TEMPLE`）畫塔形；其他類型用 `typeMotifs` 對到的篩選列類別圖示，不另列對應表。
- 相撞順序：正在看的、世界遺產、國寶、〔寺社，以及帶「打卡」標籤的其他類型〕、其餘。順序由景點的類型與標籤決定，不記「哪一批加的」。
- 決定順序的標籤只列在 `src/lib/map-landmarks.ts`（`HERITAGE_TAGS`、`TEMPLE_LEVEL_TAGS`）。
- 最後一級（`isMinorLandmark`）的圖示與名稱，排在其他地標的圖示與名稱都排完之後；點開的那一處不受此限。
- 分區印只在其他代價都是 0 的空位之間避開最後一級的圖示（`SEAL_COST.minorIcon`）。
- 同一級之間照清單順序；清單把交通排最後，車站最先讓位。

## 放棄的做法

- 寺社以外一律排後：原有的熱門地點降級，手機寬度有四處地標變差（`docs/agent-runs/2026-12-24-map-facilities-stations.md`）。
- 按加入批次分級：資料裡沒有批次，要另立名單。
- 最後一級和寺社同代價讓分區印避開：部分區的寺社圖示變少。
- 另畫一套地圖圖示：使用者選定沿用類別圖示。

## 後果

- 給非寺社景點加「打卡」標籤，會改變它在地圖上的先後。
- 手機寬度的開場縮放級，最後一級常常不畫，放大才出現。
- 最後一級的圖示緊鄰寺社時，寺社的觸控框由 44px 縮成 24px（0044「畫在指下的就是打開的」）。
- 守門：`src/lib/map-landmarks.test.ts`、`src/lib/map-labels.test.ts`；逐名比對用 `scripts/map-landmarks.mjs`。

## 證據

- `src/lib/map-landmarks.ts`、`src/lib/map-labels.ts`、`src/components/ClusterMap.tsx`
- `docs/adr/0044-landmarks-stay-put-seals-are-one-line.md`
- `docs/agent-runs/2026-12-24-map-facilities-stations.md`
