# 待辦：做法已決定，排隊中

由上往下做，做完就刪。還沒決定做法的不放這裡，放 `HANDOFF.md`「要使用者回答的」。

1. **GitHub [issue 2](https://github.com/Avalon-Ash/Kyoto-Bunko/issues/2)「實玩回報」的兩個 P0**（使用者 2026-12-20 決定先做；能重現的才修）。收藏行程、分享網址等 P1、P2 不在這包，之後另外談。
   - 篩選列全黑、暖日不可讀：12-20 在線上版 540×1090、南區，日夜都**沒有重現**（桌機 Chromium、RTX 4070）。issue 沒寫瀏覽器與裝置；照它的流程（右京、西京區，篩選後再切暖日）、換瀏覽器或換環境重現，重現不了就問使用者，不要猜著修。
   - 地圖群聚互相遮擋：12-20 只看了南區，正常。issue 說的是「隱密・全京都」94 處，還沒查。
2. **每次開工先跑** `npm run audit:events`：90 天內要辦仍待公告的，照 `DEVELOPMENT.md` §6 查官方公告後更新。
3. **歲時記年度維護**：各寺社公告後把待公告改成已確認；換年新增 `occurrences/<年>.ts`。
4. SK-038 延暦寺根本中堂內部參拜：2028-01 複查。
5. 有原文才補的資料：NK-014 寺町通商店街的身分、安祥寺與真如堂的國寶、清水寺等國寶指定頁。出處在 `plans/2026-11-18-data-next.md` §3。
6. 升 three 0.187 時：`src/studies/toji/plate/three-renderer.js` 的 `iridescenceThicknessRange` 改成 `iridescenceThicknessMinimum`／`Maximum`（0.187 有相容 setter，只跳一次警告；12-13 `_art_study` 分析線通知，已對原始碼確認）。
7. **浮雕件的穿插檢查與匯出**：舊的 plate-clip.mjs 已刪，`export-glb.js` 只匯出盒子與地面。要檢查穿插或做參考渲染時再寫。
8. **剩下沒人讀的東西**：`doha.js` 的 `mountain()` 與 `bake.js` 畫遠山的那條路、材質表裡 `shinnuri`／`rock`／`lobe`／`bare`／`grain` 五欄。留著是因為它們是材質研究的紀錄，要刪先問使用者。