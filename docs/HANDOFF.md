# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-12 夜（卷的美術輪交班）。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)、目前的開案書 [`plans/2026-12-12-volume-art.md`](plans/2026-12-12-volume-art.md)。

## 現在的狀態
- `main`＝`origin/main`（12-01 時 `51913e0`，實際以 `git log -1 main` 為準），GitHub Pages 已部署：https://avalon-ash.github.io/Kyoto-Bunko/ 。push `main` 自動部署，結果用 `gh run list --workflow deploy.yml --limit 3` 查。
- B10 做完。12-06 視覺收尾（已回 `main`）：金閣鳳凰重畫成日本絵型的側面立鳥（細頸、放射飛羽、五條長尾；形由 `scripts/phoenix-forma.gen.mjs` 寫出 `.forma`，ADR 0031 的流程不變），身翼比例與肩、腳接點經三方會談定案、使用者說對了；南區岸草放大；README 與 OG 圖重拍。岩與細線草在 TODO 第 2 項。
- **V4 岩：南區樣板已回 `main`（12-10）**。南區三簇改成瘤岩（`plate/rock-mesh.js`，數字表 `rock-common.js` 的 `LOBE_FACE`）：形照實物正面描、肉合研出剖面；材質是橄欖漆身、切金錯落成行＋行間細金粉、描割細線、孔底金粒（新材質列 `rockLobe*`，id 30–33）。使用者 12-10 核可。其他十區仍是舊尖峰岩（`crag-mesh.js`），往後的工作在 [`TODO.md`](TODO.md) 第 2 項；這條線的完整紀錄封存在 [`archive/2026-12-10-v4-minami-log.md`](archive/2026-12-10-v4-minami-log.md)，開案書 [`plans/2026-12-06-rocks-v4.md`](plans/2026-12-06-rocks-v4.md)。
  - **P4 進行中（12-10 晚，Opus 主席；使用者「妳長鏈和蒔配合做完全區」）**：分支 `claude/rocks-v4-p4`，工作樹 `C:\Git\_wt_kyoto_p4`（`node_modules` 是 junction，拆前先 `cmd /c rmdir`）。參考照：初音調度一系四張（本機 `C:\Git\Kyoto-Bunko\.shots\ref\rock3\`）。
    - **照描岩的模組（做完）**：`rock-mesh.js` 的 `EDGE.crisp`（輪廓照點不圓化、稜在每片遠緣、長坡落到漆、接縫近片高、法線放大 6 倍做陰影線）；自己的材質 `rockCrisp*`（id 34–38，`mat.js`）與面表 `CRISP_FACE`（`rock-common.js`，著色器 `three-pack.js` 的 `PART_CRISP_GLSL`）：素漆、每片 stray／切金群／fade、只在近緣的奶白線、只在整簇外緣的描割線、孔＝暗環＋淡芯、孔外 1.5 不放切金。南區逐像素不變、其他區部件雜湊不變。過程與三生顧問、蒔的問答在本機 `C:\Git\Kyoto-Bunko\.shots\v4-rocks-line\`。
    - **北區做完**：`island`（`19a3976`）、`shore-west`（`5460c05`）照蒔的定義上材質，驗收數字在 commit 訊息。已知限制：一片的切金分量同時決定露不露粉色，切金群會把周圍一圈染成粉色（`shore-west` 的 A 群因此縮小，原因寫在區檔註解）；陡邊在 0.5 格距有鋸齒；畫布最大 1182 寬，拍不了更近的近照。
    - **A 包五區已回 `main`（12-11，使用者「合併推上」）**：伏見、東山、山科、西京、左京九簇，Codex GPT-6.2 Astra 照描（形；剖面 scan 全過，或照片上本來就露地子的缺口），材質照蒔（本機 `C:\Git\Kyoto-Bunko\.shots\v4-rocks-line\ask-maki-A-answer.md`），每區一個 commit。打光板 `C:\Git\Kyoto-Bunko\.shots\p4-packA-lit.png`。已知：金、銀片的切金分量低時不露素漆（只有 olive 片會），暗面靠整片素漆的片。
    - **B 包與 P5 做完（12-11，使用者「開下層代理作完」）**：右京、上京、下京、中京九簇（Codex Astra 描、蒔定材質，本機 `C:\Git\Kyoto-Bunko\.shots\v4-rocks-line\ask-maki-B-answer.md`，打光板 `C:\Git\Kyoto-Bunko\.shots\p4-packB-lit.png`）。P5：Codex Sol 刪 `crag-mesh.js`、材質 25–28、粉岩著色器分支，圍欄改成確切簇數（報告本機 `.shots/v4-rocks-line/p5-report.md`）；主席重拍 22 張降級圖、寫部件雜湊基準。全套檢查過、雜湊 11/11 相同。12-11 合併進 `main` 並 push（`9cc8307`），三個工作樹已拆。
    - 額度（12/10 23:50）：Claude 週剩 13%（12/13 20:59 重設）、Fable 0、Gemini 3%、Codex 100%、API 約 $33。
  - 部件雜湊基準刻意沒更新：`plate-parts-hash --check` 會報 W_MINAMI 變，等 P4 收尾一起 `--write`。
  - 對照板在本機 `.shots/v4/`（`fleck-tune3.png` 是定案版），不提交。
- 量測腳本與 agy 原文在本機 `.shots/vc/v4/`（不提交）。
- 待清：`C:\Git\_wt_kyoto_base`（12-12 量改前效能用，git 已拆，剩空資料夾被行程佔用刪不掉）；刪掉後一併刪 `C:\Git\_contracts\FOLDERS.md` 那一列。
- 待清：`C:\Git\_wt_kyoto_rocks` 已從 git 拆掉，剩一個空資料夾被別的行程佔用刪不掉（12-10）；下次開工先刪。
- 12-12 起新工作階段多兩個 MCP：`threejs-devtools`（只在 Kyoto 主資料夾，橋接頁 `http://localhost:9231`，代理 3000 埠；FFT 也用 3000，試改前先 `scene_tree` 確認是 Kyoto）與 `sculta`（全域）。細節 `C:\Git\_art_study\threejs-devtools-mcp.md` §5。
- **開卷之後的資訊架構（12-12）已回 `main` 並 push**：名所目録拿掉；御秘帖結果與區的卷共用 `DetailView`；卡片標籤開全京都；「歸、」回進入點（ADR 0032，提案 [`plans/2026-12-12-volume-ia.md`](plans/2026-12-12-volume-ia.md)）。受保護檔 `src/data/areas.ts` 檔頭「雙軌檢索模式」已過時，照規定沒改；首頁介紹仍寫「十九區」。切版排版也已回 `main`（12-12，375px 卷頂 266→199、一畫面 4 張卡，數字在計畫 §4）。剩下：開蓋銜接與質感（美術輪）、375px 操作逐項量。原型在本機 `.shots/proto-*`（不提交）。
- **卷的美術輪（12-12 夜，Opus 主席當路由；Codex Sol 實作、Gemini API 盲評、Fable API 終審）**：分支 `claude/volume-art`，**12-12 合併進 `main`（`01d3597`，使用者「合併」），未 push**。開蓋後卷從盒中那卷的螢幕位置轉平再展開，首頁留在下面到動畫結束（inert）；晝象牙料紙／夜紺紙、天地切箔成群、低頻抄紙紋、卷頭八双（紅繩）＋表紙包住標題與 Tab、卷尾圓軸（ADR 0033）。終審五條必改已改，全套檢查過。美術目標「和文箱接上」未達標（盲評連續感 2），下一輪要動盤面：展卷時把盒內中間那卷從 3D 場景拿掉、紙帶承接卷的斜角。結果與數字在 [`plans/2026-12-12-volume-art.md`](plans/2026-12-12-volume-art.md) §6；對照板與盲評原文在本機 `.shots/volume-art/`（`board-r3-chair.png`）。第二段（375 操作逐項量）還沒開始。
  - **接班先做**：已合併；push 還沒問到就用卡片問。接著開第二段（issue #1 第二段：375px 主席親自量點擊目標、兩排 Tab 橫捲、列表捲動、歸、Esc、焦點、地圖手勢，列表摩擦給數字，能修的修；已知卡片標籤點擊區 40px 小於索引的 44px）。分支 `claude/volume-ops` 從合併後的 `main` 開。
  - **工具（本機 `.shots/volume-art/`，不提交）**：`cap.mjs`（全套靜態圖與序列，`node .shots/volume-art/cap.mjs <out> all|still|seq`）、`strip.mjs`（固定進度幀條＋版面數字，`node .shots/volume-art/strip.mjs <out> 375 812 night`）、`board3.py`（對照板）、`review-prompt-r3.md`（盲評提示，用 `gemini-ledger.mjs run -- generate -m gemini-4-neon|carbon -i <板> --stdin`）、`boxhash.mjs`（`buildBox()` 雜湊）。效能腳本（4 倍降速最長幀）隨基準工作樹刪了，要重寫：375×812、CPU 4 倍、開蓋到展卷與捲動最大標籤卷各 5 次，取最長幀中位數；改前基準 233ms／17ms。
  - **還沒驗**：盒子在卷下 inert 那 620ms 是否仍在繪製；實機 Safari 紙紋混合模式的捲動成本；捲動最長幀改後 23–31ms（改前 17，無超過 50ms 的幀）。
  - **額度（12-12 夜）**：使用者說 Claude 週額度快沒了，這條線 Claude 只當路由；實作派 Codex（週剩約 15%，12/17 重設）、盲評走 Gemini API（抵免額約 NT$2100）、終審走 Fable API（Console 點數約 US$22，12/17 發放）。
- 資料 733 筆。11-16 之後上線的畫面沒有人在手機實機看過。

## 要使用者回答的
- `main` 要不要 push（含卷的美術輪，已合併）。


## 怎麼開工
```powershell
Set-Location C:\Git\Kyoto-Bunko
git fetch --prune; git status -sb; git log --oneline -5
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
# 3000 沒有 listener 時才啟動：
npm run dev -- --host 127.0.0.1 --strictPort
```

動結構先查 [`adr/`](adr/README.md)；動盤面先讀 skill `makie-painting`，參考圖在本機 `.shots/ref/`。ThreeRT 在 `C:\Git\_ext`。`.claude/`、`.shots/`、`dist/` 不提交。

## 其他檔案
[`TODO.md`](TODO.md) 排隊中的事；[`adr/`](adr/README.md) 架構決策；[`DECISIONS.md`](DECISIONS.md) 小決定；[`PRODUCT_STATE.md`](PRODUCT_STATE.md) 產品現況；[`TOOLING.md`](TOOLING.md) 工具與坑；`plans/`、`agent-runs/` 是各輪的開案書與紀錄，裡面的待辦都不算數；[`archive/`](archive/README.md) 不再有效的紀錄。
