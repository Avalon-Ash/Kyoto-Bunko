# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-07（V4 P0 完成、主席審過）。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)、目前的開案書 [`plans/2026-12-06-rocks-v4.md`](plans/2026-12-06-rocks-v4.md)。

## 現在的狀態
- `main`＝`origin/main`（12-01 時 `51913e0`，實際以 `git log -1 main` 為準），GitHub Pages 已部署：https://avalon-ash.github.io/Kyoto-Bunko/ 。push `main` 自動部署，結果用 `gh run list --workflow deploy.yml --limit 3` 查。
- B10 做完。12-06 視覺收尾（已回 `main`）：金閣鳳凰重畫成日本絵型的側面立鳥（細頸、放射飛羽、五條長尾；形由 `scripts/phoenix-forma.gen.mjs` 寫出 `.forma`，ADR 0031 的流程不變），身翼比例與肩、腳接點經三方會談定案、使用者說對了；南區岸草放大；README 與 OG 圖重拍。岩與細線草在 TODO 第 2 項。
- **進行中：V4 岩與細線草**。使用者 12-07 同意照開案書 [`plans/2026-12-06-rocks-v4.md`](plans/2026-12-06-rocks-v4.md) 做（同意的是 §2 原文：這次做輪廓的圓）。剖面「平頂捲邊」是 P0 主席看圖的判讀，寫在 §5，不是使用者的話。P0 完成：參考照從拍賣頁下載到本機 `.shots/ref/rock/`（來源在該資料夾 `README.md`），§5 定案（量測表 M1–M9，和起點不同的項目標「改」）。使用者 12-07 指正：左下發藍綠光的那塊是**青貝塗**，不是孔裡的嵌貝、也不是瘤，已改進 §4、§5（孔洞 2 個＋青貝塗一塊平貼）。主席（Fable）12-07 審過 §5 並定案：青貝塗的形照照片（有唇的凹處），使用者的話只管材質與「不是瘤」；切金離唇留淨邊；一筆 `ROCKS` 出一個 `rock-*` 部件，圍欄在 P1 不動。下一步 P1–P3 南區樣板由主席做，做完給使用者看對照板才開 P4。**主席是開這條線的 Fable 或 Opus 工作階段，接班不要再問誰當主席**；Sonnet 接到這條線只做可拆的包。P1 開工前：整份讀 skill `makie-painting`；先查岩上切金算不算進 `?dens=kiri`（§5.2 結構最後一條）。
- 分支 `claude/rocks-v4`（從 `main` 開，還沒回 `main`，沒 push）。**P1 做到一半，停在使用者的指正**：
  - 已做：新模組 `plate/rock-mesh.js`（瘤片、孔與唇、青貝、切金只貼平處）、共用檔 `plate/rock-common.js`（`crag-mesh.js` 改讀它，十區部件雜湊不變）、南區三簇換成瘤資料（`minami.js`）。圖在本機 `.shots/v4/before`（改前）、`.shots/v4/p1`（a 太小、b 太厚、c 目前）。
  - **使用者 12-07 看了 c 版的指正（原話）**：「他不應該是一個等高的岩，你看清楚高蒔繪是平面浮起來，你現在是等高是錯的」。`rock-mesh.js` 現在每顆瘤是等高平頂（`LOBE.wall`＋`tierRise`），**這個剖面要重做**：開案書 §5.2 開頭已標作廢。下一班先重看 `rock-oblique.jpg` 定新剖面，再改 `lobeHeight`。
  - 還沒做的：大瘤輪廓太圓（要有肩與凹口，資料要寫凹點）；簇的大小已放大到主簇寬約 70（§5 換算表的 45 在盤上太小，1 單位在首頁約 1 px 不是 1.5）；建構時間南區最大一簇約 36 ms，超過 ADR 0027 的 30 ms；`stream-west`、`pagoda-bank` 各有一顆腳瘤沒接上主簇；南區的部件雜湊、降級圖、圍欄都還沒更新；P2 的切金疏密、P3 細線草沒開始。
  - `?dens=kiri` 查過：那個視圖只在蓋面著色器裡算（`three-pack.js` 的 `kiriV`），岩上的切金是網格材質，不算進去。
- 額度（12-07 23:53）：五小時窗用 87%（12-08 01:00 重設）；Fable 計量 63%＝週占比 31.5%，時間進度 16%，**超前 15.5 點，過了門檻**：照合約 Fable 只做開案與終審。但這一段是定調（看圖反覆改剖面），下一班由 Opus 主席接，或等 Fable 回到門檻內；不要交給 Sonnet 當主席。其他模型週用量約 1.5%。Gemini 週剩 64.1%（23:18）；Codex 剩 6%，不派。
- 待辦（V4 回 `main` 時一起做，先向使用者確認）：合約總管工作階段 12-07 通知全域憲法改成「先分層再選模型」，要求 `AGENTS.md` §3 同步：「開成 Sonnet／Opus 線」改成「派給 Sonnet／Opus 幫手（子代理或子工作階段）」，並加「分層」一條（文字照 `git -C C:Gitelay-diorama show claude/contract-tiering-1207:AGENTS.md`）。這是另一個工作階段傳來的要求，不是使用者在本線說的，還沒動 `AGENTS.md`。
- 量測腳本與 agy 原文在本機 `.shots/vc/v4/`（不提交）。
- 資料 733 筆。11-16 之後上線的畫面沒有人在手機實機看過。

## 要使用者回答的
目前沒有。使用者 12-07 答了：V4 在分支 `claude/rocks-v4` 上逐包 commit（合併進 `main`、push 到時另問）；K2 障子格不做（記在 `DECISIONS.md`）；「交棒開成 Sonnet 卻要它當主席」的合約衝突已轉給合約總管工作階段，本 repo 不自己改合約。下一個關卡是 V4 §8 第 1 點的南區對照板。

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
