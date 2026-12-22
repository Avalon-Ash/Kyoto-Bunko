# 0040 盤面隨京都的季節變，物件本身不變

狀態：提議
日期：2026-12-22

## 背景

盤面全年都是同一季。使用者 2026-12-22 同意十一區都做四季：操作與構圖不變。第一版把同一個位置的樹從楓換成櫻、再換成松，使用者指出不合自然規律（「松樹怎麼生出櫻花和楓葉」）。

## 決定

- **物件不換**：每棵樹先定樹種，四季同一個位置、同一副枝幹、同一種幹的材質。換季只能是那種東西真的會發生的事：櫻與梅開花、楓與銀杏換葉落葉、橘結果、松常綠；雪只落在露天朝上的面，簷下與舞台下不積雪。`scripts/plate.test.mjs` 守住「樹不增減、不移位、幹的材質不變」。
- `plate/season.js` 存目前季節，只有 `study.js` 在建 renderer 之前寫一次：東京當天日期經 0023 的 `seasonOfMonth` 算出，網址 `?season=` 可指定。沒有 `location` 的環境（node 測試）不設季節，畫底版。
- 十一區的底版 `<區>.json` 一律是秋天，所以秋天沒有檔案。其他三季改什麼寫在 `plate/reliefs/<季>.js`，開盒時只下載當季那一個。一區在一季有三種寫法：不列（畫底版）、`mats`（只換材質，`null` 表示這件不在）、`name`＋`pieces`（換一張烘好的圖集，可再加 `mats`）。目前冬天十一區都換圖集，春天換清水與御所（開花），其餘只換材質。
- 枝幹不同的狀態（枯枝、開花、換葉）照 0035 以原本的樹圖為底圖出圖，不另起一棵；彩圖的形先由使用者確認，才出高度圖與法線圖。
- 雪是 0035「形用出圖」的例外（使用者 2026-12-22 決定保留）：不畫圖，由 `scripts/build-reliefs.py` 的 `snowfall` 從該件的高度與輪廓算出，放在圖集第三個平面的第五個覆蓋通道，底下的形與材質不動。設定檔 `<區>-<季>.json` 只寫與 `<區>.json` 不同的欄位：`snow` 厚度、`roof` 屋頂的材質與範圍、`eaves` 簷下不積雪、`snowTo` 以下不積雪。
- 雪用 `rankaku`（卵殼），粉色的櫻用 `sakuragai`（櫻貝），新葉與青葉用既有的青金 `hyomonAokin`；都是 `mat.js` 的一列，不加著色器的材質分支。構圖檔不讀季節。
- 枯枝在預設大小比一個像素細，固定從一半的覆蓋切邊會整條消失。`plate/three-pack.js` 的 `kyotoReliefCut` 依貼圖縮小的程度把切點放低，對所有浮雕件一視同仁，粗的邊最多多出四分之一像素。
- 一季有變的區，載入時的靜態圖也要有那一季的日夜兩張（`static/<區>-<季>.<day|night>.webp`）。
- 盤面的拍圖與比對工具（走 `scripts/lib/plate-env.mjs` 的 `studyUrl`）預設 `season=autumn`；走首頁網址的 `readme-shots.mjs`、`shots.mjs`、`perf-home.mjs`、`smoke.mjs` 照當天季節。

## 放棄的做法

- 用程式從露出的枝幹長出枯枝：使用者看過後判定形不及格。
- 每季各畫一張新圖：樹會換種、建築會走樣，約 75 張也超過出圖額度。
- 一張圖集放四季的件：訪客要下載用不到的季節，也會超過 4096 的邊長上限。
- 四季的件表都跟著程式下載：十一區都做時多約 100 KB（壓縮後）。
- 春天的花用一朵朵分開的五瓣花：縮小後像淡色的楓葉。花以銀為主：像積雪的松，所以以粉為主。

## 後果

- 訪客每次仍只下載一張圖集（約 240 到 520 KB）與一個季節檔。
- 加一種會隨季節變的樹，要出它的枯枝圖；松、岩、建築只要寫雪的厚度。
- 頁面開著跨過換季那天，要重新整理才會換。

## 證據

- `src/studies/toji/plate/season.js`、`src/studies/toji/plate/reliefs.js`、`src/studies/toji/plate/reliefs/winter.js`、`src/studies/toji/study.js`
- `scripts/build-reliefs.py`、`scripts/plate.test.mjs`、`scripts/static-plate.test.mjs`
- `src/studies/toji/plate/reliefs/README.md`
