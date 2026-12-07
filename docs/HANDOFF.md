# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-06（視覺收尾；驗收當天重跑）。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)、目前的開案書 [`plans/2026-12-01-b10.md`](plans/2026-12-01-b10.md)。

## 現在的狀態
- `main`＝`origin/main`（12-01 時 `51913e0`，實際以 `git log -1 main` 為準），GitHub Pages 已部署：https://avalon-ash.github.io/Kyoto-Bunko/ 。push `main` 自動部署，結果用 `gh run list --workflow deploy.yml --limit 3` 查。
- B10 做完。12-06 視覺收尾（已回 `main`）：金閣鳳凰重畫成日本絵型的側面立鳥（細頸、放射飛羽、五條長尾；形由 `scripts/phoenix-forma.gen.mjs` 寫出 `.forma`，ADR 0031 的流程不變），身翼比例與肩、腳接點經三方會談定案、使用者說對了；南區岸草放大；README 與 OG 圖重拍。岩與細線草在 TODO 第 2 項。
- **下一件：V4 岩與細線草**。開案書 [`plans/2026-12-06-rocks-v4.md`](plans/2026-12-06-rocks-v4.md) 已寫，使用者還沒同意開工。先讀它的 §2（11-16 作廢的圓瓣和這次的差別：體積的圓對輪廓的圓，是主席的解讀）。同意後從 P0 開始：把參考照放進 `.shots/ref/rock/`（使用者貼的兩張只在對話裡；拍賣頁圖片網址在本機 `.shots/vc/v4/research.md`，下載要先問）、在圖上量瘤與草的比例、定 §5 的數字。P1–P3 南區樣板由主席做，做完給使用者看才開 P4（agy Neon 三個工作樹）。
- 12-06 收工時沒 commit 的：`docs/plans/2026-12-06-rocks-v4.md`、`docs/TODO.md`、本檔。agy 的盤點與查證原文在本機 `.shots/vc/v4/`（`inventory.md`、`research.md`，不提交）。
- 額度（12-06 23:58）：Claude 五小時窗用完（12-07 01:29 重設），週剩 87%、Fable 計量剩 74%；Gemini 週剩 88.6%；Codex 剩 6%，不派。只讀盤點一包 Hydrogen 約 100 萬 token，下次範圍要切小。
- 資料 733 筆。11-16 之後上線的畫面沒有人在手機實機看過。

## 要使用者回答的
1. V4 開案書照不照做（特別是 §2 的解讀）；參考照能不能直接放進 `.shots/ref/rock/`。
2. K2 障子格（11-28 房間案留下、沒做）：要不要做？之後的紀錄沒有再提到它。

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
