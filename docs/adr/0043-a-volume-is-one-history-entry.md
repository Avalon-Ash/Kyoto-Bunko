# 0043 開一卷是一筆瀏覽紀錄，網址寫出目前的區或卷

狀態：採用
日期：2026-12-22

## 背景

應用程式沒有用 `history`：在卷裡按瀏覽器或手機的上一頁會離開網站，重新載入一律回到南區的盒子，任何一卷都沒有可以分享的網址。網站是 GitHub Pages 子路徑下的單一靜態檔。

## 決定

- 網址用查詢參數：`ward`（盒子的區，預設區省略）、`volume`（區 id 或 `saved`）、`tag`（全京都的標籤卷）、`season`（訪客選的季節，今日省略）、`lang=ja`。讀寫只在 `src/lib/page-address.ts`；其他參數原樣保留；不認得的值當作沒寫。
- 紀錄與狀態的同步只在 `useKyotoEngine`。開卷的動作新增一筆；目前這筆的網址與 `history.state`（卷、來源、篩選、焦點）跟著狀態以 `replaceState` 改寫。換區、換語言、卷內篩選不新增紀錄。
- 「歸、」就是 `history.back()`，上一頁、下一頁都由 `popstate` 還原那一筆。從網址直接開的卷後面沒有站內紀錄，「歸、」改為原地關到首頁。
- 從標籤卷裡再點標籤沿用同一筆紀錄：「歸、」照 ADR 0032 回進入點，上一頁與它一致。只有從網址直接開的標籤卷例外：它後面沒有站內紀錄，沿用的話上一頁會離站，所以新增一筆。
- 歲時記的場地與御秘帖的搜尋結果也開區卷，那一處排第一（`openWard` 的 `place`）；歲時記的季節或日期、搜尋的字記在 `history.state`，歸來與重新載入都還在，但不寫進網址，所以搜尋結果不能分享（使用者 2026-12-23 收下兩個提案）。
- 收藏清單的 ID 不寫進網址（ADR 0038）：`volume=saved` 打開的是收件者自己的清單。
- 分頁標題寫出開著的卷。

## 放棄的做法

- 路徑路由：靜態主機子路徑下重新載入會 404。
- 在 effect 裡依狀態變化新增紀錄：StrictMode 與 `popstate` 會造成重複。
- 「歸、」自己改狀態、另外修補紀錄：兩套返回要各自維持一致。
- 標籤卷內再點標籤也新增紀錄：上一頁退一層、「歸、」回進入點，兩者不同步。

## 後果

- 開蓋到卷起飛之前還沒有紀錄，這段時間按上一頁是瀏覽器自己的上一頁。
- 新增可開的卷種類時，改 `page-address.ts` 與它的測試。
- `scripts/volume-history.test.mjs` 檢查紀錄筆數、返回、重新載入與直接開啟。

## 證據

- `src/lib/page-address.ts`、`src/lib/page-address.test.ts`
- `src/hooks/useKyotoEngine.ts`、`scripts/volume-history.test.mjs`
- `docs/adr/0032-one-volume-surface-one-scope-predicate.md`
- `docs/plans/2026-12-22-season-and-uiux.md`
