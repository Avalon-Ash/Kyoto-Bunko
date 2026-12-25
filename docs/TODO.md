# 待辦：做法已決定，排隊中

由上往下做，做完就刪。還沒決定做法的不放這裡，放 `HANDOFF.md`「要使用者回答的」。

1. **每次開工先跑** `npm run audit:events`：90 天內要辦仍待公告的，照 `DEVELOPMENT.md` §6 查官方公告後更新。
2. **歲時記年度維護**：各寺社公告後把待公告改成已確認；換年新增 `occurrences/<年>.ts`。
3. SK-038 延暦寺根本中堂內部參拜：2028-01 複查。
4. 有原文才補的資料：NK-014 寺町通商店街的身分、安祥寺與真如堂的國寶、清水寺等國寶指定頁。出處在 `plans/2026-11-18-data-next.md` §3。
5. 升 three 0.187 時：`src/studies/toji/plate/three-renderer.js` 的 `iridescenceThicknessRange` 改成 `iridescenceThicknessMinimum`／`Maximum`（0.187 有相容 setter，只跳一次警告；12-13 `_art_study` 分析線通知，已對原始碼確認）。0.188 先不要升，原因在「金映出真的書院」開案書的定標最後一條。
6. **浮雕件的穿插檢查與匯出**：舊的 plate-clip.mjs 已刪，`export-glb.js` 只匯出盒子與地面。要檢查穿插或做參考渲染時再寫。
7. **剩下沒人讀的東西**：`doha.js` 的 `mountain()` 與 `bake.js` 畫遠山的那條路、材質表裡 `shinnuri`／`rock`／`lobe`／`bare`／`grain` 五欄。留著是因為它們是材質研究的紀錄，要刪先問使用者。
8. **部署流程其餘的升版**：`deploy-pages` 12-25 已升 v5、部署成功。同一次部署紀錄還在提醒 `actions/checkout@v4`、`setup-node@v4`、`configure-pages@v5`、`upload-pages-artifact@v3`（裡面的 `upload-artifact@v4`）是 Node.js 20、被強制改用 24 跑；12-25 查到的最新主版本依序是 v7、v7、v6、v5。下一次本來就要 push 時一起升：先讀各自主版本的變更說明，升完看一次部署紀錄。
9. **烘圖腳本再審一次**：`scripts/bake-room.py` 在唯一一次獨立審查（12-25，Gemini 4 Neon）之後又加了春夏秋，約多一倍；下次動它之前先送一次只讀審查（交辦可抄 `docs/plans/2026-12-25-shoin-room.md` 收尾一節提到的問題清單）。
