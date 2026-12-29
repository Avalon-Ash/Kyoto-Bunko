# 待辦：做法已決定，排隊中

由上往下做，做完就刪。還沒決定做法的不放這裡，放 `HANDOFF.md`「要使用者回答的」。

1. **每次開工先跑** `npm run audit:events`：90 天內要辦仍待公告的，照 `DEVELOPMENT.md` §6 查官方公告後更新。
2. **歲時記年度維護**：各寺社公告後把待公告改成已確認；換年新增 `occurrences/<年>.ts`。
3. SK-038 延暦寺根本中堂內部參拜：2028-01 複查。
5. 升 three 0.187 時：`src/studies/toji/plate/three-renderer.js` 的 `iridescenceThicknessRange` 改成 `iridescenceThicknessMinimum`／`Maximum`（0.187 有相容 setter，只跳一次警告；12-13 `_art_study` 分析線通知，已對原始碼確認）。0.188 先不要升，原因在「金映出真的書院」開案書的定標最後一條。
6. **浮雕件的穿插檢查與匯出**：舊的 plate-clip.mjs 已刪，`export-glb.js` 只匯出盒子與地面。穿插 2026-12-30 查過一次：本機 `.shots/model-check/bird-parts.mjs` 列出四季每件送進顯示卡的位置，`bird-lift.py` 算鶯被別件蓋住多少（查出三隻，已墊高）；要常態檢查時把這兩支收進 `scripts/`。參考渲染要用時再寫。
7. **剩下沒人讀的東西**：`doha.js` 的 `mountain()` 與 `bake.js` 畫遠山的那條路、材質表裡 `shinnuri`／`rock`／`lobe`／`bare`／`grain` 五欄。留著是因為它們是材質研究的紀錄，要刪先問使用者。
8. `scripts/perf-engine.mjs` 的兩個實驗對不上現在的著色器了：`lidGrad`（找 `vec2 kp=vKyotoPlate;`，12-26 蓋面高度改逐點算之後就沒有這句）與 `lidNoBorder`（邊框 12-26 拆成自己的程式）。只在量蓋面速度時用；要用時先修或刪。
9. **日照圖也自己解檔**：`src/studies/toji/plate/room-probe.js` 的 `loadSunMap` 還經過瀏覽器讀圖，iPhone 上數字會差 1（原因在 ADR 0054 補記）。改用 `png.js` 的 `readPng`。畫面不受影響：12-30 模仿 iPhone 量下午的盒子，差別和同一版重拍一樣小；失效的是「照不到的地方就不算」那條省工。下次動到那一段時做，做完對光影比一次。
