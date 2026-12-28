# 待辦：做法已決定，排隊中

由上往下做，做完就刪。還沒決定做法的不放這裡，放 `HANDOFF.md`「要使用者回答的」。

1. **每次開工先跑** `npm run audit:events`：90 天內要辦仍待公告的，照 `DEVELOPMENT.md` §6 查官方公告後更新。
2. **歲時記年度維護**：各寺社公告後把待公告改成已確認；換年新增 `occurrences/<年>.ts`。
3. SK-038 延暦寺根本中堂內部參拜：2028-01 複查。
5. 升 three 0.187 時：`src/studies/toji/plate/three-renderer.js` 的 `iridescenceThicknessRange` 改成 `iridescenceThicknessMinimum`／`Maximum`（0.187 有相容 setter，只跳一次警告；12-13 `_art_study` 分析線通知，已對原始碼確認）。0.188 先不要升，原因在「金映出真的書院」開案書的定標最後一條。
6. **浮雕件的穿插檢查與匯出**：舊的 plate-clip.mjs 已刪，`export-glb.js` 只匯出盒子與地面。要檢查穿插或做參考渲染時再寫。
7. **剩下沒人讀的東西**：`doha.js` 的 `mountain()` 與 `bake.js` 畫遠山的那條路、材質表裡 `shinnuri`／`rock`／`lobe`／`bare`／`grain` 五欄。留著是因為它們是材質研究的紀錄，要刪先問使用者。
8. **部署流程升版後看一次紀錄**：`checkout@v7`、`setup-node@v7`、`configure-pages@v6`、`upload-pages-artifact@v5` 12-29 在 `claude/room-rebake` 升好（變更說明讀過：都是換 Node 24，成品沒有隱藏檔）。下一次 push 後看部署紀錄，成功而且不再提醒 Node.js 20 就刪這條；失敗就只退那一個。
9. **烘圖腳本審查沒修完的**（12-26 審過，回覆在 `agent-runs/2026-12-26-bake-room-review.md`；其餘已修，12-28 對過程式）：`foliage()` 和灌木的曲面不一致；院子三處反向的法線（輸出院子的法線圖之前要修，沒有重新驗證）；`.npy` 存 float16。秋天埋在底下的 `wood-red` 那層已刪，想要遠山的紅斑再加回來看圖。
10. **蓋面烘好的「部件投光」換成光追書院底下的量**（[金映出真的書院](plans/2026-12-25-gold-mirrors-the-room.md)第 6 步）：現在是公式房間底下算的，日間照蓋面受光的比例縮放、夜間不用；部件在蓋面上的影子比光追短，夜裡紙上的盒影比光追淺（`ROOM.shadow.night.sky` .16，光追約 .04～.1）。書房重烘上線後再做。
12. **燭火的數字沒核對**：網頁上的火 12-28 換成流體模擬（ADR 0059）。燃燒速率、溫度、煤煙的來源表在 `agent-runs/2026-12-26-candle-flame-model.md`，數值還沒上網核對（主席只憑記憶認得那幾篇文獻）；和蝋燭那組是估計。
13. **修 `tools/box-trace/ground.mjs`**（盒子光追前擷取蓋面反射率）：它在瀏覽器裡改 `three-pack.js` 的文字，改掉的兩行（`k.light=mLightOf(…)`、`mSheen=exp(…)`）正是 `room-env.js` 要找的錨點，所以 12-26 之後就開不起來。蓋面材質一改就要先修它；在那之前用本機 `tools/box-trace/tmp/` 的那一組（12-26 擷取）。
14. **下午與黃昏，部件正面的日光太亮**（盒子對光追，數字在 [`KNOWN_ISSUES.md`](KNOWN_ISSUES.md)「書院台」）：低太陽從窗外斜照過來，光追裡金閣的正面比屋面暗，網頁反過來。多出來的在日光的鏡面項（即時 3.36，光追整塊才 2.33）。先查浮雕法線在低角度該被自己擋住的份；改完用 `live.mjs` → `compare.py day.afternoon,day.dusk` 驗。
