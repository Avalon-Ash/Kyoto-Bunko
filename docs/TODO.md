# 待辦：做法已決定，排隊中

由上往下做，做完就刪。還沒決定做法的不放這裡，放 `HANDOFF.md`「要使用者回答的」。

1. **GitHub [issue 2](https://github.com/Avalon-Ash/Kyoto-Bunko/issues/2) 剩下的 P1、P2**（收藏行程、分享網址、清單遮擋、換函縮放）：還沒談做法，要做先問使用者。兩個 P0 在 2026-12-20 處理完：地圖群聚見 [ADR 0037](adr/0037-crowded-map-clusters-merge-in-screen-space.md)；篩選列全黑重現不了，使用者決定先關，再看到才處理（試過的環境在 `HANDOFF.md`）。
2. **每次開工先跑** `npm run audit:events`：90 天內要辦仍待公告的，照 `DEVELOPMENT.md` §6 查官方公告後更新。
3. **歲時記年度維護**：各寺社公告後把待公告改成已確認；換年新增 `occurrences/<年>.ts`。
4. SK-038 延暦寺根本中堂內部參拜：2028-01 複查。
5. 有原文才補的資料：NK-014 寺町通商店街的身分、安祥寺與真如堂的國寶、清水寺等國寶指定頁。出處在 `plans/2026-11-18-data-next.md` §3。
6. 升 three 0.187 時：`src/studies/toji/plate/three-renderer.js` 的 `iridescenceThicknessRange` 改成 `iridescenceThicknessMinimum`／`Maximum`（0.187 有相容 setter，只跳一次警告；12-13 `_art_study` 分析線通知，已對原始碼確認）。
7. **浮雕件的穿插檢查與匯出**：舊的 plate-clip.mjs 已刪，`export-glb.js` 只匯出盒子與地面。要檢查穿插或做參考渲染時再寫。
8. **剩下沒人讀的東西**：`doha.js` 的 `mountain()` 與 `bake.js` 畫遠山的那條路、材質表裡 `shinnuri`／`rock`／`lobe`／`bare`／`grain` 五欄。留著是因為它們是材質研究的紀錄，要刪先問使用者。