# 待辦：做法已決定，排隊中

由上往下做，做完就刪。還沒決定做法的不放這裡，放 `HANDOFF.md`「要使用者回答的」。

1. **每次開工先跑** `npm run audit:events`：90 天內要辦仍待公告的，照 `DEVELOPMENT.md` §6 查官方公告後更新。
2. **歲時記年度維護**：各寺社公告後把待公告改成已確認；換年新增 `occurrences/<年>.ts`。
3. SK-038 延暦寺根本中堂內部參拜：2028-01 複查。
5. 升 three 0.187 時：`src/studies/toji/plate/three-renderer.js` 的 `iridescenceThicknessRange` 改成 `iridescenceThicknessMinimum`／`Maximum`（0.187 有相容 setter，只跳一次警告；12-13 `_art_study` 分析線通知，已對原始碼確認）。0.188 先不要升，原因在「金映出真的書院」開案書的定標最後一條。
6. **浮雕件的匯出**：`export-glb.js` 只匯出盒子與地面，要拿浮雕去別的軟體比對時再寫。
7. **剩下沒人讀的東西**：`doha.js` 的 `mountain()` 與 `bake.js` 畫遠山的那條路、材質表裡 `rock`／`lobe`／`bare`／`grain` 四欄。留著是因為它們是材質研究的紀錄，要刪先問使用者。`shinnuri` 不在內：黑漆在光追的房間裡靠它不重複反光（`three-renderer.js` 的 `setPolished`）。同類、12-30 才查出來的：`doha.js` 的 `banks()` 與 `bake.js` 的 `paintWedge`，現在沒有一區用岸。
