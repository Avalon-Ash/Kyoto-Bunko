# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-06（視覺收尾；驗收當天重跑）。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)、目前的開案書 [`plans/2026-12-01-b10.md`](plans/2026-12-01-b10.md)。

## 現在的狀態
- `main`＝`origin/main`（12-01 時 `51913e0`，實際以 `git log -1 main` 為準），GitHub Pages 已部署：https://avalon-ash.github.io/Kyoto-Bunko/ 。push `main` 自動部署，結果用 `gh run list --workflow deploy.yml --limit 3` 查。
- B10 做完。12-06 視覺收尾（分支 `claude/visual-close-1207`，還沒回 `main`）：金閣鳳凰重畫成日本絵型的側面立鳥（細頸、放射飛羽、五條長尾；形由 `scripts/phoenix-forma.gen.mjs` 寫出 `.forma`，ADR 0031 的流程不變），身翼比例與肩、腳接點經三方會談定案、使用者說對了；南區岸草放大；README 與 OG 圖重拍。岩與細線草在 TODO 第 2 項。
- 資料 733 筆。11-16 之後上線的畫面沒有人在手機實機看過。

## 要使用者回答的
1. K2 障子格（11-28 房間案留下、沒做）：要不要做？之後的紀錄沒有再提到它。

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
