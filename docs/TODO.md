# 待辦：做法已決定，排隊中

由上往下做，做完就刪。還沒決定做法的不放這裡，放 `HANDOFF.md`「要使用者回答的」。

1. **每次開工先跑** `npm run audit:events`：90 天內要辦仍待公告的，照 `DEVELOPMENT.md` §6 查官方公告後更新。
2. **歲時記年度維護**：各寺社公告後把待公告改成已確認；換年新增 `occurrences/<年>.ts`。
3. SK-038 延暦寺根本中堂內部參拜：2028-01 複查。
4. 有原文才補的資料：NK-014 寺町通商店街的身分、安祥寺與真如堂的國寶、清水寺等國寶指定頁。出處在 `plans/2026-11-18-data-next.md` §3。
5. 升 three 0.187 時：`src/studies/toji/plate/three-renderer.js` 的 `iridescenceThicknessRange` 改成 `iridescenceThicknessMinimum`／`Maximum`（0.187 有相容 setter，只跳一次警告；12-13 `_art_study` 分析線通知，已對原始碼確認）。
6. **浮雕件的穿插檢查與匯出**：舊的 plate-clip.mjs 已刪，`export-glb.js` 只匯出盒子與地面。要檢查穿插或做參考渲染時再寫。
7. **剩下沒人讀的東西**：`doha.js` 的 `mountain()` 與 `bake.js` 畫遠山的那條路、材質表裡 `shinnuri`／`rock`／`lobe`／`bare`／`grain` 五欄。留著是因為它們是材質研究的紀錄，要刪先問使用者。
8. **部署流程升版**：`.github/workflows/deploy.yml` 的 `actions/deploy-pages@v4` 用的 Node.js 20 已淘汰（12-24 部署紀錄的提醒；GitHub 目前強制改用 Node.js 24 跑，部署正常）。出新的主版本時升，升完看一次部署紀錄。
9. **截圖與量測腳本不在系統暫存留瀏覽器設定檔**（合約總管 12-24 轉達，使用者原話：「刪完順便叫 relay 和 Kyoto 主席修工具」；48 小時長了 22 GB）。腳本結束後（成功、失敗、被中斷）`%TEMP%` 不留東西。已知：追蹤中的 `scripts/map-landmarks.mjs:19`（`kb-map-`）整個檔沒有刪除；`og-wards`、`perf-home`、`perf-volume`、`plate-fallback-shots` 有寫刪除但失敗或中斷時沒清到；`.shots/` 的一次性腳本約 110 支各建一份。做法線索：一次性腳本改連 `scripts/lib/plate-env.mjs` 的 9377 常駐 Chrome，或共用一個會自己清的 helper；並把「不在 `%TEMP%` 建瀏覽器設定檔、不沿用使用者自己的瀏覽器設定檔」寫進派工的固定條款。驗收：跑一次常用截圖腳本前後，`%TEMP%` 下 `kb-*`、`kyoto-*`、`plate-fallback-*` 的資料夾數不增加。**下一次派截圖工作前先做。**
