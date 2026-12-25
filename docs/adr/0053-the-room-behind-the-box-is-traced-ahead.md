# 0053 盒子後面的房間用光追預先算成圖，盒子照舊即時畫

狀態：採用
日期：2026-12-25

## 背景

首頁文箱後面原本整面是 2D canvas 畫的紙、各區紋樣、金霞帶與夜間的光（0008 的背景一條、0052 的「背景紙的光」）。使用者 2026-12-25：「背景要不要也換一下?真實點，在紙台上有窗看的到景?你3D直接出?」，看過光追草稿後同意：文箱放在書院的桌上、半開的障子看得到院子、盒子縮小約一成半、四季換窗外的景、金霞帶拿掉。

相機是固定的正交相機（`plate/camera.js`）；盒子畫在透明畫布上，影子與手上的燭在紙平面上即時算（0051、0052）。

## 決定

- 房間（桌、紙、窗、院子、燭台）由 `scripts/bake-room.py` 用 Mitsuba 3 預先算成圖：`src/studies/toji/plate/room/<季>.<day|night|moon>.<wide|tall>.avif`。圖裡沒有盒子，也沒有盒子的影子；產物不手改。
- 圖和盒子用同一台相機。圖涵蓋的相機平面矩形只寫在 `plate/static-layout.js` 的 `ROOM_REF`，由 `view.js` 的取景（`BASE_HALF`、`HOME_RISE`、`ROOM_ASPECT`）導出；`backdrop.js` 用 `pictureLayout` 把圖鋪在畫布後面，放大與平移跟著走。`wide` 給寬不小於高的舞台，`tall` 給其他。
- 取景只在 `view.js`。靜態盒圖的參考框固定為 950×680（`REF_W`、`REF_H`），不隨取景變，所以改取景不必重拍靜態圖。
- 房間裡網站也要知道的尺寸只寫在 `plate/room.js` 的 `SHOIN`（紙、窗的開口與敷居、桌色、燭台底座）。烘圖腳本經 `scripts/room-places.mjs` 讀它、`ROOM`、相機與紙色，不在 Python 重打（延續 0046）。
- 夜間兩張：`moon`（燭未點）墊底，`night`（燭點著）疊上，透明度跟點燭的進度。`backdrop.js` 不自己算光。
- 各區紋樣與夜間的透かし只落在桌上那張紙：正交相機下，紙面到螢幕是一個仿射變換。手上的燭只照紙與桌面；飄落物裁在窗的開口裡。
- 尺度：屋內用真實尺寸（盒蓋寬當 40 cm），院子裡的東西先寫真實尺寸再乘同一個比例（`GARDEN_SCALE`）。燈籠與燭台是 `scripts/room/*.sculta` 產生的 OBJ；燭台底座的半徑由測試對照 `SHOIN.stand`。
- 金霞帶與畫出來的障子光拿掉。

## 放棄的做法

- 房間也用 three.js 即時畫：首次開啟要多編譯一批著色器，間接光與柔和的影子也算不出來。
- 把盒子一起烘進圖：開蓋、傾斜、手上的燭都會失效（0046 已放棄烘整張成品圖）。
- 院子照真實尺寸：正交相機沒有遠近，畫面裡只看得到一小塊地，燈籠比盒子還大。
- 每區各一套房間圖：十一區 × 四季 × 三種光，下載量與重烘時間不值得；各區的差別留在紋樣與盒子本身。
- 窗做成雪見障子（下半嵌玻璃）：實物的下桟約 9 cm，俯視的畫面裡窗外只剩一條；付書院的窗本來就是直接立在板上的書院障子。

## 後果

- 補充 0008：背景不再用 Canvas 2D 畫和紙與霞帶，`CABINET_SILHOUETTE` 已刪。補充 0052：紙上的光不再由 `backdrop.js` 的 `paintLight` 算；改了 `ROOM.candle` 除了重出影子圖與夜間靜態圖，也要重烘房間圖。0051 不變。
- 首頁多下載一張房間圖（夜間兩張）：日間一張 84～136 KB，夜間兩張合計約 120～190 KB（冬季，AVIF）。
- 改了相機方向、取景或 `ROOM_ASPECT`、`SHOIN`、`ROOM.candle`、紙色，都要重烘：`python scripts/bake-room.py <季>`，一季約 2 分鐘，要 NVIDIA 顯示卡與裝了 Mitsuba 3 的 Python。GPU 累加有微小差異，重烘不是逐位元相同。
- 寬高比超過約 3.2 的舞台左右會露出底色。某一季還沒有圖時用冬天的。
- 盒子的影子只算到紙平面；站起來的造形在紙上沒有影子（0051 已記）。

## 證據

- `scripts/bake-room.py`、`scripts/room-places.mjs`、`scripts/room/lantern.sculta`、`scripts/room/shokudai.sculta`
- `src/studies/toji/backdrop.js`、`src/studies/toji/view.js`、`src/studies/toji/plate/static-layout.js`、`src/studies/toji/plate/room-picture.js`、`src/studies/toji/plate/room.js`、`src/studies/toji/plate/ground-shadow.js`
- `scripts/static-plate.test.mjs`、`scripts/backdrop-room.test.mjs`、`scripts/room.test.mjs`、`scripts/bunko-zoom.test.mjs`
- `docs/plans/2026-12-25-shoin-room.md`、`docs/adr/0046-still-light-is-traced-ahead-and-baked.md`、`docs/adr/0051-the-boxs-shadow-is-worked-out-on-the-paper.md`、`docs/adr/0052-by-night-one-candle-lights-everything.md`
