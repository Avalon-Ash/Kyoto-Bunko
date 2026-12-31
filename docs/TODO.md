# 待辦：做法已決定，排隊中

由上往下做，做完就刪。還沒決定做法的不放這裡，放 `HANDOFF.md`「要使用者回答的」。

1. **每次開工先跑** `npm run audit:events`：90 天內要辦仍待公告的，照 `DEVELOPMENT.md` §6 查官方公告後更新。
2. **歲時記年度維護**：各寺社公告後把待公告改成已確認；換年新增 `occurrences/<年>.ts`。
3. SK-038 延暦寺根本中堂內部參拜：2028-01 複查。
5. 升 three 0.187 時：`src/studies/toji/plate/three-renderer.js` 的 `iridescenceThicknessRange` 改成 `iridescenceThicknessMinimum`／`Maximum`（0.187 有相容 setter，只跳一次警告；12-13 `_art_study` 分析線通知，已對原始碼確認）。0.188 先不要升，原因在「金映出真的書院」開案書的定標最後一條。
6. **浮雕件的匯出**：`export-glb.js` 只匯出盒子與地面，要拿浮雕去別的軟體比對時再寫。
7. **剩下沒人讀的東西**：`doha.js` 的 `banks()` 與 `bake.js` 的 `paintWedge`（岸的畫法），現在沒有一區用岸。要刪先問使用者。
8. **清掉盒子傾斜的管線**（12-31 盒子改平放，ADR 0068）：`uTilt` 永遠是單位矩陣，`three-pack.js` 約二十處、`three-renderer.js` 的 `uTilt`／`uCoatUp`、`lid.js` 的 `pivotY` 與 `lid.test.mjs`。畫面不能變：改前改後同一刻逐像素比。
