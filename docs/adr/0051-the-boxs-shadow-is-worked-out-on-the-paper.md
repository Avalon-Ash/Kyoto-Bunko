# 0051 盒子的影子由盒子的尺寸與房間的光逐點算出，不存圖

狀態：採用
日期：2026-12-25

## 背景

盒子從 `8670df2`（11-14）起沒有落影，`backdrop.js` 另外畫了兩個橢圓的暗池與金光充當桌面。使用者 2026-12-24 要求補上落影。影子要在四種情況都對：關著、蓋子升起滑開、盒子隨手傾斜、沒有 WebGL 時的靜態圖。畫布是透明的，紙在它後面，由瀏覽器疊起來。

## 決定

- 影子畫在盒底的一片紙平面上，由 `src/studies/toji/plate/ground-shadow.js` 的著色器逐點算：主光被蓋與身兩個長方體擋掉多少（光有大小，所以離物體越遠越散）、天光被擋掉多少。蓋子的位置讀開蓋的進度，影子因此跟著走。
- 尺寸只寫在 `box.js` 的 `BOX_WALLS`（盒子的牆也讀它）；光的方向是 `room.js` 的 `keyDir`，天光佔的份與光的大小在 `ROOM.shadow`，日夜各一組。
- 瀏覽器在編碼後的顏色上疊圖，所以透明度用編碼後的比值，不用線性的。
- 靜態圖不含影子。同一個著色器另外輸出日、夜各一張（`static/shadow.<day|night>.webp`，十一區共用），靜態模式把它當第二層背景墊在盒子下面。
- 背景裡畫出來的暗池與金光拿掉，影子只有這一個來源。

## 放棄的做法

- 光追算好存成貼圖：開蓋時要好幾張交叉淡化，會讀成兩個影子，不是影子在移動。
- three.js 的陰影圖加接影子的地面：軟硬不隨距離變，也沒有天光的遮蔽。
- 影子烘進每張靜態圖：每季預算只剩約 200 KB。

## 後果

- 沒有新增貼圖下載；靜態模式多一張約 13 KB。
- 站起來的造形（金閣、松）在紙上沒有影子；牆面反到紙上的暖光沒有算。
- 改了盒子尺寸或 `ROOM.shadow` 要重出兩張影子圖：`node scripts/plate-fallback-shots.mjs src/studies/toji/plate/static day,night shadow`。

## 證據

- `src/studies/toji/plate/ground-shadow.js`、`src/studies/toji/plate/box.js`、`src/studies/toji/plate/room.js`、`src/studies/toji/plate/static-plate.js`、`scripts/plate-fallback-shots.mjs`、`scripts/static-plate.test.mjs`
- 對照：同樣的光交給 Mitsuba 光追，紙面「有盒÷沒盒」的比值平均差 .007、第 95 百分位 .03～.05（`docs/plans/2026-12-25-paper-and-light.md`）
