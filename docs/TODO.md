# 待辦：做法已決定，排隊中

由上往下做，做完就刪。還沒決定做法的不放這裡，放 `HANDOFF.md`「要使用者回答的」。

1. **每次開工先跑** `npm run audit:events`：90 天內要辦仍待公告的，照 `DEVELOPMENT.md` §6 查官方公告後更新。
2. **12-24 下午那一輪上線後的收尾**（等使用者同意合併與 push；現況在 `HANDOFF.md`）：照 skill `worktree-cleanup` 拆五個工作樹與分支、刪 `FOLDERS.md` 的五列；在 [issue 2](https://github.com/Avalon-Ash/Kyoto-Bunko/issues/2) 留言回報（放大後的控制項、霞帶、栞分天做了，漆齡預設與距離為什麼不改；發之前要使用者同意內容）；把 Search Console 的登記步驟交給使用者，拿到驗證標記後放進 `index.html` 或 `public/`。
3. **歲時記年度維護**：各寺社公告後把待公告改成已確認；換年新增 `occurrences/<年>.ts`。
4. SK-038 延暦寺根本中堂內部參拜：2028-01 複查。
5. 有原文才補的資料：NK-014 寺町通商店街的身分、安祥寺與真如堂的國寶、清水寺等國寶指定頁。出處在 `plans/2026-11-18-data-next.md` §3。
6. 升 three 0.187 時：`src/studies/toji/plate/three-renderer.js` 的 `iridescenceThicknessRange` 改成 `iridescenceThicknessMinimum`／`Maximum`（0.187 有相容 setter，只跳一次警告；12-13 `_art_study` 分析線通知，已對原始碼確認）。
7. **浮雕件的穿插檢查與匯出**：舊的 plate-clip.mjs 已刪，`export-glb.js` 只匯出盒子與地面。要檢查穿插或做參考渲染時再寫。
8. **剩下沒人讀的東西**：`doha.js` 的 `mountain()` 與 `bake.js` 畫遠山的那條路、材質表裡 `shinnuri`／`rock`／`lobe`／`bare`／`grain` 五欄。留著是因為它們是材質研究的紀錄，要刪先問使用者。