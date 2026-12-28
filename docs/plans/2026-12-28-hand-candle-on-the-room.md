# 開案：手上的燭照到桌與窗

**做完了（2026-12-28 晚）**：結果、數字與沒做到的在[報告](../agent-runs/2026-12-28-hand-room-report.md)。和下面「做法」不同的是第 2 點：另開一支程式與圖層，沒有併進 `ground-shadow.js`。內顯多 2.7 ms，沒守住「驗收」裡自訂的 2 ms，為什麼照收寫在 ADR 0054。

2026-12-28 18:30 開案（分支 `claude/hand-candle`）。決定寫在 ADR [0054](../adr/0054-backdrop-may-light-the-room-with-the-hand-candle.md)，量過才從「提議」改成「採用」。

## 使用者說的
- 12-26 指出手上的燭照不到桌與窗；12-28 在卡片上選它當下一件。
- 「我要真實物理。所以不用再問我這些吧?」光與反射照算出來的做，不為好看另外調，也不為這個開卡片。

## 現在是什麼樣子
- 手燭由 `ground-shadow.js` 的 `handLight` 照：紙有纖維與透かし，紙外的桌是一個平均色（`SHOIN.desk`，反射率 1～4.5%），窗的平面以後完全不照。
- 所以桌不是沒有光，是暗到看不出來，也沒有木紋。桌面 12-28 改成抹了漆的木頭；ADR 0054 寫在那之前，只算漫射。漆膜的反光很可能才是桌上看得到的主要部分，先量再定。
- 手移到窗上時，燈的位置照紙的平面算，會跑到牆的後面。

## 定標
- 光追：`tools/box-trace/hand.py`，同一個房間與關著的盒子，只有手燭，三個位置（桌上、障子前、盒子前面讓影子爬上敷居），分出漫射、漆膜的反光、繞一圈回來的光。
- 公開的做法：把背景算成底色、法線、深度幾張圖，執行時再打光。Obsidian 做 Pillars of Eternity 就是這樣（[Update #79](https://eternity.obsidian.net/news/update--79-graphics-and-rendering-)）；網頁上有 [Codrops 2026-08-19](https://tympanus.net/codrops/2026/08/19/relighting-images-with-depth-maps-and-three-js/)，紙的纖維已經用它的算法。我們的房間全是平面，用平面索引取代深度與法線圖，較小也不失真。

## 做法（可以換，界線在下一節）
1. 跑光追，看三種光各佔多少。反光佔得多就讓 `bake-room.py --bare` 多輸出每個平面的漆膜粗糙度。
2. 留在 `ground-shadow.js` 同一支程式裡：紙平面的網格在畫面上已經蓋住窗與牆，從它的位置就能算出房間圖的座標，不必加新的網格。索引 0 走原本的紙；其他索引查平面，得到位置與法線，用反射率圖打光。
3. 盒子的影子用同一支 `shutOut`，受光點的高度改用真的高度，不再假設在紙面。燈以上的點不會被盒子擋。
4. 手移到窗上時，燈停在窗前，沿著視線往上走，過界時不能跳。
5. 資料由 `room-picture.js` 給網址，夜間第一次要用手燭時才抓，經 `backdrop.js` 的 `paper()` 交出去；`backdrop.js` 自己不算光，圍欄不動。

## 界線
- 紙、盒子、日間、沒有手燭時的畫面逐像素不變。
- 不列入載入頁要等的東西（ADR 0061）；抓不到就維持現在的樣子。
- 每格時間：手燭移動著量，獨顯與內顯各量一次，和改前輪流。內顯的中位數多不超過 2 ms；超過就先改做法，不降解析度。這個數字是主席定的，不是使用者。
- 顯示卡記憶體：寬版反射率圖約 20 MB，手機版約 12.5 MB。反射率圖可以縮小，平面索引不能縮、不能內插。

## 驗收
- 同三個位置的網頁截圖和光追並排，桌、敷居、障子的亮度各差在兩成以內；反光的位置對得上。
- 1440×900 與 390×664、放大時、換季、換區、減少動態各看一次，console 錯誤 0。
- 平面索引解碼後的數值和檔案一樣（自動檢查）。
- `npm run lint`、`validate_data.js --strict`、`npm test`、`npm run build`、`npm run adr:check`。
- 圖給使用者看過，再問合併與 push。

## 交接：查到的與下一步（第四棒，2026-12-28 18:25）
**下一步**：輪到機器後先跑 `.shots/wt-1224/plate/venv/Scripts/python.exe tools/box-trace/hand.py`，看 `.shots/hand-candle/trace/board.png` 與 `shares.json`。反光佔多少定了，再改 ADR 0054、寫交辦派出去。

讀程式確認過的：
- 無光資料都在 `src/studies/toji/plate/room/bare.*`，55 個平面，`bare.json` 的摘要和現在的網站一致（`da606f1e86bfe15b`），不必重出。索引 1 是桌面（y −95.6）。
- 桌面的漆膜在 `scripts/bake-room.py` 的 `desk()`：GGX 粗糙度 .07、折射率 1.52，表面有抹痕的起伏。`--bare` 只輸出底色，漆膜沒帶出來；要帶就加在 `bare.json`，`scripts/room-pictures.test.mjs` 規定平面表每列剛好 4 個數，要另開一欄。
- `ground-shadow.js` 的 `shutOut` 假設受光點在紙面；敷居與障子比紙高，要把盒子上下緣的高度改成相對於受光點。
- 手燭的位置在 `three-renderer.js` 的 `lightPaper`：沿視線落到紙的平面，再抬到 `ROOM.lamp.height`。
- `scripts/room.test.mjs` 不准 `backdrop.js` 出現 `ROOM.lamp`；光留在 `ground-shadow.js` 就不會碰到。

主席的推論，還沒證實：
- 畫布蓋在房間圖上，讀不到底下多亮，現在是假設底下很暗（`PAPER_DIM`）把光加上去。桌靠近立燭的地方比較亮，這樣加會過亮，要和光追對。
- 光追的燈是照距離平方變弱，網頁的燈近處較柔（`ROOM.lamp.spread`），比較時每個像素先乘 `d² / (spread + d²)`；`hand.py` 還沒做這一步。

派工：照 `dispatch` 給 agy 的 Neon，交辦放沒被 git 忽略的路徑（`.shots/` 它讀不到），寫明不載入 skill、不讀資料夾以外的檔。
