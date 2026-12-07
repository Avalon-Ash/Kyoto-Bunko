# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-07（V4 P0 完成、主席審過）。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)、目前的開案書 [`plans/2026-12-06-rocks-v4.md`](plans/2026-12-06-rocks-v4.md)。

## 現在的狀態
- `main`＝`origin/main`（12-01 時 `51913e0`，實際以 `git log -1 main` 為準），GitHub Pages 已部署：https://avalon-ash.github.io/Kyoto-Bunko/ 。push `main` 自動部署，結果用 `gh run list --workflow deploy.yml --limit 3` 查。
- B10 做完。12-06 視覺收尾（已回 `main`）：金閣鳳凰重畫成日本絵型的側面立鳥（細頸、放射飛羽、五條長尾；形由 `scripts/phoenix-forma.gen.mjs` 寫出 `.forma`，ADR 0031 的流程不變），身翼比例與肩、腳接點經三方會談定案、使用者說對了；南區岸草放大；README 與 OG 圖重拍。岩與細線草在 TODO 第 2 項。
- **進行中：V4 岩與細線草**。使用者 12-07 同意照開案書 [`plans/2026-12-06-rocks-v4.md`](plans/2026-12-06-rocks-v4.md) 做（同意的是 §2 原文：這次做輪廓的圓）。剖面「平頂捲邊」是 P0 主席看圖的判讀，寫在 §5，不是使用者的話。P0 完成：參考照從拍賣頁下載到本機 `.shots/ref/rock/`（來源在該資料夾 `README.md`），§5 定案（量測表 M1–M9，和起點不同的項目標「改」）。使用者 12-07 指正：左下發藍綠光的那塊是**青貝塗**，不是孔裡的嵌貝、也不是瘤，已改進 §4、§5（孔洞 2 個＋青貝塗一塊平貼）。主席（Fable）12-07 審過 §5 並定案：青貝塗的形照照片（有唇的凹處），使用者的話只管材質與「不是瘤」；切金離唇留淨邊；一筆 `ROCKS` 出一個 `rock-*` 部件，圍欄在 P1 不動。下一步 P1–P3 南區樣板由主席做，做完給使用者看對照板才開 P4。**主席是開這條線的 Fable 或 Opus 工作階段，接班不要再問誰當主席**；Sonnet 接到這條線只做可拆的包。P1 開工前：整份讀 skill `makie-painting`；先查岩上切金算不算進 `?dens=kiri`（§5.2 結構最後一條）。
- 分支 `claude/rocks-v4`（從 `main` 開，還沒回 `main`）：文件已 commit。量測腳本與 agy 原文在本機 `.shots/vc/v4/`（不提交）。
- 額度（12-07 23:40）：Claude 五小時窗剩 31%（12-08 01:00 重設），週用 31%、Fable 計量用 58%（Fable 週占比 29%、其他模型 2%、時間進度 16%：兩邊差 13、14 點，都沒到 15 點門檻，算大致同步，定調由主席做）；Gemini 週剩 64.1%（23:18，超前約 20 點）；Codex 剩 6%，不派。只讀盤點一包 Hydrogen 約 100 萬 token，下次範圍要切小。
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
