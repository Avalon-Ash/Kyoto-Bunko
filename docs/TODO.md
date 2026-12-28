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
9. **烘圖腳本審查沒修完的**（12-26 審過，回覆在 `agent-runs/2026-12-26-bake-room-review.md`；已修：楓的亂數、窗的共面、垣的橫竹、手水鉢腳印、花瓣單位、`stamp()`）：`traced()` 只比對網站數字、`foliage()` 和灌木的曲面不一致、看到天空時的遮罩與深度、院子三處反向的法線（輸出法線圖之前要修）、`.npy` 存 float16。秋天埋在底下的 `wood-red` 那層已刪，想要遠山的紅斑再加回來看圖。
10. **房間圖換了之後沒重拍的**：夜間的盒子靜態圖與影子圖（燭的高度改了，指令在 ADR 0051 與 `KNOWN_ISSUES.md`；等盒子的樣子定案再拍）、README 截圖與首頁 og 圖（`scripts/readme-shots.mjs` 加 `readme-shots.py`）。ADR 0053 寫的圖檔大小（共約 2 MB、61～200 KB）已過期，現在 24 張合計約 2.8 MB。重拍時 README 第一屏改放動態圖（使用者 12-26 核可的共用做法，在全域 `taste`「工作方式」；現在三份 README 的第一屏都是靜態圖）。
11. **手上的燭照不到桌與窗**（使用者 12-26 指出）：房間是預先烘好的圖，手燈只照得到紙與盒子，影子到紙邊就斷。做法是讓房間圖多帶底色、法線、深度，即時補上手燈的光；會動到 ADR 0053「背景不自己算光」與 `scripts/room.test.mjs` 的圍欄，要新開 ADR。
12. **燭火用真火**（使用者 12-26：「燭台的火要用真火」）：他給的 `Leonxlnx/procedural-fire` 是為營火調的亂流解算器，沒有解分子擴散，縮小也算不出燭火；只借它顯色的做法。改用層流擴散火焰的半解析模型：`scripts/candle-flame.py`（Gemini 4 Neon 寫，模型與來源表在 `agent-runs/2026-12-26-candle-flame-model.md`），輸出每一點的溫度、煤煙與發光（物理單位），石蠟那組和實測的燭光、光通量、輻射功率差 5% 以內；和蝋燭那組是估計。（12-28：這份穩態的火已經畫進夜間圖，使用者看了說像玩具，改成流體模擬，見 `plans/2026-12-28-shoin-light-and-materials.md`。）還沒做：來源表的數值上網核對（主席只憑記憶認得那幾篇文獻）；接進房間的烘圖（金線）；網頁上的燭火換成這份資料算的圖、和蝋燭緩慢的晃動。
