# 0059 燭火是事先算好的流體，頁面只播放

狀態：採用
日期：2026-12-28

## 背景

夜間圖裡的火是用穩態公式算的一張（0052、0053），不會動；盒上的光卻照 `candleWaver()` 的正弦晃，兩邊對不上。使用者 2026-12-28：「燭火現在像玩具是沒用流體技術??」，更早說過「燭台的火要用真火」。

## 決定

- **火是模擬出來的**：`scripts/flame-sim.py` 以低馬赫數的擴散火焰算 12 秒（混合分率、浮力、煤煙、輻射冷卻），房間的氣流與燭芯的供料每 12 秒重複，算到第二輪與第一輪相接才取用。燃燒速率、溫度、煤煙的光學仍只在 `scripts/candle-flame.py`。
- **頁面只播放**：`scripts/bake-flame.py` 照頁面的相機把 288 格存成一張圖 `plate/room/flame.avif`，位置與週期在 `flame.json`。`backdrop.js` 用一個 Web Animations 的逐格位移播它，沒有逐幀的腳本；減少動態時停在 `still` 那一格。
- **火和光讀同一份資料、同一個時鐘**：`flame.json` 的 `sway` 是每格光心離開 `ROOM.candle.at` 多遠，`candleWaver()` 只做內插，正弦與它的常數刪掉。動畫的 `startTime` 設為 0，和 `three-renderer.js` 用的頁面時間同源。
- **夜間房間圖裡有燭的光、沒有火**：火與它的眩光在頁面上以 screen 疊上去，四季共用一份。火有自己的曝光（`OWN`），不跟房間的顯影走。
- 0052「燭火動的是位置，不是亮度；蓋面中央的亮度擺動不超過 5%」照舊：模擬裡火的亮度會變，房間圖不跟著變，盒子也只讀位置。

## 放棄的做法

- 在頁面上即時算流體：多一個 GPU 程式，畫面只有 23×62 個像素；而且房間圖是固定的，算得再細也只有火本身會動。
- 影片檔：要透明又要首尾相接，各瀏覽器支援不一；逐格圖 158 KB，和影片同級。
- 房間圖隨火的亮度一起明暗：要多存一份只有燭光的圖，每幀整頁混合一次。

## 後果

- 改蠟燭的位置、相機或 `SHOIN.candle` 要重跑 `bake-flame.py`；改蠟燭本身要從 `flame-sim.py` 重算（需要 NVIDIA 顯示卡與 `warp-lang`，不是專案依賴）。
- 火的亮度實際擺動 13.5%，房間裡看不到；只有盒上光的來處在動。
- 夜間第一次打開多載入約 158 KB。

## 證據

- `scripts/flame-sim.py`、`scripts/bake-flame.py`、`scripts/candle-flame.py`、`src/studies/toji/plate/room/flame.json`
- `src/studies/toji/backdrop.js`、`src/studies/toji/plate/room.js`、`scripts/room.test.mjs`、`scripts/backdrop-room.test.mjs`
- `docs/plans/2026-12-28-shoin-light-and-materials.md`
