# 待辦：做法已決定，排隊中

由上往下做，做完就刪。還沒決定做法的不放這裡，放 `HANDOFF.md`「要使用者回答的」。

1. **每次開工先跑** `npm run audit:events`：90 天內要辦仍待公告的，照 `DEVELOPMENT.md` §6 查官方公告後更新。
2. **歲時記年度維護**：各寺社公告後把待公告改成已確認；換年新增 `occurrences/<年>.ts`。
3. SK-038 延暦寺根本中堂內部參拜：2028-01 複查。
4. 有原文才補的資料：NK-014 寺町通商店街的身分、安祥寺與真如堂的國寶、清水寺等國寶指定頁。出處在 `plans/2026-11-18-data-next.md` §3。
5. 升 three 0.187 時：`src/studies/toji/plate/three-renderer.js` 的 `iridescenceThicknessRange` 改成 `iridescenceThicknessMinimum`／`Maximum`（0.187 有相容 setter，只跳一次警告；12-13 `_art_study` 分析線通知，已對原始碼確認）。
6. **展卷銜接的美術輪**（12/19 Codex 週池重設後交 Astra）：讓從盒裡起飛的那一段是一支有厚度、有金帶紅繩的卷，不是平面紙帶；夜間象牙轉紺不要跳色。要動盤面或加卷的 DOM 形體。定標與錨點沿用 `plans/2026-12-12-volume-art.md` §2、§5，現況與盲評 R5（2／3／3／4／4）在 `HANDOFF.md` 12-14 那條；交辦前用實速幀確認新節奏。
7. **音效改用 SFX Kit**（使用者 2026-12-17 決定，合約總管通知）：`AGENTS.md` 已加「音效來源」段落（全域 skill `sfx-kit`、轉檔工具 `sfx-use`）。本 repo 沒有素材帳，新增音檔前先照本 repo 的規則決定帳記在哪（要記 id、kit 版本、來源 SHA-256、輸出檔名）。換哪些音：每個用 `sfx-kit` 給 2～3 個候選，使用者試聽定案後才放進 repo。
