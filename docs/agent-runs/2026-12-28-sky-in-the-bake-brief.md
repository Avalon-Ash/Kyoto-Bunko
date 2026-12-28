# 交辦：烘圖讀京都的太陽和月亮（烘圖端）

給：Gemini 4 Neon（agy）。主席（Claude）審 diff、跑光追、代為提交。無人值守：不要等確認，現在就做完。
先讀 `docs/plans/2026-12-28-room-rebake.md`、`src/studies/toji/plate/kyoto-sky.js`、`docs/adr/0060-*.md`、`docs/adr/0055-*.md`。

## 目標
首頁的書房底圖現在只有日、夜兩態，太陽固定在一個角度。使用者要「戶外也需要一隻日光月光。妳自己算時間改角度」「我要真實物理」。這一包讓烘圖腳本能照時刻烘：每季白天五張、夜裡四種月。頁面怎麼挑圖、盒子上的光，是下一包，這裡不做。

## 範圍
- 新增 `src/studies/toji/plate/room-sky.js` 與 `scripts/room-sky.test.mjs`。
- 改 `src/studies/toji/plate/room.js`、`scripts/room-places.mjs`、`scripts/bake-room.py`、`src/studies/toji/plate/room-probe.js`（只有 `sunAt`）、`scripts/room.test.mjs`（只有讀 `ROOM.sun` 的兩處）、`scripts/room-pictures.test.mjs`（檔名清單）。
- `bake-room.py` 裡屋內材質的函式**不要動**，另一個代理正在另一個資料夾改它們：`sawn`、`desk`、`washi`、`window`、`candlestick`、`stood`、`albedo_of`、`finish_of`、`bake_bare`，和 `closed_room` 裡牆的材質那一行。
其他檔不動。不改 `room/` 裡的任何圖與 json。

## 要的結果
1. **朝向一處**：`ROOM.facing = 225`（度，窗外正對的方位；西南）。太陽在正對方向左邊 45 度時，正好是使用者 2026-12-28 選的「從左前方照進來」。`ROOM.sun` 拿掉，讀它的地方改讀 `room-sky.js`。
2. **`room-sky.js`**：純函式，讀 `kyoto-sky.js` 與 `ROOM.facing`。
   - `SKY_SLOTS = {day: ['dawn', 'morning', 'noon', 'afternoon', 'dusk'], night: ['east', 'south', 'west', 'none']}`，順序對到 `DAY_PARTS`、`MOON_PARTS`；`none` 是天上沒有月亮。
   - `STEADY = {day: 'noon', night: 'south'}`：日夜鈕和京都的時刻對不上時、和靜態圖用的那一格。
   - `skySlot(ms, night)`：這個時刻該用哪一格。`night` 是頁面的日夜鈕，它說了算；白天按成夜、夜裡按成白天就回 `STEADY`。夜裡沒有月亮回 `none`。
   - `skyOf(season, slot)`：`{toward: [x, y, z], azimuth, elevation}`，`toward` 是盤面座標裡朝向太陽或月亮的單位向量；`none` 回 `null`。盤面座標：窗外是 −z，站在屋裡面向窗時右手是 +x，y 向上；所以方位差 `a = azimuth − facing` 時地面方向是 `(sin a, −cos a)`。
   - 測試：四季正午的方向（方位 180、仰角冬 35 春 61 夏 75 秋 35，差 1 度內）、午後太陽在窗外（z < 0）、春夏清晨在屋後（z > 0）、`skySlot` 每一種對不上的情況、和 `kyoto-sky.js` 的格數一致。
3. **`room-places.mjs`**：輸出每季每一格的 `skies`，摘要（digest）吃 `skies` 與 `facing`，不再吃 `ROOM.sun`。`ROOM.keyDir` 照舊（它現在只管左牆那扇高障子與月光以前的方向）。
4. **`bake-room.py`**
   - 一張圖由季節、`day`／`night`／`moon`、哪一格決定。檔名 `<season>.<light>.<slot>.<wide|tall>.avif`（npy、manifest、measures 同一套鍵）。命令列仍可只烘一部分，例如 `winter day.noon,night.south`；只給 `day` 就是五格全烘。`moon` 是同一格的 `night` 沒有燭火。
   - `heading`、`weather`、`parallel`、`closed_room` 的受光、`eyes_light` 裡的 `standing`、`air` 都照那一格。`none` 沒有月光，只剩夜空與石燈籠。
   - 太陽的強弱與顏色：`SEASONS[季]` 的 `sun`、`day_sky` 當正午那一格的值；換到別的高度時乘上大氣透過率的比。每個色版一次穿過整層大氣的光學厚度 `TAU = (.24, .34, .56)`（610、550、450 nm，晴天：瑞利散射、霾、臭氧），路徑長用 Kasten & Young 1989：`m = 1/(sin h + .50572 (h + 6.07995)^-1.6364)`（h 是度），透過率 `exp(−TAU·m)`。天空亮度乘 `sin h · (1 − 透過率的亮度)` 的比。月光同樣換算，現有的 `moon` 值當 `moon_elevation`（50 度）的值。
   - 為了只換光時不重建院子：同一季的院子與楓樹模型建一次，五格共用。一次只跑一個 Mitsuba，顯示記憶體 12 GB。
   - **曝光**：現在照整張紙的平均亮度定，太陽照滿紙時整間變黑。改成 `sheet_level` 回傳 `min(紙的對數平均, BESIDE × 屋內的對數平均)`，`BESIDE = 2.75`。屋內的對數平均取寬版圖橫向中間 60%、院子佔比小於 1% 的像素。眼睛停在紙上，但不會適應到比四周亮這麼多。曝光與 `adapted` 的 `settled` 都用它。現有四季正午那張要幾乎不變。每一格各有自己的曝光；同一格的寬、高、`night`、`moon` 共用一個。
   - **屋子的影子**：太陽或月亮在屋後（z > 0）時，院子前半段在房子的影子裡，現在沒算。單獨算院子的那個場景要加上房子的屋頂與牆當遮光物，尺寸照單層書院（簷高看 `EAVE_HIGH`、簷深看 `EAVE_OUT`，屋脊高約 4700 mm、在窗後約 3600 mm；給名字與一句依據），照院子的縮尺 `GARDEN_SCALE` 縮。鏡頭是從屋裡往外看的平行投影，看得穿它：可以考慮分兩次算再相加（天空光照舊、不放屋子；太陽或月亮放屋子，屋子用鏡頭看不見的做法，檔案裡火焰的 `null` 材質加發光體就是這樣）。天空光不變，否則已被接受的亮度會跟著變。太陽在窗外的格子不必多算。
   - 說明文字（檔案開頭、`SEASONS` 上面那段、受影響函式的 docstring）跟著改。
5. `room-pictures.test.mjs` 的檔名清單由 `SKY_SLOTS` 產生。它和 `box.json`、`bare.json` 的摘要會紅，因為圖還沒重烘，這是對的，不要改寬、不要改圖。

## 規矩
- 一個性質只定義在一處；數字有名字與一句來由；同一個判斷不在多處用字串分支。註解照檔案的風格：英文、短、寫為什麼。
- 既有檔案保持原行尾（`bake-room.py` 是 CRLF），新檔用 LF。不加 `as any`、不加套件。
- 不載入任何 skill，不讀工作資料夾以外的檔，不讀 `node_modules/`。讀檔、列目錄、搜尋只用檔案工具。
- 只能跑下面這些指令，字串照抄，每個單獨一次呼叫，不加 `cd`、不串接：
  - `node --test scripts/room-sky.test.mjs`
  - `node --test scripts/kyoto-sky.test.mjs`
  - `node scripts/room-places.mjs`
  - `& "C:\Git\Kyoto-Bunko\.shots\wt-1224\plate\venv\Scripts\python.exe" -m py_compile scripts/bake-room.py`
  - `& "C:\Git\Kyoto-Bunko\.shots\wt-1224\plate\venv\Scripts\python.exe" scripts/bake-room.py winter day.noon,day.afternoon --spp 16 --out .shots/draft`
  - `& "C:\Git\Kyoto-Bunko\.shots\wt-1224\plate\venv\Scripts\python.exe" scripts/bake-room.py winter night.east,night.none --spp 16 --out .shots/draft`
  光追那兩個各約一到三分鐘，一次只跑一個。印出的 `exposure` 與 `sheet_rgb` 可以拿來核對；圖你看不到，主席看。
- 不提交、不建分支、不刪檔。範圍外的問題寫進報告。驗收本身有錯就提反例，不自己放寬。
- 最後的回覆：改了哪些檔各為什麼、每個指令的結果、交件前自己找到什麼改了什麼、沒把握的地方。約 40 分鐘。
