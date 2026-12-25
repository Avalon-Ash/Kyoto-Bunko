# 0053 盒子後面的房間用光追預先算成圖，盒子照舊即時畫

狀態：採用
日期：2026-12-25

## 背景

首頁文箱後面原本整面是 2D canvas 畫的紙、各區紋樣、金霞帶與夜間的光（0008 的背景一條、0052 的「背景紙的光」）。使用者 2026-12-25：「背景要不要也換一下?真實點，在紙台上有窗看的到景?你3D直接出?」，看過光追草稿後同意：文箱放在書院的桌上、拉開的障子看得到院子、盒子縮小約一成半、四季換窗外的景、金霞帶拿掉。

相機是固定的正交相機（`plate/camera.js`）；盒子畫在透明畫布上，影子與手上的燭在紙平面上即時算（0051、0052）。

## 決定

- 房間（桌、紙、窗、院子、燭台）由 `scripts/bake-room.py` 用 Mitsuba 3 預先算成圖：`src/studies/toji/plate/room/<季>.<day|night|moon>.<wide|tall>.avif`，每季六張。圖裡沒有盒子，也沒有盒子的影子；產物不手改。
- 圖和盒子用同一台相機。圖涵蓋的相機平面矩形只寫在 `plate/static-layout.js` 的 `ROOM_REF`，由 `view.js` 的取景（`BASE_HALF`、`HOME_RISE`、`ROOM_ASPECT`）與頁首的高度（`ROOM_HEAD`）導出；`backdrop.js` 用 `pictureLayout` 把圖鋪在畫布後面，放大與平移跟著走。`wide` 給寬不小於高的舞台，`tall` 給其他。
- 取景只在 `view.js`。靜態盒圖的參考框固定為 950×680（`REF_W`、`REF_H`），不隨取景變，所以改取景不必重拍靜態圖。
- 房間裡網站也要知道的尺寸只寫在 `plate/room.js`：`SHOIN`（紙、窗的開口與敷居、桌色、燭台底座）與 `CANDLESTICK`（燭台的外形，紋樣與手上的燭要讓開它）。烘圖腳本經 `scripts/room-places.mjs` 讀它們、`ROOM`、相機與紙色，不在 Python 重打（延續 0046）；燭台模型依 `SHOIN.stand` 縮放。
- 烘圖把當時的網站數字摘要與每季的圖寫進 `room/manifest.json`；`scripts/room-pictures.test.mjs` 比對：網站數字變了沒重烘、圖的像素不等於 `ROOM_REF`、登記的季節缺圖，都會紅。
- 屋內與院子各算一遍、用同一張遮罩合成一次。院子是縮小的模型（屋內用真實尺寸、盒蓋寬當 40 cm；院子裡的東西先寫真實尺寸再乘同一個 `GARDEN_SCALE`），屋內的燭與窗光照過去距離不對，所以院子只受自己的日光、月光、天光與燈籠照。整張圖一個曝光、一條色調曲線，白點由燭焰的輻射量決定；後製只留空氣（依天光算的霧、依距離的模糊）與降噪。
- 四季是同一個院子：石組、燈籠、垣、刈込、楓、手水鉢四季共用，`SEASONS` 資料表只寫每季會變的（地面、雪、葉、落葉或花瓣、光與空氣）。燈籠、燭台、景石、手水鉢是 `scripts/room/*.sculta` 產生的 OBJ。
- 夜間兩張：`moon`（燭未點）墊底，`night`（燭點著）疊上，透明度跟點燭的進度。`backdrop.js` 不自己算光。
- 各區紋樣與夜間的透かし只落在桌上那張紙：正交相機下，紙面到螢幕是一個仿射變換。手上的燭只照紙與桌面；飄落物裁在窗的開口裡。金霞帶與畫出來的障子光拿掉。

## 放棄的做法

- 房間也用 three.js 即時畫：首次開啟要多編譯一批著色器，間接光與柔和的影子也算不出來。
- 把盒子一起烘進圖：開蓋、傾斜、手上的燭都會失效（0046 已放棄烘整張成品圖）。
- 院子照真實尺寸：正交相機沒有遠近，畫面裡只看得到一小塊地，燈籠比盒子還大。
- 每區各一套房間圖：十一區 × 四季 × 三種光，下載量與重烘時間不值得；各區的差別留在紋樣與盒子本身。
- 窗做成雪見障子（下半嵌玻璃）：實物的下桟約 9 cm，俯視的畫面裡窗外只剩一條；付書院的窗本來就是直接立在板上的書院障子。
- 院子另外給一個曝光、按區域壓亮度上限：等於用畫的蓋掉光，換季後會隨最亮的材質漂移（獨立審查指出後拿掉）。

## 後果

- 補充 0008：背景不再用 Canvas 2D 畫和紙與霞帶，`CABINET_SILHOUETTE` 已刪。補充 0052：紙上的光不再由 `backdrop.js` 的 `paintLight` 算；改了 `ROOM.candle` 除了重出影子圖與夜間靜態圖，也要重烘房間圖。0051 不變。
- 燭的位置在這一輪照使用者的選擇放低、靠近盒子（`ROOM.candle.at`）；0052 背景裡的角度數字（16 度）說的是原本的位置，決定本身（一支燭、四處讀同一個位置）不變。
- 首頁多下載一張房間圖（夜間兩張）：日間 61～200 KB，夜間兩張合計 75～195 KB（依季節與版面；春夏秋的苔與葉比雪大）。二十四張共約 2 MB 進 repo。
- 改了相機方向、取景或 `ROOM_ASPECT`、`ROOM_HEAD`、`SHOIN`、`ROOM.candle`、紙色、`scripts/room/` 的模型，都要重烘：`python scripts/bake-room.py <季>`，一季約 5 分鐘，要 NVIDIA 顯示卡與裝了 Mitsuba 3 的 Python。GPU 累加有微小差異，重烘不是逐位元相同。
- 烘圖的時候不要同時改 `src/`：取景或 `SHOIN` 一變，圖和 manifest 就對不上。
- 寬高比超過約 3.2 的舞台左右會露出底色；`ROOM_HEAD` 沒算瀏海機的安全區。某一季沒有圖時用冬天的。
- 雪反射進屋的光、屋內的燭照到院子的光都沒有（兩遍分開算的代價）。盒子的影子只算到紙平面（0051 已記）。

## 證據

- `scripts/bake-room.py`、`scripts/room-places.mjs`、`scripts/room-pictures.test.mjs`、`scripts/room/lantern.sculta`、`scripts/room/shokudai.sculta`、`scripts/room/stones.sculta`、`scripts/room/chozubachi.sculta`
- `src/studies/toji/backdrop.js`、`src/studies/toji/view.js`、`src/studies/toji/plate/static-layout.js`、`src/studies/toji/plate/room-picture.js`、`src/studies/toji/plate/room.js`、`src/studies/toji/plate/ground-shadow.js`、`src/studies/toji/plate/room/manifest.json`
- `scripts/static-plate.test.mjs`、`scripts/backdrop-room.test.mjs`、`scripts/room.test.mjs`、`scripts/bunko-zoom.test.mjs`
- `docs/plans/2026-12-25-shoin-room.md`、`docs/adr/0046-still-light-is-traced-ahead-and-baked.md`、`docs/adr/0051-the-boxs-shadow-is-worked-out-on-the-paper.md`、`docs/adr/0052-by-night-one-candle-lights-everything.md`
