# 京都專案交接：現在的狀態與要問使用者的事

更新：2026-12-25 晚（換班）。新對話依序讀 `../AGENTS.md`、本檔、[`TODO.md`](TODO.md)。12-24～12-25 各輪的經過與數字在[封存的上一份](archive/2026-12-25-HANDOFF.md)，要查才讀。

## 現在的狀態
- **`main` 已上線**：美術輪「紙與光」「書院台」都合併、push、部署成功（使用者 12-25 看圖後同意）。push `main` 就會自動部署到 https://avalon-ash.github.io/Kyoto-Bunko/ ；查法 `git log -3 main origin/main`、`gh run list --workflow deploy.yml --limit 3`。
- **首頁現在的樣子**：文箱放在書院的桌上，後面是光追預先算好的房間圖（ADR [0053](adr/0053-the-room-behind-the-box-is-traced-ahead.md)），窗外是同一個院子的四季；夜間一支燭（ADR [0052](adr/0052-by-night-one-candle-lights-everything.md)），點燭、手上的第二支燭；盒子在紙上有影子（ADR [0051](adr/0051-the-boxs-shadow-is-worked-out-on-the-paper.md)）。介面是江戶切子玻璃，標題「雅遊 手帖」配單色朱肉的「京」印。做法與數字在開案書[紙與光](plans/2026-12-25-paper-and-light.md)、[書院台](plans/2026-12-25-shoin-room.md)。
- **資料**：673 處，中京剛好 100，十一區都不超過 100；資料驗證 ERROR 0、WARN 0。歲時記 90 天內要辦、還沒公告日期的 4 筆（EV-003、032、035、046），12-23 查過；伏見稻荷初午大祭官方只寫「2 月初午の日」；吉田神社頁是 Shift_JIS，一般抓取會亂碼。
- 還沒驗的與已知的小毛病在 [`KNOWN_ISSUES.md`](KNOWN_ISSUES.md)，動到那一塊才讀。沒人看過的：手機實機、實機輸入法、Safari、Firefox。

## 下一輪：兩條線（使用者 12-25 晚說要做；**等他喊才開跑**）
- **[金映出真的書院](plans/2026-12-25-gold-mirrors-the-room.md)**：盒上的金現在映的還是公式畫的舊房間，要換成光追的這一間。第一步是光追草圖，馬上給使用者看，問哪些金要跟著變。
- **[圖像引擎體檢](plans/2026-12-25-engine-audit.md)**：第一次打開要 12～15 秒才畫出盒子、內顯每格約 154 ms，先量清楚花在哪，該修的修、該換的換。
- 兩條線都會動蓋面的著色器，所以只設計一次；分工表在第一份的最後一節，照它接力。
- 使用者 12-25 晚在換班卡片上選：下一任主席用 Fable、由他自己開；兩條線「等我喊再開」。接班後先待命，不要自己開跑；各線主席用哪個模型，開跑時再問。工作樹從 `main` 切。
- **開跑前接班主席先做一件事**：查 GitHub 上高分、還在維護的公開來源，寫進第一份的「定標」，兩條線共用。使用者的原話：「我們自己寫的skill不見的是對的!github上高分的應該是相對準確，所以要正視問題後修正我們的」。查到我們的 skill 和公開來源對不上的，列成清單交合約總管（正本在 `C:\Git\_contracts`）。
- 引擎那條線會讓第一次打開變快，但沒有承諾改得掉多少；目標數字是主席的起點，不是使用者訂的。

## 使用者說過的（動之前先看）
- 盤面（12-23）：「現在3D還是太假，目標是"真實"」「人眼的真實感來源是光」。照片樣本不缺，缺的是物理堆疊；漆藝技法要先學仔細再動手。
- 金粉：很喜歡大片的；加深度後「看起來舒服多了」，但嫌大小形狀單一，所以有了 12-20 的三種片加圓粒。代價是中等大小的片變少、金色不如之前滿；要「大片再多一點」時，先調小 `M_CELL_B` 出圖給使用者看。圓粒是我們自己的設計，沒有史料根據。
- 「出處」這個詞，使用者會讀成收錄數量；講來源時寫「資料來源」。
- 12-24 的四個選擇（入口頁做有內容的介紹頁、漆齡預設不改、栞分天而距離交給 Google 地圖、地圖圖示沿用篩選列的類別圖示）在 [`DECISIONS.md`](DECISIONS.md)。
- 首頁介面（12-25）：「Ui一整個色塊在哪很慘」「不要藍色 太搶眼 莫蘭迪色系去找」「單色 真的用印感」。壓在房間上的東西不要實心色塊，不能比文箱搶眼；定案的樣張與做法在 `.shots/kiriko/README.md`（本機），定的事在 [`DECISIONS.md`](DECISIONS.md)。

## 要使用者回答的
- issue 2 仍開著（回報留言 12-24 已發出，做得到的都做完了），要不要關由使用者決定。

不能刪的：Search Console 的驗證檔 `public/google6f506438711be437.html`，刪了驗證會失效。

## 怎麼開工
```powershell
Set-Location C:\Git\Kyoto-Bunko
git fetch --prune; git status -sb; git log --oneline -5
npm run audit:events
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
# 3000 沒有 listener 時才啟動：
npm run dev -- --host 127.0.0.1 --strictPort
```

- 動結構先查 [`adr/`](adr/README.md)；動盤面先讀 skill `makie-painting`；派工前讀 `dispatch` 與 `quota`。`.claude/`、`.shots/`、`dist/` 不提交。
- 要使用者決定的事一律用卡片問，圖要在同一則回覆看得到。合併與 push 各要同意，舊輪次的同意不涵蓋新工作。
- 同時開多條線：每條線自己的埠，腳本吃環境變數 `DEV_ORIGIN`（`scripts/lib/plate-env.mjs`）。工作樹的 `node_modules` 是連到主資料夾的，vite 快取 `node_modules/.vite` 因此共用，兩個 dev server 會互相清快取、頁面變空白；各線用自己的 `cacheDir`，或改看 `vite preview`。
- 只在本機、不要清的東西：出圖原檔 `C:\Git\_asset_staging\kyoto_reliefs\`（只有一份，重烘圖集要用）；實物參考圖 `.shots/ref/`；光的定標圖與腳本 `.shots/lacquer/`。
- 本機量具在 `.shots/`：走查與開卷計時 `uiux/`、地圖 `issue2/repro.mjs`、金粉 `chip-light/`、第一次展卷 `first-unroll/`、卷的美術 `volume-art/`。十一區比對用 `scripts/plate-matrix.sh`，拍圖時不可改 `src/`。地圖的計數、截圖、鍵盤用 `scripts/map-landmarks.mjs`。
- 重烘光要 Mitsuba 3（開一個 venv 再 `pip install mitsuba numpy pillow`），而且要先開 dev server 與 Chrome：反射率從網站自己的著色器取（ADR 0050）。指令在盤面報告「怎麼重烘」。改了房間、相機、構圖、圖集、梨子地或盒身的畫法都要重烘。
- 重烘房間圖：`.shots\wt-1224\plate\venv\Scripts\python.exe scripts/bake-room.py <season>`（一季約 5 分鐘；Mitsuba 偶爾當掉，重跑即可）。改了取景、`SHOIN`、`ROOM.candle`、紙色或 `scripts/room/` 的模型都要重烘，測試會紅著提醒；**烘圖時不要同時改 `src/`**。
- 重拍靜態圖先拍到 `.shots/` 再搬進 `static/`。README 截圖用 `scripts/readme-shots.mjs`，照當天季節拍。
- 資料檔與 `three-pack.js` 有些是 CRLF，用 `sed -i` 會弄壞行尾。
- MCP `threejs-devtools` 代理 3000 埠，FFT 也用 3000：試改前先用 `scene_tree` 確認是 Kyoto。

## 其他檔案
[`TODO.md`](TODO.md) 排隊中的事；[`adr/`](adr/README.md) 架構決策；[`DECISIONS.md`](DECISIONS.md) 小決定；[`KNOWN_ISSUES.md`](KNOWN_ISSUES.md) 沒驗的與小毛病；[`PRODUCT_STATE.md`](PRODUCT_STATE.md) 產品現況；[`TOOLING.md`](TOOLING.md) 工具與坑；`plans/`、`agent-runs/` 是各輪的開案書與紀錄，裡面的待辦都不算數（上面點名的兩份除外）；[`archive/`](archive/README.md) 不再有效的紀錄。
