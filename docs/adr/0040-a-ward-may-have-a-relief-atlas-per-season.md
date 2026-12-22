# 0040 一區可以每季各有一張浮雕圖集，季節在進盒前定一次

狀態：提議
日期：2026-12-22

## 背景

盤面全年都是紅葉。使用者 2026-12-22 同意先試東山的春與冬：操作不變、構圖與建築不動，只換樹、落花與積雪。0035 規定一區一張圖集。

## 決定

- `plate/season.js` 存目前季節，只有 `study.js` 在建 renderer 之前寫一次。季節由東京當天日期與 0023 的 `seasonOfMonth` 算出，網址 `?season=spring|summer|autumn|winter` 可指定。沒有 `location` 的環境（node 測試）不設季節，畫原本的盤面。
- `plate/reliefs.js` 的 `ATLASES[區].seasons[季]` 是整張替換的圖集。某季沒有登記就用原本那張；登記了的季節少了某一件，那一件不畫；沒有任何一季有的名字會報錯。
- 構圖檔不讀季節。同一件在各季同名、同位置，只換圖與材質。
- `reliefs/<區>-<季>.json` 只寫與 `<區>.json` 不同的欄位（`null` 表示這一季沒有那個欄位或那一件），其餘跟著基底走，由 `scripts/build-reliefs.py <區>-<季>` 烘成完整的一張。
- 雪用 `rankaku`（卵殼），粉色的櫻用 `sakuragai`（櫻貝），各是 `mat.js` 的一列，不加著色器分支。
- 有季節圖集的區，載入時的靜態圖也要有那一季的日夜兩張（`static/<區>-<季>.<day|night>.webp`）。
- 盤面的拍圖與比對工具（走 `scripts/lib/plate-env.mjs` 的 `studyUrl`）預設 `season=autumn`，結果不隨日期變。走首頁網址的 `readme-shots.mjs`、`shots.mjs`、`perf-home.mjs`、`smoke.mjs` 照當天季節。

## 放棄的做法

- 一張圖集放四季的件：訪客要下載用不到的季節，也會超過 4096 的邊長上限。
- 春天的花用一朵朵分開的五瓣花：縮小後像淡色的楓葉，改成圓花雲。花以銀為主：像積雪的松，改以粉為主。
- 在構圖檔依季節分支：同一個位置要在多處各寫一次。
- 春天在舞台下加一排櫻：試過，壓到水池與旁邊的樹，也改了構圖。

## 後果

- 訪客每次仍只下載一張圖集：東山春 377 KB、冬 356 KB，原本的約 400 KB。但各季的件表（`<區>-<季>.js`）跟著程式一起下載，東山兩季約 45 KB（壓縮後約 9 KB）；十一區都做兩季約壓縮後 100 KB，鋪開前要改成只載當季。
- 每多一區一季，要出圖、烘圖集、拍兩張靜態圖，repo 約多 0.6 MB。
- 頁面開著跨過換季那天，要重新整理才會換。

## 證據

- `src/studies/toji/plate/season.js`、`src/studies/toji/plate/reliefs.js`、`src/studies/toji/study.js`
- `scripts/build-reliefs.py`、`scripts/plate.test.mjs`、`scripts/static-plate.test.mjs`
- `src/studies/toji/plate/reliefs/README.md`
