# 各區靜態入口頁（2026-12-24）

任務：每一區一個靜態入口頁／完成
分支 `claude/ward-entry-pages`，base `c365213`；未 push、未合併。請求模型／實際設定：Sonnet 5.6（系統提示所示），強度未確認。

## 做出什麼

- 建置時產生 22 頁（`dist/<區>/`、`dist/ja/<區>/`）、`sitemap.xml`（首頁＋22）、首頁 `<noscript>` 區連結。
- 11 張預覽圖 `public/og/<區>.jpg`，1200×630，158～165 KB。
- 簡介：資料裡現成的 `WARD_DESCS` 一句，加機械組成的事實（收錄數、各分類數、鄰近市町、帶世界遺產／國寶標籤的名單）。沒有另寫文案。

## 改了哪些檔

| 檔 | 為什麼 |
|---|---|
| `scripts/lib/entry-pages.ts`（新） | 頁面、sitemap、noscript 的唯一產生者；`SITE_URL` 正本 |
| `scripts/lib/with-entry-pages.mjs`（新） | 建置與測試共用的載入方式（資料載入器要 Vite） |
| `vite.config.ts` | 建置時寫出檔案；首頁代入站網址與 noscript |
| `index.html` | 兩處寫死的站網址改 `%SITE_URL%` |
| `scripts/og-wards.mjs`（新）、`public/og/*.jpg` | 預覽圖與可重跑的腳本（自用埠 9390 寫在腳本裡；要併進 `plate-env.mjs` 的埠清單可另做） |
| `scripts/entry-pages.test.mjs`（新） | 驗收測試 |
| `docs/adr/0047-*.md`、`docs/adr/README.md` | ADR 與索引一行（`adr:check` 要求，範圍清單外只有這一行） |

`package.json`、`deploy.yml`、`page-address.ts`、`src/` 都沒改。

## 和交辦不同或要知道的

- 「og:image 各不相同」與「每區一張」衝突：照介面做每區一張，中日共用；測試驗 11 區互不相同，title／description／canonical 驗 22 頁互不相同。
- 預覽圖用的是各區基本盤面（秋），app 現在顯示的是當季（冬）。
- 分類數含車站與公車站，所以「收錄 N 處」和 app 的數字一致。
- 開發伺服器沒有入口頁，要 build 後 preview 看。
- 盤面靜態圖改了要手動重跑 `node scripts/og-wards.mjs`。

## 圖片格式查證

用 JPG。
- ctrl.blog（2022-04-25，https://www.ctrl.blog/entry/webp-ogp/ ）：Facebook 文件沒列 WebP 但實際可顯示；引 Twitter 文件列 JPG、PNG、GIF、WebP。
- Facebook 官方頁（https://developers.facebook.com/docs/sharing/webmasters/images/ ）：只寫尺寸與 8 MB 上限，沒列格式。
- LINE 與 AVIF：沒查到官方說法。X 官方文件頁抓取回 404／402。

## 檢查

| 指令 | 退出碼 | 結果 |
|---|---|---|
| `npm run lint` | 0 | ADR 47 份通過 |
| `npx --no-install tsx validate_data.js --strict` | 0 | ERROR 0、WARN 0 |
| `npm test` | 0 | 199 通過、0 失敗 |
| `npm run build` | 0 | 只有原本的大 chunk 提醒 |

第一次 `npm test` 印過兩行 vite dep-scan「server is being restarted or closed」，測試照樣全過；第二次沒出現，單跑本包測試也沒有。PLAUSIBLE「本來就有」：既有測試用預設設定開關 Vite server，可能在掃描相依中途關掉；本包的 server 設了 `noDiscovery`。

`curl`（`vite preview`，埠 3102）抓北區與左京區中日四頁：`title`、`description`、`canonical`、三個 `hreflang`、`og:*`、`twitter:card` 都在 HTML 裡；`og/kita.jpg` 回 200 `image/jpeg`。開發伺服器首頁的站網址與 noscript 也代入正確。

## 畫面

`.shots/entry/`：北區、伏見區 × 中日 × 1440／375（首屏與 `-full`），`sheet-375.png`、`sheet-1440-full.png` 併排。
- 八種組合都沒有水平捲動；手機單欄、桌機三欄，名稱沒有截斷。
- 按鈕原本在圖下方，1440×900 首屏被切掉，改放圖上方。
- 手機上盒子圖偏小（寬約 335px），看得出是哪一區的盤，細節看不清。
- 按鈕實點：`kita/` → `?ward=W_KITA`，盒子是北區、介面中文；`ja/fushimi/` → `?ward=W_FUSHIMI&lang=ja`，盒子是伏見区、介面日文（`app-from-*.png`）。

## 交件前自審

- 開發伺服器每次載入首頁都會再開一個 Vite server：改成每次啟動只算一次。
- 資料載入失敗時載入器回空陣列，會出空頁：產生器直接讓建置失敗（開發中真的擋到一次）。
- 按鈕 href 的 `&` 沒跳脫：已跳脫。
- 沒驗：正式站（未部署）、各平台的實際連結預覽、手機實機。

## Search Console 步驟（部署上線後，用你自己的 Google 帳號）

1. 打開 https://search.google.com/search-console ，「新增資源」，選「網址前置字元」，填 `https://avalon-ash.github.io/Kyoto-Bunko/`（含最後的斜線）。
2. 驗證方式選「HTML 檔案上傳」，下載 `google….html`。檔名和內容不要改，放進 repo 的 `public/`，合併並 push 部署。
3. 用無痕視窗開 `https://avalon-ash.github.io/Kyoto-Bunko/google….html`，看得到後回 Search Console 按「驗證」。檔案之後要一直留著。
4. 左側「Sitemap」，「新增 Sitemap」填 `https://avalon-ash.github.io/Kyoto-Bunko/sitemap.xml`，按「提交」。狀態不是「成功」就點那一列看原因。

出處：https://support.google.com/webmasters/answer/9008080?hl=zh-Hant 、https://support.google.com/webmasters/answer/7451001?hl=zh-Hant 。說明頁只寫檔案放在驗證精靈指定的網址，沒有明講含子路徑的情況；放在 `/Kyoto-Bunko/` 底下是我的推論。精靈若要求主機根目錄，改選「HTML 標記」，把它給的 `<meta name="google-site-verification" …>` 貼進 `index.html` 的 `<head>`，部署後按「驗證」。
