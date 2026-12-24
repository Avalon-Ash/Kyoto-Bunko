# 0047 各區靜態入口頁由資料在建置時產生

狀態：採用
日期：2026-12-24

## 背景

十一區共用一份 `index.html`。連結預覽與多數搜尋爬蟲不執行 JavaScript，看到的每一區都一樣。使用者 2026-12-24 選定做有內容的介紹頁，每區中、日各一頁。

## 決定

- 網址：中文 `<站根>/<區代稱>/`，日文 `<站根>/ja/<區代稱>/`；代稱由區 id 去掉 `W_` 轉小寫，不另列表。
- 唯一產生者是 `scripts/lib/entry-pages.ts`：頁面、`sitemap.xml`、首頁的 `<noscript>` 區連結都由資料正本組出，`vite.config.ts` 在建置時寫進 `dist/`。不手寫任何一區的內容。
- 站的絕對網址只定義在該檔的 `SITE_URL`；`index.html` 寫 `%SITE_URL%`。
- 資料載入用 `import.meta.glob`，所以產生器一律經 `scripts/lib/with-entry-pages.mjs`（暫時的 Vite server）載入，建置與測試同一條路。
- 入口頁是純 HTML 與內嵌 CSS（內嵌 `src/theme.css`，ADR 0007），不載入 app 的程式。按鈕用 `writeAddress` 寫出 ADR 0043 的 `ward`、`lang` 參數；0043 的規則與行為不變。
- 預覽圖每區一張（中日共用、圖上不寫字）：`public/og/<代稱>.jpg`，1200×630、不超過 200 KB，由 `scripts/og-wards.mjs` 從靜態盤面圖合成後提交。
- 不放 `robots.txt`：專案頁在子路徑，爬蟲只讀主機根目錄的。

## 放棄的做法

- 在 app 裡用路徑路由或動態改 meta：不跑 JavaScript 的爬蟲看不到，靜態主機子路徑重新載入會 404（0043）。
- 把產生好的 HTML 提交進 repo：資料一改就過期。
- 建置後另跑一支 node／tsx 腳本：資料載入器的 `import.meta.glob` 只有 Vite 認得，要避開就得再列一次十一個資料檔。

## 後果

- 新增或改名景點，下次建置頁面自動跟著變。
- 盤面靜態圖改了要手動重跑 `scripts/og-wards.mjs`，預覽圖不會自己更新。
- 開發伺服器不提供入口頁，看成品要 `npm run build` 後 `vite preview`。
- `scripts/entry-pages.test.mjs` 檢查頁數、各頁 meta、地點清單、sitemap 與站內連結。

## 證據

- `scripts/lib/entry-pages.ts`、`scripts/lib/with-entry-pages.mjs`、`vite.config.ts`
- `scripts/og-wards.mjs`、`scripts/entry-pages.test.mjs`
- `docs/adr/0043-a-volume-is-one-history-entry.md`
- `docs/adr/0007-single-theme-token-ssot.md`
