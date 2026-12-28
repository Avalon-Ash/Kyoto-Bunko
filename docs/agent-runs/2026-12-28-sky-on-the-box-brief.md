# 交辦：盒子和頁面跟著京都的太陽、月亮（兩包：甲 烘焙端、乙 頁面端）

主席（Claude）審 diff、跑光追與看畫面、代為提交。無人值守：不要等確認，現在就做完。只做派給你的那一包（啟動時會講是甲或乙）。
先讀 `docs/plans/2026-12-28-room-rebake.md`、`src/studies/toji/plate/room-sky.js`、`docs/adr/0058-*.md`、`docs/adr/0060-*.md`。

## 目標
首頁的書房底圖改成每季白天五格、夜裡四種月（`SKY_SLOTS`）。盒子是疊在底圖上的即時 3D，它映的房間、曬到的光、落在紙上的影子，都要和同一格的底圖是同一間房、同一個太陽。使用者的話：「我要真實物理」。

## 兩包共用的格式（定死，兩邊照這個寫）
- 全景圖 `room/box/<season>.<day|moon>.<slot>.avif`，另有 `candle.avif`。`box.json` 的 `maps` 用同一個鍵（`winter.day.noon`、`winter.moon.south`）。
- 日照圖 `room/box/<season>.<day|moon>.<slot>.sun.png`：8 位元灰階，紙面高度上每一點看得到太陽（夜裡是月亮）的幾成，0 到 255。沒有直射光到得了盒子與它的影子的格子，沒有這個檔。
- `box.json` 的 `calibration[season][day|night][slot]`：
  - `exposure`、`white`、`curve`、`shojiUp`：意思照舊，每格各一份（`shojiUp` 只有白天）。
  - `sheet`：盒子底下的紙**沒有直射光時**顯影前的亮度。現在是直接量紙的中間；太陽照到紙中間的格子要把它扣掉。
  - `sun`：沒有日照圖時是 `null`；否則 `{file, rect: [x0, z0, x1, z1], light: [r, g, b], over: [r, g, b]}`。`rect` 是日照圖蓋到的範圍，盤面單位，圖的第 0 列是 `z0`、第 0 欄是 `x0`；`light` 是正對它的面的照度；`over` 是紙上直射光比其餘的光多幾倍。
- 方向不寫進 json，兩邊都讀 `skyOf(season, slot).toward`。

## 甲：烘焙端
範圍：`scripts/bake-box-room.py`、`scripts/room.test.mjs`（只有讀 `box.json` 的測試）。
- `MAPS` 從 `SKY_SLOTS` 產生：4 季 ×（5 日＋4 月）＋燭火一張，共 37 張。
- `beam_edge()`（把日光邊界擬合成一條線）拿掉，改存日照圖。範圍要蓋住盒子最高處沿著日光投到紙面的點：太陽低到 10 度時會投得很遠，`rect` 照那一格的角度算，圖太大就放粗格子，檔案每張以 8 KB 內為目標。
- `over` 與 `sheet`：現在拿「全曬」和「全沒曬」兩區的平均相比，曬滿或只剩枝影的格子沒有乾淨的兩區。可以考慮：紙是漫射面、反照率已知、直射光的照度已知，所以每一點 `π·L/反照率 − 看得到幾成 × 照度 × sin(高度)` 就是其餘的光，取盒子附近的代表值。
- 夜裡的月光直射同一套算。
- 同一季只換光時不重建院子（`bake-room.py` 已有共用的做法就用它）。
- `--calibration` 仍可只重算校準與日照圖、不重烘全景圖；加一個只烘指定鍵的參數，方便先試一格。

## 乙：頁面端
範圍：`src/studies/toji/study.js`、`backdrop.js`、`plate/` 裡的 `room-picture.js`、`room-probe.js`、`room-env.js`、`three-pack.js`（`SUN_GLSL`）、`ground-shadow.js`、`three-renderer.js`、`static-plate.js`、`mesh-geometry.js`，與它們的測試。
- **一處決定用哪一格**：`study.js` 用 `skySlot(現在, night)`，傳給底圖和渲染器，別處不看時鐘。每分鐘看一次、分頁回到前景時看一次；換格時底圖淡入，盒子的全景圖與日照圖到齊才一起換，之前繼續用舊的那一格，不要閃回沒有光追的備用房間。截圖與測試要能指定時刻（現有釘住時鐘的做法延伸就好）。
- `roomPicture(season, light, slot, shape)`。每次來訪抓的張數不變：白天一張，夜裡兩張。
- `kyotoSunBeam(at)`：點沿著日光投到紙面高度，查日照圖；圖外是 0。`uSunEdge` 拿掉。`room-env.js` 的 `kyotoOnPaper` 用邊界線算糊掉的反光，改成查日照圖比較糊的一層（mipmap，層級由 `spread` 換算）。
- `three-renderer.js` 的 `castInSun` 用邊界線挑「站在日光裡的零件」。改成從日照圖取得一個保證蓋住所有曬到處的範圍；多畫不算錯，少畫會掉影子。日光的陰影相機原本只配一個固定角度，現在高度從 10 到 75 度、方向從左到右都有，要能蓋住整個盒子。
- 夜裡的月光直射走同一條路（`uSun`、`uSunPaper`、日照圖），和燭火加在一起；燭火還沒點著時也對。
- 靜態圖用 `STEADY`。

## 規矩
- 一個性質只定義在一處；數字有名字與一句來由；著色器裡不散落用編號或名稱分支。註解照檔案的風格：英文、短、寫為什麼。
- 既有檔案保持原行尾，新檔用 LF。不加 `as any`、不加套件。不改 `room/` 裡的任何圖與 json：圖還沒重烘，讀圖的測試會紅，這是對的，不要改寬。
- 不載入任何 skill，不讀工作資料夾以外的檔，不讀 `node_modules/`。讀檔、列目錄、搜尋只用檔案工具。
- 只能跑啟動時列的指令，字串照抄，每個單獨一次呼叫，不加 `cd`、不串接。
- 不提交、不建分支、不刪檔。範圍外的問題寫進報告。驗收本身有錯就提反例，不自己放寬。
- 最後的回覆：改了哪些檔各為什麼、每個指令的結果、交件前自己找到什麼改了什麼、沒把握的地方。約 45 分鐘。
